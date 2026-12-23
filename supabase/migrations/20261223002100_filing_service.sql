-- PermitDo becomes a filing service (2026-12-23): a contractor sends a job, PermitDo prepares the
-- permit, a person checks it and files it with the town. Adds the jobs and their messages, the
-- contractor's written permission to file, and the PermitDo admin side.
--
-- Two rules this file enforces, whatever the app does:
--  1. Nothing can be marked filed without the company's signed permission on record.
--  2. Admin data comes only from functions that check app.is_platform_admin(): on the admin list AND
--     signed in with a second factor in the last 12 hours. There are no admin policies on tables, so an
--     admin's ordinary session sees only their own company, like anyone else's.

-- ---------------------------------------------------------------- jobs
create table public.service_jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('fence','shed','deck','plumbing','electrical','hvac','other')),
  address text not null check (length(trim(address)) between 1 and 200),
  description text not null check (length(trim(description)) between 1 and 2000),
  -- new: just in. needs_info: waiting on the contractor. preparing: with PermitDo. filed: with the town.
  -- corrections: the town asked for changes. approved: permit issued. done: finished. cancelled.
  status text not null default 'new' check (status in ('new','needs_info','preparing','filed','corrections','approved','done','cancelled')),
  jurisdiction text check (jurisdiction is null or length(jurisdiction) <= 100),
  permit_number text check (permit_number is null or length(permit_number) <= 60),
  town_fee_cents int check (town_fee_cents between 0 and 10000000),
  inspection_on date,
  filed_at timestamptz,
  approved_at timestamptz,
  request_id uuid unique references public.permit_requests(id) on delete set null,   -- PermitDo's own prep (fences and sheds)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create index service_jobs_company_idx on public.service_jobs (company_id, updated_at desc);
create index service_jobs_status_idx on public.service_jobs (status, updated_at);

create table public.service_messages (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  job_id uuid not null,
  author text not null check (author in ('contractor','permitdo')),
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.service_jobs (company_id, id) on delete cascade
);
create index service_messages_job_idx on public.service_messages (job_id, id);

-- Every change of status, shown to the contractor as the job's history.
create table public.service_events (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  job_id uuid not null,
  status text not null,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.service_jobs (company_id, id) on delete cascade
);
create index service_events_job_idx on public.service_events (job_id, id);

