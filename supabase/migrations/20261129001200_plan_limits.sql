-- Plan limits enforced in the database too, so a direct API insert can't skip them.
-- Mirrors web/src/domain/plans.ts (Starter: 3 new jobs a month; trial: 14 days of Pro).
-- Limits only stop NEW jobs; nothing ever blocks reading or working existing ones.
create function app.can_start_job(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$
  select case
    when c.plan = 'trial' then c.trial_ends_at > now()
    when c.plan_status not in ('active','past_due','trialing') then false
    when c.plan = 'starter' then (
      select count(*) from public.jobs j
       where j.company_id = c.id
         and j.created_at >= date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York'
    ) < 3
    else true
  end
  from public.companies c where c.id = p_company
$$;
grant execute on function app.can_start_job(uuid) to authenticated;

drop policy jobs_member_insert on public.jobs;
create policy jobs_member_insert on public.jobs for insert to authenticated
  with check (app.is_member(company_id) and app.can_start_job(company_id));
