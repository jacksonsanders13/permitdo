-- Settings: the license holder can rename the company (it's printed on every application). Additive only.
create function public.rename_company(p_company uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if not app.is_qualifier(p_company) then
    raise exception 'NOT_QUALIFIER' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_name, ''))) = 0 or length(trim(p_name)) > 200 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.companies set name = trim(p_name) where id = p_company;
end $$;
revoke all on function public.rename_company(uuid, text) from public, anon;
grant execute on function public.rename_company(uuid, text) to authenticated;
