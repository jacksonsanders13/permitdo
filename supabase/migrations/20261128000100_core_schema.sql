-- PermitDo core schema (spec 0002-domain-model.md)
-- Tenant = company. Every tenant row carries company_id; cross-table references
-- include company_id so a row can never point at another company's data.

create schema if not exists app;          -- private helpers, not exposed by the API
revoke all on schema app from public;

-- ---------------------------------------------------------------- reference data (global, read-only to tenants)
create table public.jurisdictions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                       -- e.g. 'miami-dade-unincorporated'
  name text not null,
  county text not null check (county in ('miami-dade','broward')),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.jurisdiction_profiles (
  id uuid primary key default gen_random_uuid(),
  jurisdiction_id uuid not null references public.jurisdictions(id),
  version int not null check (version > 0),
  hvhz boolean not null,
  current_code_edition_year int not null,          -- FBC edition year, e.g. 2023
  profile jsonb not null default '{}'::jsonb,      -- forms, upload checklist, portal notes
  deadline_rules jsonb not null default '[]'::jsonb,
  legally_verified boolean not null default false, -- statutory clocks stay off until true
  effective_from date not null,
  created_at timestamptz not null default now(),
  unique (jurisdiction_id, version)
);

create table public.rule_sets (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,                    -- semver, e.g. 'fl-hvhz-openings-1.0.0'
  description text not null,
  rules jsonb not null,                            -- rule ids + parameters; logic lives in code
  published_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- tenant root
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  status text not null default 'active' check (status in ('active','suspended','closed')),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('qualifier','staff')),
  status text not null default 'active' check (status in ('active','removed')),
  created_at timestamptz not null default now(),
  unique (company_id, user_id),
  unique (company_id, id)
);
create unique index members_one_active_qualifier on public.members (company_id)
  where role = 'qualifier' and status = 'active';
create index members_user_idx on public.members (user_id);

-- ---------------------------------------------------------------- jobs and documents
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  jurisdiction_id uuid not null references public.jurisdictions(id),
  jurisdiction_profile_id uuid not null references public.jurisdiction_profiles(id),
  address_line text not null,
  city text not null,
  zip text not null check (zip ~ '^\d{5}(-\d{4})?$'),
  folio text,
  contract_value_cents bigint check (contract_value_cents >= 0),
  contract_signed_confirmed boolean not null default false,
  status text not null default 'draft' check (status in
    ('draft','reading','needs_confirmation','checked','approved','filed','corrections','issued','closed','cancelled')),
  version int not null default 1,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
create index jobs_company_idx on public.jobs (company_id, status);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  kind text not null check (kind in
    ('quote','contract','noa','fl_approval','wind_calc','opening_list','engineer_letter','comment_letter','other')),
  storage_path text not null,                      -- '<company_id>/<job_id>/<sha256>.<ext>' in bucket job-files
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  page_count int check (page_count > 0),
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id) on delete cascade,
  unique (job_id, sha256),                         -- same file twice = no-op
  unique (company_id, id)
);
create index documents_job_idx on public.documents (company_id, job_id);

create table public.licenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  member_id uuid not null,
  number text not null,
  license_type text not null,                      -- e.g. 'CGC', 'CBC', 'CRC'
  expires_on date not null,
  verified_at timestamptz,                         -- last DBPR check
  created_at timestamptz not null default now(),
  foreign key (company_id, member_id) references public.members(company_id, id) on delete cascade
);

create table public.insurance_certs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null check (kind in ('general_liability','workers_comp','workers_comp_exemption')),
  expires_on date not null,
  document_id uuid,
  created_at timestamptz not null default now(),
  foreign key (company_id, document_id) references public.documents(company_id, id)
);

