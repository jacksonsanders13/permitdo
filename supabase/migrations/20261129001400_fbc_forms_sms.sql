-- Three additions, all additive (nothing dropped or deleted):
--   1. fbc_lookups: cache of floridabuilding.org status checks for FL approvals (public data, server only).
--      Kept apart from product_approvals on purpose: writing a status onto the approval row would count
--      as a fact change and make the checks that just ran stale.
--   2. Job owner name and mailing address, for the application field sheet in the package.
--   3. Text-message reminders: each member's own phone and explicit opt-in; email_sends records the channel.

-- ---------------------------------------------------------------- 1. floridabuilding.org cache
create table public.fbc_lookups (
  fl_number text not null check (fl_number ~ '^\d{3,6}$'),     -- digits only, no "FL"
  revision text not null default '',                           -- '' means "the latest revision listed"
  status text not null check (status in ('approved','revoked','suspended','denied','pending','other','not_found')),
  raw_status text,                                             -- exactly what the site showed
  matched_application text,                                    -- e.g. 'FL27077-R2'
  manufacturer text,
  checked_at timestamptz not null default now(),
  primary key (fl_number, revision)
);
alter table public.fbc_lookups enable row level security;
grant all on public.fbc_lookups to service_role;
-- no policies and no grants to authenticated: only the server reads and writes it

-- ---------------------------------------------------------------- 2. job owner, for the application
alter table public.jobs
  add column owner_name text check (owner_name is null or length(owner_name) <= 200),
  add column owner_mailing_address text check (owner_mailing_address is null or length(owner_mailing_address) <= 300);
grant insert (owner_name, owner_mailing_address), update (owner_name, owner_mailing_address) on public.jobs to authenticated;

-- ---------------------------------------------------------------- 3. text-message reminders
alter table public.members
  add column phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+1[2-9]\d{9}$'),
  add column sms_opt_in boolean not null default false,
  add column sms_opt_in_at timestamptz;

-- A member sets only their own phone and consent. Opting in needs a phone; opting out keeps the number.
create function public.set_my_sms(p_company uuid, p_phone text, p_opt_in boolean) returns void
language plpgsql security definer set search_path = '' as
$$
declare v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if v_phone is not null and v_phone !~ '^\+1[2-9]\d{9}$' then
    raise exception 'PHONE_INVALID' using errcode = 'P0001';
  end if;
  if p_opt_in and v_phone is null then
    raise exception 'PHONE_REQUIRED' using errcode = 'P0001';
  end if;
  update public.members
     set phone_e164 = v_phone,
         sms_opt_in = p_opt_in,
         sms_opt_in_at = case when p_opt_in and not sms_opt_in then now() when p_opt_in then sms_opt_in_at else null end
   where company_id = p_company and user_id = auth.uid() and status = 'active';
  if not found then raise exception 'NOT_A_MEMBER' using errcode = 'P0001'; end if;
end $$;
revoke all on function public.set_my_sms(uuid, text, boolean) from public, anon;
grant execute on function public.set_my_sms(uuid, text, boolean) to authenticated;

-- The member's own settings, for the settings page (members has no column grants for these).
create function public.my_sms(p_company uuid) returns table (phone_e164 text, sms_opt_in boolean, sms_opt_in_at timestamptz)
language sql stable security definer set search_path = '' as
$$ select m.phone_e164, m.sms_opt_in, m.sms_opt_in_at from public.members m
    where m.company_id = p_company and m.user_id = auth.uid() and m.status = 'active' $$;
revoke all on function public.my_sms(uuid) from public, anon;
grant execute on function public.my_sms(uuid) to authenticated;

alter table public.email_sends
  add column channel text not null default 'email' check (channel in ('email','sms'));
comment on column public.email_sends.to_email is 'Recipient: an email address, or an E.164 phone number when channel = sms';

-- ---------------------------------------------------------------- 4. jurisdiction profiles: forms and checklists
-- Each item says whether it was confirmed from the department's own published material ("verified")
-- or still needs the owner to confirm it. The package prints that difference.
update public.jurisdiction_profiles p set profile = x.profile
from (values
  ('miami-dade-unincorporated', $j${
    "portal": {"name": "Miami-Dade County online permitting", "url": null, "verified": false},
    "application": {"form": "Building Permit Application (Miami-Dade County)", "workType": "Residential window and door replacement", "verified": true,
      "notes": ["State the total square feet of windows and doors being replaced", "State that all products are impact resistant"]},
    "checklist": [
      {"key": "application", "item": "Building Permit Application, signed by the license holder", "verified": true},
      {"key": "approvals", "item": "Two copies of each product approval (NOA), with the rows used marked", "verified": true},
      {"key": "elevation", "item": "Two copies of the plans or elevation showing each opening's size, approval number, mullion sizes and required + and - pressures", "verified": true},
      {"key": "wind_calc", "item": "Wind load calculation with required pressures for each opening", "verified": false},
      {"key": "noc", "item": "Recorded Notice of Commencement before the first inspection (Florida law, jobs over $2,500)", "verified": false},
      {"key": "insurance", "item": "Contractor license and certificate of liability insurance on file with the department", "verified": false}
    ],
    "source": "Miami-Dade window and door replacement checklist, read 2026-11-29"
  }$j$::jsonb),
  ('broward-unincorporated', $j${
    "portal": {"name": "Broward County ePermits", "url": null, "verified": true},
    "application": {"form": "Broward County Uniform Building Permit Application", "workType": "BLDG: WINDOW / DOOR REPLACEMENT", "verified": false,
      "notes": ["The contractor must be registered with the county before applying", "Attach the Broward County Uniform Retrofit Window and Door Schedule"]},
    "checklist": [
      {"key": "application", "item": "Uniform Building Permit Application, signed by the license holder", "verified": false},
      {"key": "schedule", "item": "Broward County Uniform Retrofit Window and Door Schedule (the opening schedule in this package has the same facts)", "verified": false},
      {"key": "approvals", "item": "Two copies of each product approval, with the rows used marked", "verified": true},
      {"key": "survey", "item": "Survey or site plan showing the openings", "verified": false},
      {"key": "wind_calc", "item": "Wind load calculation with required pressures for each opening", "verified": false},
      {"key": "noc", "item": "Recorded Notice of Commencement before the first inspection (Florida law, jobs over $2,500)", "verified": false},
      {"key": "registration", "item": "Contractor registered with Broward County", "verified": true}
    ],
    "source": "Broward County ePermits work type list; county PDFs could not be read, so most items need confirming"
  }$j$::jsonb),
  ('city-of-miami', $j${
    "portal": {"name": "City of Miami iBuild", "url": null, "verified": true},
    "application": {"form": "City of Miami building permit application (iBuild)", "workType": "Window and door replacement", "verified": false, "notes": []},
    "checklist": [
      {"key": "application", "item": "Building permit application in iBuild, signed by the license holder", "verified": false},
      {"key": "approvals", "item": "Product approval for each product, with the rows used marked", "verified": false},
      {"key": "elevation", "item": "Elevation or opening schedule with sizes, approval numbers and required pressures", "verified": false},
      {"key": "wind_calc", "item": "Wind load calculation with required pressures for each opening", "verified": false},
      {"key": "noc", "item": "Recorded Notice of Commencement before the first inspection (Florida law, jobs over $2,500)", "verified": false}
    ],
    "source": "Not yet confirmed with the City of Miami"
  }$j$::jsonb)
) as x(code, profile)
join public.jurisdictions j on j.code = x.code
where p.jurisdiction_id = j.id and p.version = 1;
