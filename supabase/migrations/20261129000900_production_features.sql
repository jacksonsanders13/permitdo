-- Production features: billing plan state, team invites, idempotent email log, package drafts,
-- permit issuance, corrections re-check, and deadlines that close when a round is resubmitted.
-- Same rules as before: guards live in the database, errors are stable codes, nothing for anon.

-- ---------------------------------------------------------------- billing (written only by the server / Stripe webhook)
alter table public.companies
  add column plan text not null default 'trial' check (plan in ('trial','starter','pro','business')),
  add column plan_status text not null default 'trialing' check (plan_status in ('trialing','active','past_due','canceled')),
  add column trial_ends_at timestamptz not null default (now() + interval '14 days'),
  add column stripe_customer_id text unique,
  add column stripe_subscription_id text unique,
  add column plan_updated_at timestamptz;

-- ---------------------------------------------------------------- team invites
create table public.member_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null default 'staff' check (role = 'staff'),     -- the license holder is never invited
  token_sha256 text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  invited_by uuid references auth.users(id),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index member_invites_one_open on public.member_invites (company_id, lower(email))
  where accepted_at is null and revoked_at is null;

-- ---------------------------------------------------------------- email log: one row per logical email, so retries never double-send
create table public.email_sends (
  id bigint generated always as identity primary key,
  company_id uuid references public.companies(id) on delete cascade,
  dedupe_key text not null unique,
  to_email text not null,
  template text not null,
  status text not null check (status in ('sent','failed')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);

alter table public.member_invites enable row level security;
alter table public.email_sends enable row level security;
grant all on public.member_invites, public.email_sends to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.member_invites to authenticated;
create policy member_invites_qualifier_read on public.member_invites for select to authenticated
  using (app.is_qualifier(company_id));
-- email_sends: server only (no policies, no grants to authenticated)

create trigger member_invites_audit after insert or update or delete on public.member_invites
  for each row execute function app.audit_row();

-- ---------------------------------------------------------------- team commands
-- Members of the caller's company with their sign-in email (auth.users isn't readable from the API).
create function public.company_members(p_company uuid)
returns table (member_id uuid, user_id uuid, email text, role text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as
$$ select m.id, m.user_id, u.email::text, m.role, m.status, m.created_at
     from public.members m join auth.users u on u.id = m.user_id
    where m.company_id = p_company and app.is_member(p_company)
    order by m.role, m.created_at $$;

-- Accept an invite: the token's hash must match an open invite addressed to the signed-in email.
create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare i public.member_invites; v_email text;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001'; end if;
  select * into i from public.member_invites
   where token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found or i.revoked_at is not null then raise exception 'INVITE_INVALID' using errcode = 'P0001'; end if;
  if i.accepted_at is not null then raise exception 'INVITE_USED' using errcode = 'P0001'; end if;
  if i.expires_at < now() then raise exception 'INVITE_EXPIRED' using errcode = 'P0001'; end if;
  select email into v_email from auth.users where id = auth.uid();
  if lower(v_email) <> lower(i.email) then raise exception 'INVITE_WRONG_EMAIL' using errcode = 'P0001'; end if;
  if exists (select 1 from public.members where company_id = i.company_id and user_id = auth.uid() and role = 'qualifier') then
    raise exception 'INVITE_ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  insert into public.members (company_id, user_id, role) values (i.company_id, auth.uid(), 'staff')
    on conflict (company_id, user_id) do update set status = 'active', role = 'staff';
  update public.member_invites set accepted_at = now(), accepted_by = auth.uid() where id = i.id;
  return i.company_id;
end $$;

create function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare m public.members;
begin
  select * into m from public.members where id = p_member for update;
  if not found or not app.is_member(m.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not app.is_qualifier(m.company_id) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;
  if m.role = 'qualifier' then raise exception 'CANNOT_REMOVE_QUALIFIER' using errcode = 'P0001'; end if;
  update public.members set status = 'removed' where id = p_member;
end $$;

create function public.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare i public.member_invites;
begin
  select * into i from public.member_invites where id = p_invite for update;
  if not found or not app.is_qualifier(i.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  update public.member_invites set revoked_at = now() where id = p_invite and accepted_at is null;
end $$;

-- ---------------------------------------------------------------- package drafts (server only)
-- The server builds the snapshot from the facts it read as the user; this checks it's still current.
create function public.create_package_draft(p_job uuid, p_user uuid, p_expected_job_version int,
                                            p_snapshot jsonb, p_content_sha256 text)
returns uuid
language plpgsql security definer set search_path = '' as
$$
declare j public.jobs; cr public.check_runs; v_no int; v_id uuid;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found or not exists (select 1 from public.members m where m.company_id = j.company_id
                                and m.user_id = p_user and m.status = 'active') then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if j.version <> p_expected_job_version then raise exception 'STALE_VIEW' using errcode = 'P0001'; end if;
  if j.status <> 'checked' then raise exception 'JOB_NOT_CHECKED' using errcode = 'P0001'; end if;
  select * into cr from public.check_runs where job_id = j.id order by seq desc limit 1;
  if not found or cr.facts_hash <> app.job_facts_hash(j.id) then raise exception 'STALE_CHECKS' using errcode = 'P0001'; end if;
  if exists (select 1 from public.findings f where f.check_run_id = cr.id and f.outcome = 'fail') then
    raise exception 'CHECKS_FAILED' using errcode = 'P0001';
  end if;
  update public.package_versions set status = 'voided' where job_id = j.id and status = 'draft';
  select coalesce(max(version_no), 0) + 1 into v_no from public.package_versions where job_id = j.id;
  insert into public.package_versions (company_id, job_id, version_no, check_run_id, facts_hash, snapshot, content_sha256)
  values (j.company_id, j.id, v_no, cr.id, cr.facts_hash, p_snapshot, p_content_sha256)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- permit issued
create function public.mark_permit_issued(p_job uuid, p_permit_no text, p_issued_on date) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found or not app.is_member(j.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if j.status not in ('filed','corrections') then raise exception 'JOB_NOT_FILED' using errcode = 'P0001'; end if;
  if coalesce(trim(p_permit_no), '') = '' then raise exception 'PERMIT_NO_REQUIRED' using errcode = 'P0001'; end if;
  if p_issued_on > app.today() then raise exception 'ISSUED_DATE_INVALID' using errcode = 'P0001'; end if;
  update public.permits set permit_no = trim(p_permit_no), issued_on = p_issued_on where job_id = j.id;
  update public.jobs set status = 'issued', updated_at = now() where id = j.id;
  update public.deadlines set status = 'met' where job_id = j.id and status in ('scheduled','reminded');
  perform app.emit(j.company_id, 'PermitIssued', jsonb_build_object('job_id', j.id, 'permit_no', trim(p_permit_no)));
end $$;

-- ---------------------------------------------------------------- corrections: a job in corrections can be re-checked
create or replace function public.record_check_run(p_job uuid, p_expected_job_version int, p_rule_set_version text, p_findings jsonb)
returns uuid
language plpgsql security definer set search_path = '' as
$$
declare j public.jobs; v_rs uuid; v_run uuid; f jsonb; v_opening uuid;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if j.version <> p_expected_job_version then raise exception 'STALE_FACTS' using errcode = 'P0001'; end if;
  if j.status not in ('draft','needs_confirmation','checked','corrections') then
    raise exception 'JOB_NOT_CHECKABLE' using errcode = 'P0001', detail = 'Job is ' || j.status;
  end if;
  select id into v_rs from public.rule_sets where version = p_rule_set_version;
  if not found then raise exception 'RULE_SET_UNKNOWN' using errcode = 'P0001'; end if;

  insert into public.check_runs (company_id, job_id, rule_set_id, jurisdiction_profile_id, facts_hash, job_version)
  values (j.company_id, j.id, v_rs, j.jurisdiction_profile_id, app.job_facts_hash(j.id), j.version)
  returning id into v_run;

  for f in select * from jsonb_array_elements(p_findings) loop
    v_opening := null;
    if f ->> 'mark' is not null then
      select id into v_opening from public.openings where job_id = j.id and mark = f ->> 'mark';
      if v_opening is null then raise exception 'FINDING_UNKNOWN_OPENING' using errcode = 'P0001'; end if;
    end if;
    insert into public.findings (company_id, check_run_id, opening_id, rule_id, outcome, message_code, params)
    values (j.company_id, v_run, v_opening, f ->> 'ruleId', f ->> 'outcome', f ->> 'messageCode',
            coalesce(f -> 'params', '{}'::jsonb) || coalesce(jsonb_build_object('subject', f -> 'subject'), '{}'::jsonb));
    if f ->> 'outcome' = 'engineer' and v_opening is not null then
      insert into public.engineer_items (company_id, job_id, opening_id, rule_id)
      values (j.company_id, j.id, v_opening, f ->> 'ruleId')
      on conflict (job_id, opening_id, rule_id) do nothing;
    end if;
  end loop;

  update public.jobs set status = 'checked', updated_at = now() where id = j.id;
  perform app.emit(j.company_id, 'ChecksCompleted', jsonb_build_object('job_id', j.id, 'check_run_id', v_run));
  return v_run;
end $$;

-- record_submission: allow a resubmission from corrections (the job goes checked → approved again first)
-- is already covered: approve_package needs 'checked', record_submission needs 'approved'.

-- ---------------------------------------------------------------- deadlines close when the city gets a new round
create function app.on_review_round() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  update public.deadlines d set status = 'met'
    from public.permits p
   where p.id = new.permit_id and d.job_id = p.job_id
     and d.kind = 'comment_response' and d.status in ('scheduled','reminded');
  return null;
end $$;
create trigger review_rounds_close_deadlines after insert on public.review_rounds
  for each row execute function app.on_review_round();

-- ---------------------------------------------------------------- privileges
revoke execute on function public.company_members(uuid), public.accept_invite(text), public.remove_member(uuid),
  public.revoke_invite(uuid), public.mark_permit_issued(uuid,text,date), public.create_package_draft(uuid,uuid,int,jsonb,text)
  from public, anon;
grant execute on function public.company_members(uuid), public.accept_invite(text), public.remove_member(uuid),
  public.revoke_invite(uuid), public.mark_permit_issued(uuid,text,date) to authenticated;
grant execute on function public.create_package_draft(uuid,uuid,int,jsonb,text) to service_role;
revoke execute on function app.on_review_round() from public, anon;