-- ---------------------------------------------------------------- facts (rules only read these)
create table public.product_approvals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  source text not null check (source in ('miami_dade_noa','fl_pa')),
  number text not null,                            -- '24-0312.05' or 'FL12345'
  revision text not null default '',               -- 'R3' for FL; '' when embedded in NOA number
  manufacturer text,
  product_name text,
  expires_on date,
  hvhz_approved boolean not null,
  code_edition_year int,
  verified_via text not null default 'pdf' check (verified_via in ('pdf','fbc_site','manual')),
  fbc_status text,                                 -- status seen on floridabuilding.org, if checked
  source_document_id uuid,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id) on delete cascade,
  foreign key (company_id, source_document_id) references public.documents(company_id, id),
  unique (job_id, source, number, revision),
  unique (company_id, job_id, id)
);

create table public.approval_configs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  product_approval_id uuid not null,
  label text not null,                             -- e.g. 'Table 1, row 4: lami glass, Type A anchors'
  max_width_in numeric(8,3) not null check (max_width_in > 0),
  max_height_in numeric(8,3) not null check (max_height_in > 0),
  rated_pos_psf numeric(5,1) not null check (rated_pos_psf >= 0),
  rated_neg_psf numeric(5,1) not null check (rated_neg_psf >= 0),   -- magnitude, never signed
  glazing text,
  anchoring_ref text,
  mullion_covered boolean not null default false,
  source_page int,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id, product_approval_id)
    references public.product_approvals(company_id, job_id, id) on delete cascade,
  unique (company_id, job_id, id)
);

create table public.openings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  mark text not null check (mark ~ '^[A-Z]{1,2}[0-9]{1,3}$'),
  opening_type text not null,
  wind_zone smallint check (wind_zone in (4,5)),
  width_in numeric(8,3) not null check (width_in > 0),
  height_in numeric(8,3) not null check (height_in > 0),
  width_text text,                                 -- original input, e.g. '37 1/2'
  height_text text,
  unit_count smallint not null default 1 check (unit_count >= 1),
  mulled boolean not null default false,
  required_pos_psf numeric(5,1) not null check (required_pos_psf >= 0),
  required_neg_psf numeric(5,1) not null check (required_neg_psf >= 0),
  required_dp_source text,                         -- e.g. 'wind_calc.pdf p.2, per elevation'
  approval_config_id uuid,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id) on delete cascade,
  foreign key (company_id, job_id, approval_config_id)
    references public.approval_configs(company_id, job_id, id) on delete set null (approval_config_id),
  check (not mulled or unit_count >= 2),
  unique (job_id, mark),
  unique (company_id, job_id, id)
);

-- ---------------------------------------------------------------- AI proposals (never facts until a person decides)
create table public.extracted_fields (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  document_id uuid not null,
  target_table text not null check (target_table in ('product_approvals','approval_configs','openings','jobs')),
  target_key text not null,                        -- stable key within the extraction, e.g. 'noa:24-0312.05' or 'opening:W1'
  field text not null,
  proposed_value text,
  page int,
  quote text,
  model text not null,
  prompt_version text not null,
  status text not null default 'proposed' check (status in ('proposed','confirmed','corrected','rejected')),
  final_value text,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id) on delete cascade,
  foreign key (company_id, document_id) references public.documents(company_id, id) on delete cascade,
  unique (document_id, prompt_version, target_key, field)        -- re-running extraction is idempotent
);
create index extracted_fields_job_idx on public.extracted_fields (company_id, job_id, status);

-- ---------------------------------------------------------------- verdicts (written only by server code)
create table public.check_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  rule_set_id uuid not null references public.rule_sets(id),
  jurisdiction_profile_id uuid not null references public.jurisdiction_profiles(id),
  facts_hash text not null,
  job_version int not null,
  ran_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id) on delete cascade,
  unique (company_id, id)
);
create index check_runs_job_idx on public.check_runs (job_id, ran_at desc);

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  check_run_id uuid not null,
  opening_id uuid,                                 -- null = package-level finding
  rule_id text not null,                           -- e.g. 'DP_NEGATIVE'
  outcome text not null check (outcome in ('pass','fail','engineer','warn')),
  message_code text not null,                      -- e.g. 'DP_NEGATIVE_INSUFFICIENT'
  params jsonb not null default '{}'::jsonb,
  foreign key (company_id, check_run_id) references public.check_runs(company_id, id) on delete cascade
);
create index findings_run_idx on public.findings (check_run_id, outcome);

