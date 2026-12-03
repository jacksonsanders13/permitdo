-- Pricing becomes: pay as you go ($39 a permit) or Contractor Pro ($99/month, up to 100 permits a
-- month, $39 each after that). A "permit" is one finished download: a Quick fill PDF, or a job's
-- approved package. Jobs, checks and previews are free.
-- Also adds Quick fill: upload (or pick) a permit form and answer questions to fill it in.

-- ---------------------------------------------------------------- plans
alter table public.companies drop constraint companies_plan_check;
update public.companies set plan = 'payg', plan_status = 'active' where plan in ('trial', 'starter', 'pro', 'business');
alter table public.companies add constraint companies_plan_check check (plan in ('payg', 'contractor_pro'));
alter table public.companies alter column plan set default 'payg';
alter table public.companies alter column plan_status set default 'active';

-- Jobs are free on every plan now, so any active company can start one.
create or replace function app.can_start_job(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select c.status = 'active' from public.companies c where c.id = p_company), false) $$;

-- ---------------------------------------------------------------- Quick fill
create table public.form_fills (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  form_kind text not null check (form_kind in ('builtin', 'upload')),
  form_id text,                      -- built-in form id (domain/forms), when form_kind = 'builtin'
  storage_path text,                 -- the uploaded blank form, when form_kind = 'upload'
  file_name text check (file_name is null or length(file_name) <= 200),
  title text not null check (length(title) <= 200),
  questions jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  status text not null default 'asking' check (status in ('asking', 'ready')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((form_kind = 'builtin') = (form_id is not null)),
  check ((form_kind = 'upload') = (storage_path is not null))
);
create index form_fills_company_idx on public.form_fills (company_id, created_at desc);
alter table public.form_fills enable row level security;
grant select on public.form_fills to authenticated;
grant all on public.form_fills to service_role;
-- Members read their company's fills; every write goes through the server after it checks membership.
create policy form_fills_member_read on public.form_fills for select to authenticated using (app.is_member(company_id));

-- ---------------------------------------------------------------- permits paid for
create table public.permit_charges (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  subject_type text not null check (subject_type in ('fill', 'job')),
  subject_id uuid not null,
  paid_via text not null check (paid_via in ('subscription', 'payment')),
  stripe_session_id text unique,
  created_at timestamptz not null default now(),
  unique (subject_type, subject_id)
);
create index permit_charges_company_idx on public.permit_charges (company_id, created_at);
alter table public.permit_charges enable row level security;
grant select on public.permit_charges to authenticated;
grant all on public.permit_charges to service_role;
create policy permit_charges_member_read on public.permit_charges for select to authenticated using (app.is_member(company_id));

-- Does this subject belong to this company?
create function app.permit_subject_ok(p_company uuid, p_subject_type text, p_subject_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$
  select case p_subject_type
    when 'fill' then exists (select 1 from public.form_fills f where f.id = p_subject_id and f.company_id = p_company)
    when 'job' then exists (select 1 from public.jobs j where j.id = p_subject_id and j.company_id = p_company)
    else false end
$$;

-- Unlock one permit. Returns 'already' (paid before), 'claimed' (counted against Contractor Pro's
-- monthly allowance) or 'payment_required'. Serialized per company so two clicks can't both take the
-- last permit of the month. Server only.
create function public.claim_permit(p_company uuid, p_subject_type text, p_subject_id uuid, p_monthly_limit int) returns text
language plpgsql security definer set search_path = '' as
$$
declare v_plan text; v_status text; v_used int;
begin
  if not app.permit_subject_ok(p_company, p_subject_type, p_subject_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('permits:' || p_company::text));
  if exists (select 1 from public.permit_charges where subject_type = p_subject_type and subject_id = p_subject_id) then
    return 'already';
  end if;
  select plan, plan_status into v_plan, v_status from public.companies where id = p_company;
  if v_plan = 'contractor_pro' and v_status in ('active', 'past_due') then
    select count(*) into v_used from public.permit_charges
     where company_id = p_company and paid_via = 'subscription'
       and created_at >= date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York';
    if v_used < p_monthly_limit then
      insert into public.permit_charges (company_id, subject_type, subject_id, paid_via) values (p_company, p_subject_type, p_subject_id, 'subscription');
      return 'claimed';
    end if;
  end if;
  return 'payment_required';
end $$;
revoke all on function public.claim_permit(uuid, text, uuid, int) from public, anon, authenticated;
grant execute on function public.claim_permit(uuid, text, uuid, int) to service_role;

-- A paid Stripe checkout for one permit. Idempotent: Stripe retries are harmless. Server only.
create function public.record_permit_payment(p_company uuid, p_subject_type text, p_subject_id uuid, p_session text) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if not app.permit_subject_ok(p_company, p_subject_type, p_subject_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  insert into public.permit_charges (company_id, subject_type, subject_id, paid_via, stripe_session_id)
  values (p_company, p_subject_type, p_subject_id, 'payment', p_session)
  on conflict do nothing;
end $$;
revoke all on function public.record_permit_payment(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_permit_payment(uuid, text, uuid, text) to service_role;