-- PermitDo's own notes. Contractors never see these: no policy, no grant.
create table public.service_notes (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  job_id uuid not null,
  author_id uuid references auth.users(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.service_jobs (company_id, id) on delete cascade
);
create index service_notes_job_idx on public.service_notes (job_id, id);

-- ---------------------------------------------------------------- permission to file
-- The exact words agreed to are kept with the signature. Rows are never edited; taking permission back
-- fills in revoked_at, and signing again adds a row.
create table public.filing_authorizations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  signed_by uuid references auth.users(id) on delete set null,
  signed_name text not null check (length(trim(signed_name)) between 2 and 200),
  statement text not null check (length(statement) between 20 and 5000),
  version text not null,
  signed_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index filing_authorizations_one_live on public.filing_authorizations (company_id) where revoked_at is null;

-- ---------------------------------------------------------------- admins
-- Who runs PermitDo. No API access at all: rows are added by hand in the SQL editor (docs/runbook.md).
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

-- Append-only record of what admins opened and changed. Company and job ids are kept after a deletion.
create table public.admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  action text not null,
  company_id uuid,
  job_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_recent_idx on public.admin_audit (created_at desc);

create function app.admin_audit_append_only() returns trigger
language plpgsql set search_path = '' as
$$ begin raise exception 'AUDIT_APPEND_ONLY' using errcode = 'P0001'; end $$;
create trigger admin_audit_no_change before update or delete on public.admin_audit
  for each row execute function app.admin_audit_append_only();
create trigger admin_audit_no_truncate before truncate on public.admin_audit
  for each statement execute function app.admin_audit_append_only();

-- ---------------------------------------------------------------- who can read what
alter table public.service_jobs enable row level security;
alter table public.service_messages enable row level security;
alter table public.service_events enable row level security;
alter table public.service_notes enable row level security;
alter table public.filing_authorizations enable row level security;
alter table public.platform_admins enable row level security;
alter table public.admin_audit enable row level security;

revoke all on public.service_jobs, public.service_messages, public.service_events, public.service_notes,
  public.filing_authorizations, public.platform_admins, public.admin_audit from anon, authenticated;
grant select on public.service_jobs, public.service_messages, public.service_events, public.filing_authorizations to authenticated;
grant all on public.service_jobs, public.service_messages, public.service_events, public.service_notes, public.filing_authorizations to service_role;
-- The server key can't make an admin or rewrite the log: a leaked key isn't a way in here.
revoke all on public.platform_admins, public.admin_audit from service_role;

create policy service_jobs_member_read on public.service_jobs for select to authenticated using (app.is_member(company_id));
create policy service_messages_member_read on public.service_messages for select to authenticated using (app.is_member(company_id));
create policy service_events_member_read on public.service_events for select to authenticated using (app.is_member(company_id));
create policy filing_authorizations_member_read on public.filing_authorizations for select to authenticated using (app.is_member(company_id));

-- ---------------------------------------------------------------- history, kept by the database
create function app.on_service_job_change() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  if tg_op = 'INSERT' then
    insert into public.service_events (company_id, job_id, status) values (new.company_id, new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.service_events (company_id, job_id, status) values (new.company_id, new.id, new.status);
  end if;
  return new;
end $$;
create trigger service_job_history after insert or update of status on public.service_jobs
  for each row execute function app.on_service_job_change();

-- Rule 1. A trigger, so no function (or later code with the server key) can skip it.
create function app.require_filing_permission() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  if new.status = 'filed' and (tg_op = 'INSERT' or old.status is distinct from 'filed')
     and not exists (select 1 from public.filing_authorizations a where a.company_id = new.company_id and a.revoked_at is null) then
    raise exception 'AUTHORIZATION_REQUIRED' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  if new.status = 'filed' then new.filed_at := coalesce(new.filed_at, now()); end if;
  if new.status = 'approved' then new.approved_at := coalesce(new.approved_at, now()); end if;
  return new;
end $$;
create trigger service_job_permission before insert or update on public.service_jobs
  for each row execute function app.require_filing_permission();

-- ---------------------------------------------------------------- what a contractor can do
create function public.create_service_job(p_company uuid, p_kind text, p_address text, p_description text) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare v_id uuid;
begin
  if not app.is_member(p_company) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  insert into public.service_jobs (company_id, created_by, kind, address, description)
  values (p_company, auth.uid(), p_kind, trim(p_address), trim(p_description)) returning id into v_id;
  return v_id;
end $$;

-- A reply also hands the job back to PermitDo when it was waiting on the contractor.
create function public.reply_service_job(p_job uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  select * into j from public.service_jobs where id = p_job for update;
  if not found or not app.is_member(j.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if j.status in ('done','cancelled') then raise exception 'JOB_CLOSED' using errcode = 'P0001'; end if;
  insert into public.service_messages (company_id, job_id, author, body) values (j.company_id, j.id, 'contractor', trim(p_body));
  update public.service_jobs set status = case when j.status = 'needs_info' then 'preparing' else j.status end where id = j.id;
end $$;

-- Only before it's with the town; after that PermitDo has to withdraw it there first.
create function public.cancel_service_job(p_job uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  select * into j from public.service_jobs where id = p_job for update;
  if not found or not app.is_member(j.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if j.status not in ('new','needs_info','preparing') then raise exception 'JOB_ALREADY_FILED' using errcode = 'P0001'; end if;
  update public.service_jobs set status = 'cancelled' where id = j.id;
end $$;

create function public.sign_filing_authorization(p_company uuid, p_name text, p_statement text, p_version text) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if not app.is_qualifier(p_company) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;
  update public.filing_authorizations set revoked_at = now() where company_id = p_company and revoked_at is null;
  insert into public.filing_authorizations (company_id, signed_by, signed_name, statement, version)
  values (p_company, auth.uid(), trim(p_name), p_statement, p_version);
end $$;

create function public.revoke_filing_authorization(p_company uuid) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if not app.is_qualifier(p_company) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;
  update public.filing_authorizations set revoked_at = now() where company_id = p_company and revoked_at is null;
end $$;

-- ---------------------------------------------------------------- the admin check
create function app.on_admin_list() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid())) $$;

-- Rule 2. `aal2` means this session passed a second factor; `amr` says when.
create function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as
$$
  select app.on_admin_list()
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (
       select 1
         from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) m
        where jsonb_typeof(m) = 'object' and m ->> 'method' in ('totp','mfa/totp')
          and jsonb_typeof(m -> 'timestamp') = 'number'
          and to_timestamp((m ->> 'timestamp')::double precision) > now() - interval '12 hours')
$$;

create function app.assert_platform_admin() returns void
language plpgsql stable set search_path = '' as
$$ begin if not app.is_platform_admin() then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if; end $$;

create function app.log_admin(p_action text, p_company uuid, p_job uuid, p_detail jsonb) returns void
language sql security definer set search_path = '' as
$$ insert into public.admin_audit (admin_id, action, company_id, job_id, detail) values (auth.uid(), p_action, p_company, p_job, coalesce(p_detail, '{}'::jsonb)) $$;

-- For the app: is this login on the list, and has it passed the second step?
create function public.admin_access() returns jsonb
language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('listed', app.on_admin_list(), 'verified', app.is_platform_admin()) $$;

-- ---------------------------------------------------------------- what an admin can see
create function public.admin_jobs() returns jsonb
language plpgsql stable security definer set search_path = '' as
$$
begin
  perform app.assert_platform_admin();
  return coalesce((
    select jsonb_agg(row order by row ->> 'updated_at' desc) from (
      select jsonb_build_object(
        'id', j.id, 'kind', j.kind, 'address', j.address, 'status', j.status, 'jurisdiction', j.jurisdiction,
        'permit_number', j.permit_number, 'inspection_on', j.inspection_on, 'created_at', j.created_at, 'updated_at', j.updated_at,
        'company_id', j.company_id, 'company_name', c.name,
        'authorized', exists (select 1 from public.filing_authorizations a where a.company_id = j.company_id and a.revoked_at is null),
        'paid', exists (select 1 from public.permit_charges p where p.subject_type = 'service' and p.subject_id = j.id),
        'last_author', (select m.author from public.service_messages m where m.job_id = j.id order by m.id desc limit 1)
      ) as row
      from public.service_jobs j join public.companies c on c.id = j.company_id
      order by j.updated_at desc limit 500) s), '[]'::jsonb);
end $$;

create function public.admin_job(p_job uuid) returns jsonb
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  perform app.assert_platform_admin();
  select * into j from public.service_jobs where id = p_job;
  if not found then return null; end if;
  perform app.log_admin('opened_job', j.company_id, j.id, null);
  return jsonb_build_object(
    'job', to_jsonb(j),
    'company', (select jsonb_build_object('id', c.id, 'name', c.name, 'address_line', c.address_line, 'city', c.city, 'state', c.state, 'zip', c.zip,
                                          'phone', c.phone, 'email', c.email, 'qualifier_name', c.qualifier_name)
                  from public.companies c where c.id = j.company_id),
    'license', (select jsonb_build_object('number', l.number, 'license_type', l.license_type, 'expires_on', l.expires_on)
                  from public.licenses l where l.company_id = j.company_id order by l.expires_on desc limit 1),
    'authorization', (select jsonb_build_object('signed_name', a.signed_name, 'signed_at', a.signed_at, 'statement', a.statement)
                        from public.filing_authorizations a where a.company_id = j.company_id and a.revoked_at is null),
    'paid', exists (select 1 from public.permit_charges p where p.subject_type = 'service' and p.subject_id = j.id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body, 'created_at', m.created_at) order by m.id) from public.service_messages m where m.job_id = j.id), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'created_at', n.created_at) order by n.id) from public.service_notes n where n.job_id = j.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'status', e.status, 'created_at', e.created_at) order by e.id) from public.service_events e where e.job_id = j.id), '[]'::jsonb),
    'request', (select to_jsonb(r) from public.permit_requests r where r.id = j.request_id and r.company_id = j.company_id));
