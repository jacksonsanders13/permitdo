-- PermitDo invariants and commands (spec 0002 §4–§7)
-- Guards live in the database so no client, server bug or AI identity can skip them.
-- Error messages are stable codes; the UI maps them to human text.

-- ---------------------------------------------------------------- helpers
create function app.today() returns date
language sql stable set search_path = '' as
$$ select (now() at time zone 'America/New_York')::date $$;

create function app.is_member(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members m
                  where m.company_id = p_company and m.user_id = (select auth.uid()) and m.status = 'active') $$;

create function app.is_qualifier(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members m
                  where m.company_id = p_company and m.user_id = (select auth.uid())
                    and m.status = 'active' and m.role = 'qualifier') $$;

-- G1: the calling qualifier's license and the company's liability insurance are active today
create function app.credentials_active(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.licenses l
                  join public.members m on m.id = l.member_id and m.company_id = l.company_id
                  where l.company_id = p_company and m.user_id = (select auth.uid())
                    and m.role = 'qualifier' and m.status = 'active'
                    and l.expires_on >= app.today()
                    and l.verified_at >= now() - interval '30 days')
     and exists (select 1 from public.insurance_certs i
                 where i.company_id = p_company and i.kind = 'general_liability'
                   and i.expires_on >= app.today()) $$;

-- Facts hash: SHA-256 over every confirmed fact the rules can see (spec 0002 §8)
create function app.job_facts_hash(p_job uuid) returns text
language sql stable security definer set search_path = '' as
$$ select encode(sha256(convert_to(jsonb_build_object(
     'job', (select jsonb_build_object(
               'jurisdiction_profile_id', j.jurisdiction_profile_id, 'address_line', j.address_line,
               'city', j.city, 'zip', j.zip, 'folio', j.folio,
               'contract_value_cents', j.contract_value_cents,
               'contract_signed_confirmed', j.contract_signed_confirmed)
             from public.jobs j where j.id = p_job),
     'approvals', coalesce((select jsonb_agg(to_jsonb(a) - 'created_at' order by a.id)
                            from public.product_approvals a where a.job_id = p_job), '[]'::jsonb),
     'configs',   coalesce((select jsonb_agg(to_jsonb(c) - 'created_at' order by c.id)
                            from public.approval_configs c where c.job_id = p_job), '[]'::jsonb),
     'openings',  coalesce((select jsonb_agg(to_jsonb(o) - 'created_at' order by o.id)
                            from public.openings o where o.job_id = p_job), '[]'::jsonb)
   )::text, 'UTF8')), 'hex') $$;

create function app.emit(p_company uuid, p_type text, p_payload jsonb) returns void
language sql security definer set search_path = '' as
$$ insert into public.outbox_events (company_id, event_type, payload) values (p_company, p_type, p_payload) $$;

-- ---------------------------------------------------------------- I1: any fact change bumps the job, makes checks stale, voids drafts
create function app.bump_job(p_job uuid, p_source text) returns void
language plpgsql security definer set search_path = '' as
$$
declare v_status text; v_company uuid;
begin
  select status, company_id into v_status, v_company from public.jobs where id = p_job for update;
  if not found then return; end if;                                   -- job itself being deleted
  if v_status in ('filed','issued','closed','cancelled') then
    raise exception 'JOB_LOCKED' using errcode = 'P0001', detail = 'Job is ' || v_status || '; facts cannot change.';
  end if;
  update public.jobs
     set version = version + 1, updated_at = now(),
         status = case when status in ('draft','checked','approved','corrections') then 'needs_confirmation' else status end
   where id = p_job;
  update public.package_versions set status = 'voided' where job_id = p_job and status = 'draft';
  perform app.emit(v_company, 'FactsChanged', jsonb_build_object('job_id', p_job, 'source', p_source));
end $$;

create function app.on_fact_change() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  if tg_op = 'DELETE' then perform app.bump_job(old.job_id, tg_table_name);
  else perform app.bump_job(new.job_id, tg_table_name); end if;
  return null;
end $$;

create trigger product_approvals_fact_change after insert or update or delete on public.product_approvals
  for each row execute function app.on_fact_change();
create trigger approval_configs_fact_change after insert or update or delete on public.approval_configs
  for each row execute function app.on_fact_change();
create trigger openings_fact_change after insert or update or delete on public.openings
  for each row execute function app.on_fact_change();

create function app.void_drafts(p_job uuid) returns void
language sql security definer set search_path = '' as
$$ update public.package_versions set status = 'voided' where job_id = p_job and status = 'draft' $$;

-- Direct edits to the job row by a member are fact changes too (column grants limit what they can touch).
-- Not security definer on purpose: current_user is 'authenticated' only for direct member edits;
-- updates made inside security-definer commands run as the owner and skip this.
create function app.on_job_update() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if current_user <> 'authenticated' then return new; end if;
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
create trigger jobs_member_update before update on public.jobs
  for each row execute function app.on_job_update();

-- ---------------------------------------------------------------- I3: approved / voided packages never change
create function app.package_immutable() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if old.status in ('approved','voided') then
    raise exception 'PACKAGE_IMMUTABLE' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger package_versions_immutable before update or delete on public.package_versions
  for each row execute function app.package_immutable();

