-- A daily cap on AI calls per company, so one account (or a stuck button) can't run up the
-- Anthropic bill. Additive only. Server-only: the app claims a call before it makes one.
create table public.ai_calls (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null check (kind in ('read_document','draft_reply')),
  created_at timestamptz not null default now()
);
create index ai_calls_company_day_idx on public.ai_calls (company_id, created_at);
alter table public.ai_calls enable row level security;
grant all on public.ai_calls to service_role;

-- Atomically: if the company has made fewer than p_limit calls of any kind since midnight
-- Eastern, record one and return true; otherwise return false. The advisory lock serializes
-- concurrent claims for the same company so two requests can't both take the last slot.
create function public.claim_ai_call(p_company uuid, p_kind text, p_limit int) returns boolean
language plpgsql security definer set search_path = '' as
$$
declare v_used int;
begin
  perform pg_advisory_xact_lock(hashtext('ai_calls:' || p_company::text));
  select count(*) into v_used from public.ai_calls
   where company_id = p_company
     and created_at >= date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
  if v_used >= p_limit then return false; end if;
  insert into public.ai_calls (company_id, kind) values (p_company, p_kind);
  return true;
end $$;
revoke all on function public.claim_ai_call(uuid, text, int) from public, anon, authenticated;
grant execute on function public.claim_ai_call(uuid, text, int) to service_role;
