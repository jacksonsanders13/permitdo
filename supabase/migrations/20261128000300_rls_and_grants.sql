-- PermitDo row-level security (skill: data/row-level-security)
-- Default deny: RLS on every table, nothing granted to anon, and members get only the
-- columns and verbs their role needs. Verdict tables (check runs, findings, packages,
-- deadlines, outbox) have no client write path at all; server code writes them.

-- ---------------------------------------------------------------- tighten references
alter table public.jurisdiction_profiles add constraint jurisdiction_profiles_jur_id_uq unique (jurisdiction_id, id);
alter table public.jobs add constraint jobs_profile_matches_jurisdiction
  foreign key (jurisdiction_id, jurisdiction_profile_id) references public.jurisdiction_profiles (jurisdiction_id, id);
alter table public.jobs alter column created_by set default auth.uid();
alter table public.documents alter column uploaded_by set default auth.uid();

-- Members can't vouch for their own license: any member edit clears the DBPR verification
create function app.on_license_member_write() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if current_user = 'authenticated' then new.verified_at := null; end if;
  return new;
end $$;
create trigger licenses_member_write before insert or update on public.licenses
  for each row execute function app.on_license_member_write();

-- ---------------------------------------------------------------- privileges
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select on public.jurisdictions, public.jurisdiction_profiles, public.rule_sets,
  public.companies, public.members, public.licenses, public.insurance_certs,
  public.jobs, public.documents, public.product_approvals, public.approval_configs, public.openings,
  public.extracted_fields, public.check_runs, public.findings, public.engineer_items, public.package_versions,
  public.permits, public.review_rounds, public.comment_letters, public.comments, public.replies,
  public.deadlines, public.audit_events
  to authenticated;                                 -- outbox_events: server only

grant insert (company_id, jurisdiction_id, jurisdiction_profile_id, address_line, city, zip, folio,
              contract_value_cents, contract_signed_confirmed)
  on public.jobs to authenticated;
grant update (address_line, city, zip, folio, contract_value_cents, contract_signed_confirmed)
  on public.jobs to authenticated;

grant insert (company_id, job_id, kind, storage_path, sha256, page_count) on public.documents to authenticated;

grant insert (company_id, job_id, source, number, revision, manufacturer, product_name, expires_on,
              hvhz_approved, code_edition_year, source_document_id),
      update (source, number, revision, manufacturer, product_name, expires_on,
              hvhz_approved, code_edition_year, source_document_id),
      delete
  on public.product_approvals to authenticated;     -- verified_via / fbc_status are set by the server

grant insert (company_id, job_id, product_approval_id, label, max_width_in, max_height_in, rated_pos_psf,
              rated_neg_psf, glazing, anchoring_ref, mullion_covered, source_page),
      update (label, max_width_in, max_height_in, rated_pos_psf, rated_neg_psf, glazing, anchoring_ref,
              mullion_covered, source_page),
      delete
  on public.approval_configs to authenticated;

grant insert (company_id, job_id, mark, opening_type, wind_zone, width_in, height_in, width_text, height_text,
              unit_count, mulled, required_pos_psf, required_neg_psf, required_dp_source, approval_config_id),
      update (mark, opening_type, wind_zone, width_in, height_in, width_text, height_text,
              unit_count, mulled, required_pos_psf, required_neg_psf, required_dp_source, approval_config_id),
      delete
  on public.openings to authenticated;

grant update (status, final_value) on public.extracted_fields to authenticated;   -- AI rows are inserted by the server
grant update (document_id) on public.engineer_items to authenticated;
grant update (body, engineer_document_id) on public.replies to authenticated;

grant insert (company_id, member_id, number, license_type, expires_on),
      update (number, license_type, expires_on) on public.licenses to authenticated;
grant insert (company_id, kind, expires_on, document_id),
      update (kind, expires_on, document_id) on public.insurance_certs to authenticated;

grant update (city_application_no, permit_no) on public.permits to authenticated;
grant insert (company_id, review_round_id, document_id, received_on) on public.comment_letters to authenticated;
grant insert (company_id, comment_letter_id, seq, discipline, body) on public.comments to authenticated;

-- ---------------------------------------------------------------- RLS on, everywhere
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Reference data: readable by any signed-in user, writable by nobody through the API
create policy jurisdictions_read on public.jurisdictions for select to authenticated using (true);
create policy jurisdiction_profiles_read on public.jurisdiction_profiles for select to authenticated using (true);
create policy rule_sets_read on public.rule_sets for select to authenticated using (true);

-- Tenant root
create policy companies_read on public.companies for select to authenticated using (app.is_member(id));

-- Read: members see their own company's rows, nothing else
do $$
declare t text;
begin
  foreach t in array array['members','licenses','insurance_certs','jobs','documents','product_approvals',
                           'approval_configs','openings','extracted_fields','check_runs','findings',
                           'engineer_items','package_versions','permits','review_rounds','comment_letters',
                           'comments','replies','deadlines','audit_events'] loop
    execute format('create policy %I on public.%I for select to authenticated using (app.is_member(company_id))',
                   t || '_member_read', t);
  end loop;
end $$;

-- Write: members of the company (column grants above decide which columns)
do $$
declare t text;
begin
  foreach t in array array['documents','product_approvals','approval_configs','openings',
                           'comment_letters','comments'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (app.is_member(company_id))',
                   t || '_member_insert', t);
  end loop;
  foreach t in array array['jobs','product_approvals','approval_configs','openings','extracted_fields',
                           'engineer_items','replies','permits'] loop
    execute format('create policy %I on public.%I for update to authenticated
                    using (app.is_member(company_id)) with check (app.is_member(company_id))',
                   t || '_member_update', t);
  end loop;
  foreach t in array array['product_approvals','approval_configs','openings'] loop
    execute format('create policy %I on public.%I for delete to authenticated using (app.is_member(company_id))',
                   t || '_member_delete', t);
  end loop;
end $$;

create policy jobs_member_insert on public.jobs for insert to authenticated
  with check (app.is_member(company_id));

-- Credentials: qualifier only
create policy licenses_qualifier_insert on public.licenses for insert to authenticated
  with check (app.is_qualifier(company_id));
create policy licenses_qualifier_update on public.licenses for update to authenticated
  using (app.is_qualifier(company_id)) with check (app.is_qualifier(company_id));
create policy insurance_qualifier_insert on public.insurance_certs for insert to authenticated
  with check (app.is_qualifier(company_id));
create policy insurance_qualifier_update on public.insurance_certs for update to authenticated
  using (app.is_qualifier(company_id)) with check (app.is_qualifier(company_id));
