-- Checks the filing service's rules on a throwaway local Postgres (never on the real database).
-- Usage: supabase/tests/run.sh
\set ON_ERROR_STOP on
create function pg_temp.become(p_user uuid, p_claims jsonb default '{}') returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', (jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1') || p_claims)::text, false); end $$;
create function pg_temp.fails(p_sql text, p_expect text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm !~ p_expect then raise exception 'wrong error for [%]: %', p_sql, sqlerrm; end if;
    raise notice 'ok: refused (%): %', p_expect, left(p_sql, 90); return;
  end;
  raise exception 'SHOULD HAVE FAILED: %', p_sql;
end $$;
create function pg_temp.ok(p_true boolean, p_what text) returns void language plpgsql as $$
begin if p_true is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@x.test'), ('00000000-0000-0000-0000-00000000000b','b@x.test'),
  ('00000000-0000-0000-0000-00000000000c','staff@x.test'), ('00000000-0000-0000-0000-0000000000ad','admin@x.test');
insert into public.companies (id, name) values ('10000000-0000-0000-0000-00000000000a','A Co'), ('10000000-0000-0000-0000-00000000000b','B Co');
insert into public.members (company_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000a','qualifier'),
  ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000c','staff'),
  ('10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000b','qualifier');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000ad');
create temp table t (k text primary key, v uuid); grant all on t to authenticated, service_role;

-- a contractor sends a job
set role authenticated;
select pg_temp.become('00000000-0000-0000-0000-00000000000a');
insert into t select 'job', public.create_service_job('10000000-0000-0000-0000-00000000000a','plumbing','123 Oak St',' Water heater swap ');
select pg_temp.ok((select count(*) = 1 from public.service_jobs) and (select count(*) = 1 from public.service_events), 'A sees the job and its history');
select pg_temp.fails($$select public.create_service_job('10000000-0000-0000-0000-00000000000b','fence','1 B St','x')$$, 'NOT_FOUND');
select pg_temp.fails($$update public.service_jobs set status = 'approved'$$, 'permission denied');
select pg_temp.fails($$insert into public.platform_admins (user_id) values (auth.uid())$$, 'permission denied');
select pg_temp.fails($$select * from public.platform_admins$$, 'permission denied');
select pg_temp.fails($$select * from public.service_notes$$, 'permission denied');
select pg_temp.fails($$select * from public.admin_audit$$, 'permission denied');
select pg_temp.fails($$select public.admin_jobs()$$, 'NOT_FOUND');
select pg_temp.fails($$select public.save_service_prep(null,null,null,null,null)$$, 'permission denied');
select pg_temp.fails($$select app.log_admin('x',null,null,null)$$, 'permission denied');
-- even with a second factor, someone off the list isn't an admin
select pg_temp.become('00000000-0000-0000-0000-00000000000a', jsonb_build_object('aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now())))));
select pg_temp.fails($$select public.admin_jobs()$$, 'NOT_FOUND');

-- another company can't see or touch it
select pg_temp.become('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*) = 0 from public.service_jobs) and (select count(*) = 0 from public.service_events), 'B sees none of A''s');
select pg_temp.fails(format('select public.reply_service_job(%L, ''hi'')', (select v from t where k='job')), 'NOT_FOUND');
select pg_temp.fails(format('select public.cancel_service_job(%L)', (select v from t where k='job')), 'NOT_FOUND');
select pg_temp.fails($$select public.sign_filing_authorization('10000000-0000-0000-0000-00000000000a','Mallory','this is a long enough statement','v1')$$, 'NOT_QUALIFIER');

-- office staff can't sign for the license holder
select pg_temp.become('00000000-0000-0000-0000-00000000000c');
select pg_temp.fails($$select public.sign_filing_authorization('10000000-0000-0000-0000-00000000000a','Staff','this is a long enough statement','v1')$$, 'NOT_QUALIFIER');

-- the admin: password alone, an old second step, and a malformed session all get nothing
select pg_temp.become('00000000-0000-0000-0000-0000000000ad');
select pg_temp.ok(public.admin_access() = '{"listed": true, "verified": false}'::jsonb, 'admin without a second step is listed, not verified');
select pg_temp.fails($$select public.admin_jobs()$$, 'NOT_FOUND');
select pg_temp.fails($$select public.admin_customers()$$, 'NOT_FOUND');
select pg_temp.fails($$select public.admin_log()$$, 'NOT_FOUND');
select pg_temp.become('00000000-0000-0000-0000-0000000000ad', jsonb_build_object('aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now()) - 13*3600))));
select pg_temp.fails($$select public.admin_jobs()$$, 'NOT_FOUND');
select pg_temp.become('00000000-0000-0000-0000-0000000000ad', '{"aal":"aal2","amr":["totp"]}');
select pg_temp.fails($$select public.admin_jobs()$$, 'NOT_FOUND');
select pg_temp.become('00000000-0000-0000-0000-0000000000ad', jsonb_build_object('aal','aal1','amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now())))));
select pg_temp.fails(format('select public.admin_job(%L)', (select v from t where k='job')), 'NOT_FOUND');

-- the admin, verified
select pg_temp.become('00000000-0000-0000-0000-0000000000ad', jsonb_build_object('aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',1), jsonb_build_object('method','totp','timestamp',extract(epoch from now())))));
select pg_temp.ok(jsonb_array_length(public.admin_jobs()) = 1 and jsonb_array_length(public.admin_customers()) = 2, 'verified admin sees every job and customer');
select pg_temp.ok((select count(*) = 0 from public.service_jobs) and (select count(*) = 0 from public.companies), 'but tables still show an admin only their own company');
select public.admin_message((select v from t where k='job'), 'Gas or electric?', true);
select public.admin_note((select v from t where k='job'), 'Call him after 3');
select pg_temp.ok(public.admin_job((select v from t where k='job')) #>> '{job,status}' = 'needs_info', 'asking a question waits on the contractor');
select pg_temp.fails(format('select public.admin_update_job(%L,''filed'',''Raleigh'',''P-1'',7500,null)', (select v from t where k='job')), 'AUTHORIZATION_REQUIRED');
select pg_temp.fails(format('select public.admin_update_job(%L,''nonsense'',null,null,null,null)', (select v from t where k='job')), 'service_jobs_status_check');

-- the contractor answers, then signs
select pg_temp.become('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) = 1 from public.service_messages), 'contractor sees the question, not the note');
select public.reply_service_job((select v from t where k='job'), 'Gas');
select pg_temp.ok((select status = 'preparing' from public.service_jobs), 'a reply hands it back');
select public.sign_filing_authorization('10000000-0000-0000-0000-00000000000a','Al Contractor','I give PermitDo permission to file.','v1');
select public.sign_filing_authorization('10000000-0000-0000-0000-00000000000a','Al Contractor','I give PermitDo permission to file.','v2');
select pg_temp.ok((select count(*) = 2 and count(*) filter (where revoked_at is null) = 1 from public.filing_authorizations), 'signing again keeps the old record and one live one');
select pg_temp.fails($$delete from public.filing_authorizations$$, 'permission denied');

-- now it can be filed, and can't be cancelled by the contractor after
select pg_temp.become('00000000-0000-0000-0000-0000000000ad', jsonb_build_object('aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now())))));
select public.admin_update_job((select v from t where k='job'),'filed','Raleigh','P-1',7500,null);
select pg_temp.ok(jsonb_array_length(public.admin_log()) >= 4, 'admin actions are logged');
select pg_temp.become('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select filed_at is not null and permit_number = 'P-1' from public.service_jobs), 'filed, with a date and number');
select pg_temp.fails(format('select public.cancel_service_job(%L)', (select v from t where k='job')), 'JOB_ALREADY_FILED');

-- the server key can't make admins, edit the log, or skip the permission rule
reset role; set role service_role;
select pg_temp.fails($$insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000000a')$$, 'permission denied');
select pg_temp.fails($$delete from public.admin_audit$$, 'permission denied');
select pg_temp.fails($$insert into public.service_jobs (company_id, kind, address, description, status) values ('10000000-0000-0000-0000-00000000000b','fence','1 B St','x','filed')$$, 'AUTHORIZATION_REQUIRED');
select pg_temp.ok(public.record_permit_payment('10000000-0000-0000-0000-00000000000a','service',(select v from t where k='job'),'cs_1') = 'recorded', 'a payment is recorded');
select pg_temp.ok(public.record_permit_payment('10000000-0000-0000-0000-00000000000a','service',(select v from t where k='job'),'cs_2') = 'duplicate', 'a second payment is caught');
select pg_temp.ok(public.record_permit_payment('10000000-0000-0000-0000-00000000000b','service',(select v from t where k='job'),'cs_3') = 'missing', 'another company''s payment is refused');
-- prep: links, posts, and can't undo what a person did
insert into public.permit_requests (id, company_id) values ('20000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000a');
select public.save_service_prep('10000000-0000-0000-0000-00000000000a',(select v from t where k='job'),'20000000-0000-0000-0000-00000000000a','late question','needs_info');
select pg_temp.ok((select status = 'filed' and request_id is not null from public.service_jobs) and (select count(*) = 0 from public.service_messages where body = 'late question'), 'late prep links but doesn''t reopen a filed job');
select pg_temp.fails($$select public.save_service_prep('10000000-0000-0000-0000-00000000000b',(select v from t where k='job'),'20000000-0000-0000-0000-00000000000a','x',null)$$, 'NOT_FOUND');
reset role;
select pg_temp.fails($$update public.admin_audit set action = 'x'$$, 'AUDIT_APPEND_ONLY');
select public.purge_company('10000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) = 0 from public.service_jobs) and (select count(*) = 0 from public.filing_authorizations) and (select count(*) > 0 from public.admin_audit), 'deleting a company removes its jobs and keeps the log');
set role anon;
select pg_temp.fails($$select * from public.service_jobs$$, 'permission denied');
select pg_temp.fails($$select public.admin_access()$$, 'permission denied');
reset role;
\echo ALL PASSED
