-- Audit events record which job they belong to (when the row has one), so a job page can show its
-- own activity. Existing rows are unchanged (the log is append-only).
create or replace function app.audit_row() returns trigger
language plpgsql security definer set search_path = '' as
$$
declare v_row jsonb; v_changed jsonb; v_details jsonb := '{}'::jsonb; v_job text;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(n.key), '[]'::jsonb) into v_changed
      from jsonb_each(to_jsonb(new)) n where n.value is distinct from (to_jsonb(old) -> n.key);
    v_details := jsonb_build_object('changed', v_changed);
  end if;
  v_job := case when tg_table_name = 'jobs' then v_row ->> 'id' else v_row ->> 'job_id' end;
  if v_job is not null then v_details := v_details || jsonb_build_object('job_id', v_job); end if;
  -- a few human-readable handles so the activity list can say what changed
  if v_row ? 'mark' then v_details := v_details || jsonb_build_object('mark', v_row ->> 'mark'); end if;
  if tg_table_name = 'product_approvals' then v_details := v_details || jsonb_build_object('number', v_row ->> 'number'); end if;
  if tg_table_name = 'documents' then v_details := v_details || jsonb_build_object('file_name', v_row ->> 'file_name', 'kind', v_row ->> 'kind'); end if;
  if tg_table_name = 'package_versions' then v_details := v_details || jsonb_build_object('version_no', v_row ->> 'version_no', 'status', v_row ->> 'status'); end if;
  insert into public.audit_events (company_id, actor_user_id, actor_kind, action, subject_table, subject_id, details)
  values ((v_row ->> 'company_id')::uuid, auth.uid(),
          case when auth.uid() is null then 'system' else 'user' end,
          lower(tg_op) || ':' || tg_table_name, tg_table_name, (v_row ->> 'id')::uuid, v_details);
  return null;
end $$;

create index audit_job_idx on public.audit_events ((details ->> 'job_id'), at desc);
