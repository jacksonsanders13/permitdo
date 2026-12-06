-- Security pass (2026-12-06): rate limits, a site-wide AI ceiling, one company per person, a
-- race-free start for the free plan's open-permit limit, Pro allowance only while the subscription
-- is paid up, payment outcomes the webhook can act on, and the retired Florida and Team commands
-- closed to signed-in users.

-- ---------------------------------------------------------------- rate limits
-- One row per attempt. Keys look like 'signin:ip:1.2.3.4' or 'signin:email:x@y.com'.
create table public.rate_hits (
  id bigint generated always as identity primary key,
  key text not null check (length(key) <= 300),
  at timestamptz not null default now()
);
create index rate_hits_key_at_idx on public.rate_hits (key, at);
alter table public.rate_hits enable row level security;
grant all on public.rate_hits to service_role;

-- Records an attempt and says whether it's allowed: true while there have been fewer than p_max
-- attempts for this key in the last p_window_seconds. Serialized per key. Old rows for the key are
-- cleared as it goes. Server only.
create function public.rate_limit_hit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = '' as
$$
declare v_used int;
begin
  perform pg_advisory_xact_lock(hashtext('rate:' || p_key));
  delete from public.rate_hits where key = p_key and at < now() - make_interval(secs => greatest(p_window_seconds, 86400));
  select count(*) into v_used from public.rate_hits where key = p_key and at >= now() - make_interval(secs => p_window_seconds);
  if v_used >= p_max then return false; end if;
  insert into public.rate_hits (key) values (p_key);
  return true;
end $$;
revoke all on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;

-- ---------------------------------------------------------------- AI: a ceiling for the whole site
-- Same as before, plus p_global_limit: across every company, no more than this many calls a day,
-- so a crowd of new free accounts can't run up the Anthropic bill. The chat falls back to its own
-- word matching when a claim is refused.
create function public.claim_ai_call(p_company uuid, p_kind text, p_limit int, p_global_limit int) returns boolean
language plpgsql security definer set search_path = '' as
$$
declare v_used int; v_day timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  perform pg_advisory_xact_lock(hashtext('ai_calls:' || p_company::text));
  select count(*) into v_used from public.ai_calls where company_id = p_company and created_at >= v_day;
  if v_used >= p_limit then return false; end if;
  select count(*) into v_used from public.ai_calls where created_at >= v_day;
  if v_used >= p_global_limit then return false; end if;
  insert into public.ai_calls (company_id, kind) values (p_company, p_kind);
  return true;
end $$;
revoke all on function public.claim_ai_call(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.claim_ai_call(uuid, text, int, int) to service_role;

-- ---------------------------------------------------------------- one company per person
-- Someone who already runs or belongs to a company gets that company back instead of a new one,
-- so the free plan's limits can't be multiplied by making more companies.
create or replace function public.create_company(p_name text) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('create_company:' || auth.uid()::text));
  select company_id into v_id from public.members where user_id = auth.uid() and status = 'active' order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.companies (name) values (p_name) returning id into v_id;
  insert into public.members (company_id, user_id, role) values (v_id, auth.uid(), 'qualifier');
  return v_id;
end $$;

-- ---------------------------------------------------------------- free plan: permits going at once
-- Starts a permit request. With p_free_limit set (a company that hasn't paid), refuses (returns null)
-- once that many are open; the lock makes simultaneous clicks count one at a time. Server only.
create function public.start_permit_request(p_company uuid, p_user uuid, p_free_limit int) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare v_open int; v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('permit_requests:' || p_company::text));
  if p_free_limit is not null then
    select count(*) into v_open from public.permit_requests where company_id = p_company and status <> 'closed';
    if v_open >= p_free_limit then return null; end if;
  end if;
  insert into public.permit_requests (company_id, created_by, state)
  values (p_company, p_user, '{"step":"address","answers":{}}'::jsonb)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.start_permit_request(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.start_permit_request(uuid, uuid, int) to service_role;

-- ---------------------------------------------------------------- Pro allowance only while paid up
create or replace function public.claim_permit(p_company uuid, p_subject_type text, p_subject_id uuid, p_monthly_limit int) returns text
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
  -- 'active' only: a failed renewal (past_due) pays per permit until the card goes through.
  if v_plan = 'contractor_pro' and v_status = 'active' then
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

-- ---------------------------------------------------------------- payments the webhook can act on
-- Returns 'recorded' (new, or this same checkout again), 'duplicate' (the permit was already paid
-- by another checkout or the Pro allowance) or 'missing' (the permit or company is gone). The
-- webhook refunds the last two.
drop function public.record_permit_payment(uuid, text, uuid, text);
create function public.record_permit_payment(p_company uuid, p_subject_type text, p_subject_id uuid, p_session text) returns text
language plpgsql security definer set search_path = '' as
$$
declare v_session text;
begin
  if not app.permit_subject_ok(p_company, p_subject_type, p_subject_id) then
    return 'missing';
  end if;
  perform pg_advisory_xact_lock(hashtext('permits:' || p_company::text));
  select stripe_session_id into v_session from public.permit_charges where subject_type = p_subject_type and subject_id = p_subject_id;
  if found then
    return case when v_session = p_session then 'recorded' else 'duplicate' end;
  end if;
  insert into public.permit_charges (company_id, subject_type, subject_id, paid_via, stripe_session_id)
  values (p_company, p_subject_type, p_subject_id, 'payment', p_session);
  return 'recorded';
end $$;
revoke all on function public.record_permit_payment(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_permit_payment(uuid, text, uuid, text) to service_role;

-- ---------------------------------------------------------------- close what the app no longer uses
-- Florida jobs, packages, replies and the Team feature were removed from the app. Their commands
-- stay in the database (with their data) but signed-in users can no longer call them.
revoke execute on function public.accept_invite(text) from authenticated;
revoke execute on function public.acknowledge_engineer_item(uuid) from authenticated;
revoke execute on function public.approve_package(uuid, int) from authenticated;
revoke execute on function public.approve_reply(uuid) from authenticated;
revoke execute on function public.company_members(uuid) from authenticated;
revoke execute on function public.mark_permit_issued(uuid, text, date) from authenticated;
revoke execute on function public.my_sms(uuid) from authenticated;
revoke execute on function public.record_submission(uuid, date, text) from authenticated;
revoke execute on function public.remove_member(uuid) from authenticated;
revoke execute on function public.revoke_invite(uuid) from authenticated;
revoke execute on function public.set_my_sms(uuid, text, boolean) from authenticated;

-- Colleagues' phone numbers and text-message consent aren't for everyone in the company.
revoke select on public.members from authenticated;
grant select (id, company_id, user_id, role, status, created_at) on public.members to authenticated;

-- New functions start closed: each one is granted on purpose.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
