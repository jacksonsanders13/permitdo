-- Reference data for the MVP and the server-only command that records a check run.

-- ---------------------------------------------------------------- rule set
insert into public.rule_sets (version, description, rules) values (
  'fl-hvhz-openings-1.0.0',
  'Residential impact window/door replacement, Miami-Dade and Broward HVHZ. Logic: web/src/domain/rules/engine.ts',
  '["PA_PRESENT","PA_EXPIRED","PA_HVHZ","PA_CODE_EDITION","DP_POSITIVE","DP_NEGATIVE","SIZE_WITHIN","MULLION_COVERED","FBC_VERIFIED","LICENSE_ACTIVE","INSURANCE_ACTIVE","CONTRACT_SIGNED"]'::jsonb
) on conflict (version) do nothing;

-- ---------------------------------------------------------------- placeholder jurisdictions (replace once D1 is decided)
-- FBC 8th edition (2023) is current; both counties are HVHZ. Deadline rules stay off (legally_verified = false).
with j as (
  insert into public.jurisdictions (code, name, county, active) values
    ('miami-dade-unincorporated', 'Miami-Dade County (unincorporated)', 'miami-dade', true),
    ('city-of-miami',             'City of Miami',                      'miami-dade', true),
    ('broward-unincorporated',    'Broward County (unincorporated)',    'broward',    true)
  on conflict (code) do nothing
  returning id
)
insert into public.jurisdiction_profiles (jurisdiction_id, version, hvhz, current_code_edition_year, profile, effective_from)
select id, 1, true, 2023, '{"note":"MVP placeholder profile: forms and upload checklist not yet captured"}'::jsonb, '2026-01-01'
from j;

-- ---------------------------------------------------------------- RecordCheckRun (server only)
-- The server runs the TypeScript engine on facts it read for this job version, then calls this.
-- The facts hash is computed here, in the same transaction, so it always matches what was checked.
create function public.record_check_run(p_job uuid, p_expected_job_version int, p_rule_set_version text, p_findings jsonb)
returns uuid
language plpgsql security definer set search_path = '' as
$$
declare j public.jobs; v_rs uuid; v_run uuid; f jsonb; v_opening uuid;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if j.version <> p_expected_job_version then raise exception 'STALE_FACTS' using errcode = 'P0001'; end if;
  if j.status not in ('draft','needs_confirmation','checked') then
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

revoke execute on function public.record_check_run(uuid, int, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_check_run(uuid, int, text, jsonb) to service_role;
