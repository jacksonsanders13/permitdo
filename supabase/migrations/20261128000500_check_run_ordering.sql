-- Fix found in tenant/invariant testing: check runs created in the same transaction share
-- now(), so "latest run" by ran_at was ambiguous. Order by a monotonic sequence instead.
alter table public.check_runs alter column ran_at set default clock_timestamp();
alter table public.check_runs add column seq bigint generated always as identity;
drop index public.check_runs_job_idx;
create index check_runs_job_seq_idx on public.check_runs (job_id, seq desc);

create or replace function public.approve_package(p_package_version_id uuid, p_expected_job_version int) returns void
language plpgsql security definer set search_path = '' as
$$
declare pv public.package_versions; j public.jobs; cr public.check_runs;
begin
  select * into pv from public.package_versions where id = p_package_version_id for update;
  if not found or not app.is_member(pv.company_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not app.is_qualifier(pv.company_id) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;
  if not app.credentials_active(pv.company_id) then
    raise exception 'CREDENTIALS_INACTIVE' using errcode = 'P0001';
  end if;
  if pv.status <> 'draft' then raise exception 'PACKAGE_NOT_DRAFT' using errcode = 'P0001'; end if;
  select * into j from public.jobs where id = pv.job_id for update;
  if j.version <> p_expected_job_version then raise exception 'STALE_VIEW' using errcode = 'P0001'; end if;
  if j.status <> 'checked' then raise exception 'JOB_NOT_CHECKED' using errcode = 'P0001'; end if;
  select * into cr from public.check_runs where job_id = j.id order by seq desc limit 1;
  if not found or cr.id <> pv.check_run_id or cr.facts_hash <> pv.facts_hash
     or cr.facts_hash <> app.job_facts_hash(j.id) then
    raise exception 'STALE_CHECKS' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.findings f where f.check_run_id = cr.id and f.outcome = 'fail') then
    raise exception 'CHECKS_FAILED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.engineer_items e where e.job_id = j.id and e.status <> 'resolved') then
    raise exception 'ENGINEER_ITEMS_OPEN' using errcode = 'P0001';
  end if;
  update public.package_versions set status = 'approved', approved_by = auth.uid(), approved_at = now()
   where id = pv.id;
  update public.jobs set status = 'approved', updated_at = now() where id = j.id;
  perform app.emit(pv.company_id, 'PackageApproved',
                   jsonb_build_object('job_id', j.id, 'package_version_id', pv.id, 'facts_hash', pv.facts_hash));
end $$;