-- ---------------------------------------------------------------- audit log (append-only)
create function app.audit_row() returns trigger
language plpgsql security definer set search_path = '' as
$$
declare v_row jsonb; v_changed jsonb;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(n.key), '[]'::jsonb) into v_changed
      from jsonb_each(to_jsonb(new)) n where n.value is distinct from (to_jsonb(old) -> n.key);
  end if;
  insert into public.audit_events (company_id, actor_user_id, actor_kind, action, subject_table, subject_id, details)
  values ((v_row ->> 'company_id')::uuid, auth.uid(),
          case when auth.uid() is null then 'system' else 'user' end,
          lower(tg_op) || ':' || tg_table_name, tg_table_name, (v_row ->> 'id')::uuid,
          case when v_changed is null then '{}'::jsonb else jsonb_build_object('changed', v_changed) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['members','licenses','insurance_certs','jobs','documents','product_approvals',
                           'approval_configs','openings','extracted_fields','engineer_items','package_versions',
                           'permits','review_rounds','comment_letters','replies'] loop
    execute format('create trigger %I after insert or update or delete on public.%I
                    for each row execute function app.audit_row()', t || '_audit', t);
  end loop;
end $$;

create function app.append_only() returns trigger
language plpgsql set search_path = '' as
$$ begin raise exception 'AUDIT_APPEND_ONLY' using errcode = 'P0001'; end $$;
create trigger audit_events_append_only before update or delete on public.audit_events
  for each row execute function app.append_only();

-- ---------------------------------------------------------------- member-side state rules
create function app.on_extracted_field_decision() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.status = 'proposed' then raise exception 'FIELD_DECISION_REQUIRED' using errcode = 'P0001'; end if;
  if new.status = 'confirmed' then new.final_value := new.proposed_value; end if;
  if new.status = 'corrected' and new.final_value is null then
    raise exception 'FIELD_CORRECTION_EMPTY' using errcode = 'P0001';
  end if;
  new.decided_by := auth.uid();
  new.decided_at := now();
  return new;
end $$;
create trigger extracted_fields_decision before update on public.extracted_fields
  for each row execute function app.on_extracted_field_decision();

create function app.on_engineer_item_update() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.document_id is distinct from old.document_id then
    new.status := case when new.document_id is null then 'open' else 'document_attached' end;
    new.acknowledged_by := null; new.acknowledged_at := null;
  end if;
  return new;
end $$;
create trigger engineer_items_member_update before update on public.engineer_items
  for each row execute function app.on_engineer_item_update();

create function app.on_reply_update() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.body is distinct from old.body or new.engineer_document_id is distinct from old.engineer_document_id then
    new.status := 'edited'; new.approved_by := null; new.approved_at := null;
  end if;
  return new;
end $$;
create trigger replies_member_update before update on public.replies
  for each row execute function app.on_reply_update();

-- A recorded comment letter moves the job into corrections
create function app.on_comment_letter() returns trigger
language plpgsql security definer set search_path = '' as
$$
declare v_job uuid; v_status text;
begin
  select p.job_id into v_job from public.review_rounds r join public.permits p on p.id = r.permit_id
   where r.id = new.review_round_id;
  select status into v_status from public.jobs where id = v_job for update;
  if v_status not in ('filed','corrections') then
    raise exception 'JOB_NOT_FILED' using errcode = 'P0001';
  end if;
  update public.jobs set status = 'corrections', updated_at = now() where id = v_job;
  perform app.emit(new.company_id, 'CommentLetterRecorded',
                   jsonb_build_object('job_id', v_job, 'comment_letter_id', new.id, 'received_on', new.received_on));
  return null;
end $$;
create trigger comment_letters_recorded after insert on public.comment_letters
  for each row execute function app.on_comment_letter();

-- ---------------------------------------------------------------- commands (RPC)
create function public.create_company(p_name text) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001'; end if;
  insert into public.companies (name) values (p_name) returning id into v_id;
  insert into public.members (company_id, user_id, role) values (v_id, auth.uid(), 'qualifier');
  return v_id;
end $$;

-- ApprovePackage: guards G1–G5 in one transaction
create function public.approve_package(p_package_version_id uuid, p_expected_job_version int) returns void
language plpgsql security definer set search_path = '' as
$$
declare pv public.package_versions; j public.jobs; cr public.check_runs;
begin
  select * into pv from public.package_versions where id = p_package_version_id for update;
  if not found or not app.is_member(pv.company_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not app.is_qualifier(pv.company_id) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;   -- G1
  if not app.credentials_active(pv.company_id) then
    raise exception 'CREDENTIALS_INACTIVE' using errcode = 'P0001';                                              -- G1
  end if;
  if pv.status <> 'draft' then raise exception 'PACKAGE_NOT_DRAFT' using errcode = 'P0001'; end if;
  select * into j from public.jobs where id = pv.job_id for update;
  if j.version <> p_expected_job_version then raise exception 'STALE_VIEW' using errcode = 'P0001'; end if;     -- G5
  if j.status <> 'checked' then raise exception 'JOB_NOT_CHECKED' using errcode = 'P0001'; end if;
  select * into cr from public.check_runs where job_id = j.id order by ran_at desc, id desc limit 1;
  if not found or cr.id <> pv.check_run_id or cr.facts_hash <> pv.facts_hash
     or cr.facts_hash <> app.job_facts_hash(j.id) then
    raise exception 'STALE_CHECKS' using errcode = 'P0001';                                                       -- G2
  end if;
  if exists (select 1 from public.findings f where f.check_run_id = cr.id and f.outcome = 'fail') then
    raise exception 'CHECKS_FAILED' using errcode = 'P0001';                                                      -- G3
  end if;
  if exists (select 1 from public.engineer_items e where e.job_id = j.id and e.status <> 'resolved') then
    raise exception 'ENGINEER_ITEMS_OPEN' using errcode = 'P0001';                                                -- G4
  end if;
  update public.package_versions set status = 'approved', approved_by = auth.uid(), approved_at = now()
   where id = pv.id;
  update public.jobs set status = 'approved', updated_at = now() where id = j.id;
  perform app.emit(pv.company_id, 'PackageApproved',
                   jsonb_build_object('job_id', j.id, 'package_version_id', pv.id, 'facts_hash', pv.facts_hash));
end $$;

-- RecordSubmission: the contractor filed this approved package on the city portal by hand
create function public.record_submission(p_package_version_id uuid, p_submitted_on date, p_portal_confirmation text)
returns uuid
language plpgsql security definer set search_path = '' as
$$
declare pv public.package_versions; j public.jobs; v_permit uuid; v_round uuid; v_no int;
begin
  select * into pv from public.package_versions where id = p_package_version_id;
  if not found or not app.is_member(pv.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if pv.status <> 'approved' then raise exception 'PACKAGE_NOT_APPROVED' using errcode = 'P0001'; end if;
  select * into j from public.jobs where id = pv.job_id for update;
  if j.status <> 'approved' or pv.facts_hash <> app.job_facts_hash(j.id) then
    raise exception 'PACKAGE_OUTDATED' using errcode = 'P0001';
  end if;
  if p_submitted_on > app.today() or p_submitted_on < (pv.approved_at at time zone 'America/New_York')::date then
    raise exception 'SUBMISSION_DATE_INVALID' using errcode = 'P0001';
  end if;
  insert into public.permits (company_id, job_id) values (pv.company_id, j.id)
    on conflict (job_id) do nothing;
  select id into v_permit from public.permits where job_id = j.id;
  select coalesce(max(round_no), 0) + 1 into v_no from public.review_rounds where permit_id = v_permit;
  insert into public.review_rounds (company_id, permit_id, round_no, package_version_id, submitted_on,
                                    portal_confirmation, recorded_by)
  values (pv.company_id, v_permit, v_no, pv.id, p_submitted_on, p_portal_confirmation, auth.uid())
  returning id into v_round;
  update public.jobs set status = 'filed', updated_at = now() where id = j.id;
  perform app.emit(pv.company_id, 'RoundSubmitted',
                   jsonb_build_object('job_id', j.id, 'review_round_id', v_round, 'round_no', v_no,
                                      'submitted_on', p_submitted_on));
  return v_round;
end $$;

create function public.acknowledge_engineer_item(p_id uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare e public.engineer_items;
begin
  select * into e from public.engineer_items where id = p_id for update;
  if not found or not app.is_member(e.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not app.is_qualifier(e.company_id) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;
  if e.status <> 'document_attached' then raise exception 'ENGINEER_DOCUMENT_MISSING' using errcode = 'P0001'; end if;
  update public.engineer_items set status = 'resolved', acknowledged_by = auth.uid(), acknowledged_at = now()
   where id = p_id;
end $$;

create function public.approve_reply(p_id uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare r public.replies;
begin
  select * into r from public.replies where id = p_id for update;
  if not found or not app.is_member(r.company_id) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not app.is_qualifier(r.company_id) then raise exception 'NOT_QUALIFIER' using errcode = 'P0001'; end if;
  if r.needs_engineer and r.engineer_document_id is null then
    raise exception 'ENGINEER_DOCUMENT_MISSING' using errcode = 'P0001';
  end if;
  update public.replies set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_id;
end $$;

-- Function privileges: nothing for anon; RPCs for signed-in users only
revoke execute on all functions in schema app from public, anon;
grant usage on schema app to authenticated, service_role;
grant execute on function app.is_member(uuid), app.is_qualifier(uuid), app.today(),
  app.void_drafts(uuid), app.emit(uuid,text,jsonb) to authenticated;   -- app schema is not exposed over the API
grant execute on all functions in schema app to service_role;
revoke execute on function public.create_company(text), public.approve_package(uuid,int),
  public.record_submission(uuid,date,text), public.acknowledge_engineer_item(uuid), public.approve_reply(uuid)
  from public, anon;
grant execute on function public.create_company(text), public.approve_package(uuid,int),
  public.record_submission(uuid,date,text), public.acknowledge_engineer_item(uuid), public.approve_reply(uuid)
  to authenticated;
