-- Deleting a whole company (test accounts, the demo account, a customer who closes their account and
-- asks for deletion). Approved packages are immutable records, so normal deletes are refused; this
-- server-only command is the one deliberate way to remove everything a company owns.
-- The audit log keeps its rows (append-only) with the company id they had.

create or replace function app.package_immutable() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if tg_op = 'DELETE' and current_setting('app.purging_company', true) = old.company_id::text then
    return old;
  end if;
  if old.status in ('approved','voided') then
    raise exception 'PACKAGE_IMMUTABLE' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create function public.purge_company(p_company uuid) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  perform set_config('app.purging_company', p_company::text, true);   -- this transaction only
  delete from public.replies where company_id = p_company;
  delete from public.comments where company_id = p_company;
  delete from public.comment_letters where company_id = p_company;
  delete from public.review_rounds where company_id = p_company;
  delete from public.permits where company_id = p_company;
  delete from public.deadlines where company_id = p_company;
  delete from public.engineer_items where company_id = p_company;
  delete from public.package_versions where company_id = p_company;
  delete from public.extracted_fields where company_id = p_company;
  delete from public.companies where id = p_company;                 -- cascades jobs, facts, documents rows, members
end $$;
revoke execute on function public.purge_company(uuid) from public, anon, authenticated;
grant execute on function public.purge_company(uuid) to service_role;
