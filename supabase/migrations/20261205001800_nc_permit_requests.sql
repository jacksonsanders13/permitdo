-- North Carolina: permit requests made by chatting ("I need a fence permit at 123 Oak St").
-- Each request is one conversation and one permit: the address's lot from Wake County GIS, the answers,
-- where the structure goes, and the result. Paid for once, like a Quick fill (permit_charges).
-- Also the contractor's onboarding profile (what they build, where).

create table public.permit_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null default 'New permit' check (length(title) <= 200),
  permit_type text check (permit_type in ('fence', 'shed')),
  address text check (address is null or length(address) <= 200),
  jurisdiction text,                 -- Wake planning jurisdiction code, e.g. 'RA' (Raleigh)
  parcel jsonb,                      -- PIN, owner, lot size, zoning, overlays (from GIS)
  lot jsonb,                         -- lot lines, nearby streets and buildings (GIS), to redraw the same plan
  state jsonb not null default '{}'::jsonb,   -- where the conversation is, answers, the placed structure
  messages jsonb not null default '[]'::jsonb,
  status text not null default 'chatting' check (status in ('chatting', 'ready', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index permit_requests_company_idx on public.permit_requests (company_id, updated_at desc);
alter table public.permit_requests enable row level security;
grant select on public.permit_requests to authenticated;
grant all on public.permit_requests to service_role;
create policy permit_requests_member_read on public.permit_requests for select to authenticated using (app.is_member(company_id));

-- A request is a third kind of permit that can be paid for.
alter table public.permit_charges drop constraint permit_charges_subject_type_check;
alter table public.permit_charges add constraint permit_charges_subject_type_check check (subject_type in ('fill', 'job', 'request'));

create or replace function app.permit_subject_ok(p_company uuid, p_subject_type text, p_subject_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$
  select case p_subject_type
    when 'fill' then exists (select 1 from public.form_fills f where f.id = p_subject_id and f.company_id = p_company)
    when 'job' then exists (select 1 from public.jobs j where j.id = p_subject_id and j.company_id = p_company)
    when 'request' then exists (select 1 from public.permit_requests r where r.id = p_subject_id and r.company_id = p_company)
    else false end
$$;

-- Onboarding profile: what the company builds and where.
alter table public.companies
  add column trades text[] not null default '{}',
  add column service_counties text[] not null default '{}',
  add column onboarded_at timestamptz;

create function public.save_company_onboarding(p_company uuid, p_trades text[], p_counties text[]) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if not app.is_qualifier(p_company) then
    raise exception 'NOT_QUALIFIER' using errcode = 'P0001';
  end if;
  update public.companies
     set trades = coalesce(p_trades, '{}'), service_counties = coalesce(p_counties, '{}'), onboarded_at = coalesce(onboarded_at, now())
   where id = p_company;
end $$;
revoke all on function public.save_company_onboarding(uuid, text[], text[]) from public, anon;
grant execute on function public.save_company_onboarding(uuid, text[], text[]) to authenticated;
