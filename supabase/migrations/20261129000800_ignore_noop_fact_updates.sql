-- Found by the e2e audit: re-saving a fact with identical values bumped the job version and
-- made check results look out of date. Only real changes count as fact changes.
create or replace function app.on_fact_change() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  if tg_op = 'UPDATE' and new is not distinct from old then return null; end if;
  if tg_op = 'DELETE' then perform app.bump_job(old.job_id, tg_table_name);
  else perform app.bump_job(new.job_id, tg_table_name); end if;
  return null;
end $$;

create or replace function app.on_job_update() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new is not distinct from old then return new; end if;
  if old.status in ('filed','issued','closed','cancelled') then
    raise exception 'JOB_LOCKED' using errcode = 'P0001';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  if old.status in ('draft','checked','approved','corrections') then new.status := 'needs_confirmation'; end if;
  perform app.void_drafts(old.id);
  perform app.emit(old.company_id, 'FactsChanged', jsonb_build_object('job_id', old.id, 'source', 'jobs'));
  return new;
end $$;