create table public.engineer_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  opening_id uuid not null,
  rule_id text not null,
  status text not null default 'open' check (status in ('open','document_attached','resolved')),
  document_id uuid,
  acknowledged_by uuid references auth.users(id),
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id, opening_id) references public.openings(company_id, job_id, id) on delete cascade,
  foreign key (company_id, document_id) references public.documents(company_id, id),
  unique (job_id, opening_id, rule_id)
);

create table public.package_versions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  version_no int not null check (version_no > 0),
  status text not null default 'draft' check (status in ('draft','approved','voided')),
  check_run_id uuid not null,
  facts_hash text not null,
  snapshot jsonb not null,
  content_sha256 text not null,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id),
  foreign key (company_id, check_run_id) references public.check_runs(company_id, id),
  check ((status = 'approved') = (approved_by is not null and approved_at is not null)),
  unique (job_id, version_no),
  unique (company_id, id)
);

-- ---------------------------------------------------------------- life at the city
create table public.permits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null unique,                     -- MVP: one permit per job (spec Q1)
  city_application_no text,
  permit_no text,
  issued_on date,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id),
  unique (company_id, id)
);

create table public.review_rounds (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  permit_id uuid not null,
  round_no int not null check (round_no > 0),
  package_version_id uuid not null unique,         -- a package version is filed at most once
  submitted_on date not null,
  portal_confirmation text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (company_id, permit_id) references public.permits(company_id, id),
  foreign key (company_id, package_version_id) references public.package_versions(company_id, id),
  unique (permit_id, round_no),
  unique (company_id, id)
);

create table public.comment_letters (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  review_round_id uuid not null,
  document_id uuid,
  received_on date not null,
  created_at timestamptz not null default now(),
  foreign key (company_id, review_round_id) references public.review_rounds(company_id, id),
  foreign key (company_id, document_id) references public.documents(company_id, id),
  unique (company_id, id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  comment_letter_id uuid not null,
  seq int not null check (seq > 0),
  discipline text,
  body text not null,
  foreign key (company_id, comment_letter_id) references public.comment_letters(company_id, id) on delete cascade,
  unique (comment_letter_id, seq),
  unique (company_id, id)
);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  comment_id uuid not null unique,
  ai_text text,
  body text not null,
  status text not null default 'drafted' check (status in ('drafted','edited','approved')),
  needs_engineer boolean not null default false,
  engineer_document_id uuid,
  model text,
  prompt_version text,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, comment_id) references public.comments(company_id, id) on delete cascade,
  foreign key (company_id, engineer_document_id) references public.documents(company_id, id)
);

create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  job_id uuid not null,
  kind text not null,                              -- 'comment_response', 'statutory_completeness', ...
  rule_ref text not null,                          -- which profile rule produced it
  starts_on date not null,
  due_on date not null,
  status text not null default 'scheduled' check (status in ('scheduled','reminded','met','missed','cancelled')),
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_id) references public.jobs(company_id, id) on delete cascade,
  unique (job_id, kind, starts_on)                 -- recalculation is idempotent
);
create index deadlines_due_idx on public.deadlines (status, due_on);

-- ---------------------------------------------------------------- audit + outbox
create table public.audit_events (
  id bigint generated always as identity primary key,
  company_id uuid,
  actor_user_id uuid,
  actor_kind text not null check (actor_kind in ('user','system')),
  action text not null,                            -- 'insert:openings', 'approve_package', ...
  subject_table text,
  subject_id uuid,
  at timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb
);
create index audit_company_idx on public.audit_events (company_id, at desc);

create table public.outbox_events (
  id bigint generated always as identity primary key,
  company_id uuid,
  event_type text not null,
  event_version int not null default 1,
  payload jsonb not null,
  occurred_at timestamptz not null default now(),
  processed_at timestamptz
);
create index outbox_unprocessed_idx on public.outbox_events (id) where processed_at is null;