end $$;

create function public.admin_customers() returns jsonb
language plpgsql stable security definer set search_path = '' as
$$
begin
  perform app.assert_platform_admin();
  return coalesce((
    select jsonb_agg(row order by row ->> 'created_at' desc) from (
      select jsonb_build_object(
        'id', c.id, 'name', c.name, 'phone', c.phone, 'email', c.email, 'qualifier_name', c.qualifier_name, 'trades', c.trades, 'created_at', c.created_at,
        'authorized_at', (select a.signed_at from public.filing_authorizations a where a.company_id = c.id and a.revoked_at is null),
        'has_license', exists (select 1 from public.licenses l where l.company_id = c.id),
        'open_jobs', (select count(*) from public.service_jobs j where j.company_id = c.id and j.status not in ('done','cancelled')),
        'all_jobs', (select count(*) from public.service_jobs j where j.company_id = c.id),
        'paid_jobs', (select count(*) from public.permit_charges p where p.company_id = c.id and p.subject_type = 'service')
      ) as row from public.companies c order by c.created_at desc limit 500) s), '[]'::jsonb);
end $$;

create function public.admin_log(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as
$$
begin
  perform app.assert_platform_admin();
  return coalesce((
    select jsonb_agg(row order by (row ->> 'id')::bigint desc) from (
      select jsonb_build_object('id', a.id, 'action', a.action, 'detail', a.detail, 'created_at', a.created_at, 'job_id', a.job_id,
        'admin_email', (select u.email from auth.users u where u.id = a.admin_id),
        'company_name', (select c.name from public.companies c where c.id = a.company_id),
        'address', (select j.address from public.service_jobs j where j.id = a.job_id)) as row
      from public.admin_audit a order by a.id desc limit least(greatest(p_limit, 1), 500)) s), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- what an admin can change
create function public.admin_update_job(p_job uuid, p_status text, p_jurisdiction text, p_permit_number text, p_town_fee_cents int, p_inspection_on date) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  perform app.assert_platform_admin();
  select * into j from public.service_jobs where id = p_job for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  update public.service_jobs
     set status = p_status, jurisdiction = nullif(trim(coalesce(p_jurisdiction, '')), ''), permit_number = nullif(trim(coalesce(p_permit_number, '')), ''),
         town_fee_cents = p_town_fee_cents, inspection_on = p_inspection_on
   where id = j.id;
  perform app.log_admin('updated_job', j.company_id, j.id, jsonb_build_object(
    'from', jsonb_build_object('status', j.status, 'jurisdiction', j.jurisdiction, 'permit_number', j.permit_number, 'town_fee_cents', j.town_fee_cents, 'inspection_on', j.inspection_on),
    'to', jsonb_build_object('status', p_status, 'jurisdiction', p_jurisdiction, 'permit_number', p_permit_number, 'town_fee_cents', p_town_fee_cents, 'inspection_on', p_inspection_on)));
end $$;

create function public.admin_message(p_job uuid, p_body text, p_needs_info boolean) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  perform app.assert_platform_admin();
  select * into j from public.service_jobs where id = p_job for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  insert into public.service_messages (company_id, job_id, author, body) values (j.company_id, j.id, 'permitdo', trim(p_body));
  update public.service_jobs set status = case when p_needs_info and j.status in ('new','preparing') then 'needs_info' else j.status end where id = j.id;
  perform app.log_admin('messaged', j.company_id, j.id, jsonb_build_object('asked', p_needs_info));
end $$;

create function public.admin_note(p_job uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  perform app.assert_platform_admin();
  select * into j from public.service_jobs where id = p_job;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  insert into public.service_notes (company_id, job_id, author_id, body) values (j.company_id, j.id, auth.uid(), trim(p_body));
  perform app.log_admin('noted', j.company_id, j.id, null);
end $$;

-- For things the server does for an admin after its own check, like opening the package.
create function public.admin_record(p_action text, p_job uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare v_company uuid;
begin
  perform app.assert_platform_admin();
  if p_action not in ('opened_package') then raise exception 'INVALID_INPUT' using errcode = 'P0001'; end if;
  select company_id into v_company from public.service_jobs where id = p_job;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  perform app.log_admin(p_action, v_company, p_job, null);
end $$;

-- ---------------------------------------------------------------- PermitDo's own prep (server only)
-- Links the prep to its job and posts what it said. `p_status` moves the job only while it's still
-- being worked on, so a slow map lookup can't undo something a person did meanwhile.
create function public.save_service_prep(p_company uuid, p_job uuid, p_request uuid, p_message text, p_status text) returns void
language plpgsql security definer set search_path = '' as
$$
declare j public.service_jobs;
begin
  if p_status is not null and p_status not in ('needs_info','preparing') then raise exception 'INVALID_INPUT' using errcode = 'P0001'; end if;
  select * into j from public.service_jobs where id = p_job and company_id = p_company for update;
  if not found or not exists (select 1 from public.permit_requests r where r.id = p_request and r.company_id = p_company) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  update public.service_jobs set request_id = p_request where id = j.id;
  if j.status not in ('new','needs_info','preparing') then return; end if;
  if length(trim(coalesce(p_message, ''))) > 0 then
    insert into public.service_messages (company_id, job_id, author, body) values (p_company, j.id, 'permitdo', left(trim(p_message), 2000));
  end if;
  if p_status is not null then update public.service_jobs set status = p_status where id = j.id; end if;
end $$;

-- ---------------------------------------------------------------- paying for a filed permit
alter table public.permit_charges drop constraint permit_charges_subject_type_check;
alter table public.permit_charges add constraint permit_charges_subject_type_check check (subject_type in ('fill', 'job', 'request', 'service'));

create or replace function app.permit_subject_ok(p_company uuid, p_subject_type text, p_subject_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$
  select case p_subject_type
    when 'fill' then exists (select 1 from public.form_fills f where f.id = p_subject_id and f.company_id = p_company)
    when 'job' then exists (select 1 from public.jobs j where j.id = p_subject_id and j.company_id = p_company)
    when 'request' then exists (select 1 from public.permit_requests r where r.id = p_subject_id and r.company_id = p_company)
    when 'service' then exists (select 1 from public.service_jobs s where s.id = p_subject_id and s.company_id = p_company)
    else false end
$$;

-- ---------------------------------------------------------------- who can call what
do $$
declare f text;
begin
  foreach f in array array[
    'create_service_job(uuid,text,text,text)', 'reply_service_job(uuid,text)', 'cancel_service_job(uuid)',
    'sign_filing_authorization(uuid,text,text,text)', 'revoke_filing_authorization(uuid)', 'admin_access()',
    'admin_jobs()', 'admin_job(uuid)', 'admin_customers()', 'admin_log(int)',
    'admin_update_job(uuid,text,text,text,int,date)', 'admin_message(uuid,text,boolean)', 'admin_note(uuid,text)', 'admin_record(text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.save_service_prep(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.save_service_prep(uuid, uuid, uuid, text, text) to service_role;
revoke all on function app.on_admin_list(), app.is_platform_admin(), app.assert_platform_admin(), app.log_admin(text, uuid, uuid, jsonb),
  app.on_service_job_change(), app.require_filing_permission(), app.admin_audit_append_only() from public, anon, authenticated;
