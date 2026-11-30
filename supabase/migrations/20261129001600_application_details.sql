-- What the departments' permit applications ask for that PermitDo didn't store yet. Additive only.
--   companies: the contracting company's address and phone, and the qualifier's printed name.
--   jobs: the owner's phone and email, and a full mailing address (city, state, ZIP).

alter table public.companies
  add column address_line text check (address_line is null or length(address_line) <= 200),
  add column city text check (city is null or length(city) <= 100),
  add column state text check (state is null or state ~ '^[A-Z]{2}$'),
  add column zip text check (zip is null or zip ~ '^\d{5}(-\d{4})?$'),
  add column phone text check (phone is null or length(phone) <= 30),
  add column email text check (email is null or length(email) <= 200),
  add column qualifier_name text check (qualifier_name is null or length(qualifier_name) <= 200);

-- Only the license holder changes the company's details (members can read them through companies_read).
create function public.update_company_profile(
  p_company uuid, p_address_line text, p_city text, p_state text, p_zip text, p_phone text, p_email text, p_qualifier_name text
) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if not app.is_qualifier(p_company) then
    raise exception 'NOT_QUALIFIER' using errcode = 'P0001';
  end if;
  update public.companies set
    address_line = nullif(trim(p_address_line), ''),
    city = nullif(trim(p_city), ''),
    state = nullif(upper(trim(p_state)), ''),
    zip = nullif(trim(p_zip), ''),
    phone = nullif(trim(p_phone), ''),
    email = nullif(trim(p_email), ''),
    qualifier_name = nullif(trim(p_qualifier_name), '')
  where id = p_company;
end $$;
revoke all on function public.update_company_profile(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_company_profile(uuid, text, text, text, text, text, text, text) to authenticated;

alter table public.jobs
  add column owner_phone text check (owner_phone is null or length(owner_phone) <= 30),
  add column owner_email text check (owner_email is null or length(owner_email) <= 200),
  add column owner_mailing_city text check (owner_mailing_city is null or length(owner_mailing_city) <= 100),
  add column owner_mailing_state text check (owner_mailing_state is null or owner_mailing_state ~ '^[A-Z]{2}$'),
  add column owner_mailing_zip text check (owner_mailing_zip is null or owner_mailing_zip ~ '^\d{5}(-\d{4})?$');
grant insert (owner_phone, owner_email, owner_mailing_city, owner_mailing_state, owner_mailing_zip),
      update (owner_phone, owner_email, owner_mailing_city, owner_mailing_state, owner_mailing_zip) on public.jobs to authenticated;
