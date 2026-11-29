# 0001 — PermitDo MVP Scope

- **Status:** Draft for owner review
- **Date:** 2026-11-28
- **Method:** `skills-for-saas/skills/product/mvp-scope`
- **Inputs:** PermitDo handoff brief; clickable prototype (https://claude.ai/artifact/47YAe86Ea7ida3UUBCFUok)

Everything below is labelled as one of three things. **Fact**: stated in the brief or verified. **Decision**: proposed here, owner to confirm. **Assumption**: still to be tested.

---

## 1. Context

### Problem
Small licensed contractors who replace impact windows and doors in South Florida lose days on every job to permit paperwork. The most common reason a permit comes back is a product approval problem: the NOA or FL approval is expired, superseded, the wrong revision, rated below the opening's required pressure, or doesn't cover the size or mullion. Each rejection adds a review cycle that takes weeks. *(Fact, from the brief.)*

### What happens today
The contractor or office staff assembles the package by hand: they find the NOAs, check pressures against the wind calc, fill out the city's forms, upload everything to the city portal and track the comments in email. *(Assumption: confirm in pilot interviews.)*

### What the MVP has to prove
1. **The package passes first review more often.** Packages checked by PermitDo get through the city's first review at a measurably higher rate than the same contractors' recent permits. *(Primary metric.)*
2. **Prep is faster.** Package prep time drops from hours to under 30 minutes of contractor time per job. *(Assumption: baseline to be measured.)*
3. **Contractors will pay.** At least 3 pilot contractors pay for a second month.

### Constraints (from the brief, non-negotiable)
- The licensed contractor is always the applicant and approves every submission.
- No automated filing on city portals without the city's permission. Submission is manual.
- No engineering judgment beyond the product approval's own tables. Everything else goes to a licensed engineer.
- PermitDo is never a contractor and never advertises contracting work.
- **Code decides, AI reads.** Anything that produces a number or a pass/fail is deterministic code. The AI only extracts facts from messy documents and drafts text that a person approves.

### Not in the MVP
- Automated portal submission or scraping of city portals
- Computing required design pressures from ASCE 7. The contractor supplies them, from their wind calc. *(Decision, confirmed by owner.)*
- Reroof permits and other trades
- Counties other than Miami-Dade and Broward
- Inspection scheduling, homeowner portal, accounting integrations, native mobile app
- Usage-based billing and self-serve plan changes

---

## 2. Decision: what's in the MVP

**One job type, end to end:** a residential impact window and door replacement permit, from upload to approved reply to city corrections.

### Jurisdictions
Miami-Dade and Broward contain dozens of separate building departments, each with its own forms and portal. **Decision:** the MVP supports **two or three named jurisdictions**, chosen to match where the pilot contractors actually work (open decision D1). Jurisdiction-specific details live as data (a jurisdiction profile), never as code branches.

### Capabilities in v1

| # | Capability | Done by | Notes |
|---|---|---|---|
| C1 | Contractor account, company, license and insurance profile | Code | The license qualifier is a named person on the account |
| C2 | Create a job and upload its documents (quote/contract, NOA PDFs, wind calc, opening list) | Code | Files are stored per company and hashed |
| C3 | Extract product approval facts and openings from the documents | **AI** | Every extracted field carries its source page. Nothing counts as a fact until a person confirms it |
| C4 | Confirm screen: contractor accepts or edits each extracted field | Person | Checks run only on confirmed facts |
| C5 | Rules check (versioned rule set) | **Code** | See §3.3 |
| C6 | Check FL Product Approval numbers against floridabuilding.org | Code (adapter) | If access fails, fall back to the uploaded PDF and say so. Miami-Dade NOAs come from the PDF only (the site returns 403) |
| C7 | Build the package: opening schedule PDF, application field sheet, upload checklist | Code | Uses the jurisdiction profile |
| C8 | Contractor approval, which freezes an immutable package version | Person | Blocked while any check fails or any engineer item is open |
| C9 | Record the manual submission: date, portal confirmation number, later the permit number | Person | PermitDo provides a guided checklist |
| C10 | Deadline tracking and reminders | Code | City comment-response deadline from the letter. Statutory clocks only once the legal rules are verified (R3) |
| C11 | City corrections: upload the comment letter, split it into comments, draft a reply to each | **AI** drafts, person approves | Engineering comments are routed to "needs engineer" |
| C12 | Audit trail of every confirm, approve and submit action | Code | Needed because the contractor is legally responsible |

---

## 3. Contracts and data

### 3.1 Domain objects

| Object | What it is | Key fields | Owner |
|---|---|---|---|
| Company | The tenant. One contractor business | name, status | — |
| Member | A person in a company | role (`qualifier`, `staff`), user id | Company |
| License | State contractor license | number, type, holder member, expires_on, verified_at | Company |
| InsuranceCert | Liability / workers' comp | kind, expires_on, document id | Company |
| Jurisdiction | Building department profile (global reference data) | name, county, HVHZ flag, code edition, form map, response-deadline rule | PermitDo |
| Job | One permit job | jurisdiction, address, folio, contract value, state | Company |
| Document | An uploaded file | kind, storage key, sha256, pages | Company |
| ProductApproval | One NOA or FL approval as it applies to this job | source (`miami_dade_noa` / `fl_pa`), number, revision, expires_on, hvhz, code_edition, verified_via (`pdf` / `fbc_site`) | Company (job-scoped) |
| ApprovalConfig | One row from the approval's own tables | max width, max height, +DP, −DP, glazing, anchoring ref, mullion covered (y/n), source page | Company |
| Opening | One window or door opening | mark (W1, D1…), type, width, height, units, mulled, required +DP / −DP, wind zone, assigned ApprovalConfig | Company |
| ExtractedField | An AI-read value awaiting confirmation | target object/field, value, source page, model + prompt version, confirmed_by, confirmed_at | Company |
| CheckRun | One run of the rules | rule_set_version, input hash, ran_at | Company |
| CheckResult | One rule outcome | subject (opening/package), rule id, outcome (`pass` / `fail` / `engineer` / `warn`), message code, params | Company |
| PackageVersion | Frozen snapshot that was approved | number, snapshot JSON, sha256, approved_by, approved_at | Company |
| Submission | Manual filing record | package version, submitted_at, portal confirmation number, permit number | Company |
| Deadline | A tracked clock | kind, rule id, starts_at, due_at, status | Company |
| CommentLetter / Comment | City corrections | letter document, received_at, comment text, reviewer discipline | Company |
| ReplyDraft | Reply to one comment | AI text, edited text, status, approved_by | Company |
| AuditEvent | Append-only log | actor, company, action, subject, at, before/after hash | Company (read) / PermitDo (write) |

**Key point:** real NOAs don't have one rating. They have **tables of configurations** where the rated pressure depends on size, glass type and anchoring. So an opening is matched to one **ApprovalConfig row**, not to the NOA as a whole. The prototype simplified this, and the real product can't.

### 3.2 Job states

```
draft → reading → needs_confirmation → checks_failed ⇄ ready
      → approved → submitted → in_review → corrections → (approved → submitted …) → issued → closed
```

Rules about state:
- **I1.** Checks run only on confirmed facts. Any edit to a fact or an opening sends the job back to `needs_confirmation` or `checks_failed`/`ready`, and **voids any unapproved package**.
- **I2.** Only a `qualifier` member whose license is active on the approval date can approve.
- **I3.** An approved PackageVersion can never be edited. Changes create a new version.
- **I4.** AI output never sets a CheckResult, a Deadline or a job state.
- **I5.** Every `engineer` result blocks approval until an engineer's document is attached and a qualifier acknowledges it.
- **I6.** Everything a company owns carries `company_id`, and every read or write is scoped by it.

### 3.3 Rules engine contract (code, rule set v1)

`evaluate(ruleSetVersion, confirmedFacts) → CheckResult[]` is a pure function. The same input always gives the same output, there is no network access, and it has a full unit-test suite.

| Rule id | Checks | Outcome on failure |
|---|---|---|
| `PA_PRESENT` | Every opening has an assigned approval config | fail |
| `PA_EXPIRED` | Approval not expired on the check date | fail |
| `PA_HVHZ` | Approved for HVHZ when the jurisdiction is HVHZ | fail |
| `PA_CODE_EDITION` | Approval code edition vs the jurisdiction's current edition | warn (*rule to confirm with a reviewer, R4*) |
| `DP_POSITIVE` | config +DP ≥ opening required +DP | fail |
| `DP_NEGATIVE` | config \|−DP\| ≥ opening required \|−DP\| | fail |
| `SIZE_WITHIN` | Unit width/height ≤ config max | fail |
| `MULLION_COVERED` | Mulled opening has mullion coverage in its approval | engineer |
| `FBC_VERIFIED` | FL approval status matches the floridabuilding.org record when reachable | warn if unreachable, fail if revoked |
| `LICENSE_ACTIVE` | Qualifier license active | fail |
| `INSURANCE_ACTIVE` | Insurance certificates active | fail |
| `CONTRACT_SIGNED` | Signed contract present | fail |

Results use stable message codes (for example `DP_NEGATIVE_INSUFFICIENT` with parameters `{rated, required}`). The interface renders the human text, so wording can change and be translated without touching rule logic.

### 3.4 AI contracts

- **Extraction:** input is a document id. Output is JSON validated against a schema: a list of `{field, value, page, quote}`. Output that fails the schema is rejected and retried once, then the field is handed to a person to enter by hand. The model and prompt version are stored on every ExtractedField.
- **Correction drafts:** input is one comment plus the confirmed job facts. Output is draft text plus a `needs_engineer` flag. Drafts can only reference facts that are in the job, and a reply with no supporting fact is marked "needs your input".
- The model provider sits behind one adapter interface, so it can be swapped without changing the domain.

---

## 4. Tenant and authorization impact

**Tenant = Company.** Tenant context comes from the signed-in user's membership, checked on the server, never from the browser. If there's no membership, access is denied.

| Action | Qualifier | Staff | PermitDo support |
|---|---|---|---|
| View the company's jobs and files | ✅ | ✅ | Only with a time-limited, logged grant |
| Upload documents, create jobs | ✅ | ✅ | ❌ |
| Confirm extracted fields | ✅ | ✅ | ❌ |
| **Approve a package** | ✅ (license active) | ❌ | ❌ |
| Record a submission | ✅ | ✅ | ❌ |
| Approve a correction reply | ✅ | ❌ | ❌ |
| Manage members and billing | ✅ | ❌ | ❌ |
| Edit jurisdiction profiles / rule sets | ❌ | ❌ | ✅ (versioned, reviewed) |

Enforcement: database row-level security on `company_id` for every company table, plus server-side checks on every action. Files are stored under a company prefix and served through short-lived signed links. AI prompts include data from one job only.

---

## 5. Implementation slices

Each slice can be shipped and rolled back on its own.

| Slice | Delivers | Done when |
|---|---|---|
| **S0 Foundations** | Project repo, database, sign-in, Company/Member, row-level security, audit log | A user in company A can't read anything from company B (automated test) |
| **S1 Jobs and files** | Create a job, upload and hash documents, job list | Files upload, show up and can't be reached across companies |
| **S2 Rules engine (manual entry)** | Enter approvals, configs and openings by hand, run the checks, see results | All rules in §3.3 pass a golden test set built from real past permits |
| **S3 AI extraction** | Read NOA PDFs and opening lists into ExtractedFields, then the confirm screen | ≥ 95% field accuracy on an evaluation set of ≥ 20 real NOAs; every field shows its source page |
| **S4 Package and approval** | Opening schedule PDF, field sheet, checklist, qualifier approval, frozen version, submission record | A package can't be approved with an open fail or engineer item; any edit voids an unapproved package |
| **S5 Deadlines** | Comment-response deadline from the letter, reminders by email | Reminders fire once, at the right time, and survive restarts |
| **S6 Corrections** | Split the comment letter, draft replies, approve, resubmittal checklist | Drafts cite only job facts; engineering comments are flagged |
| **S7 Pilot billing** | One flat monthly plan via a hosted checkout link | A pilot contractor can pay without manual invoicing |

**Order:** S2 comes before S3 on purpose. The rules engine plus manual entry is already useful and proves the checks work before any AI is involved. Then the AI only removes typing.

---

## 6. Tests and quality gates

- **Rules engine:** unit tests for every rule and edge case (exactly equal pressure, expiry on the check date, mulled units, missing config). A golden set built from real permits whose city outcome is known.
- **Extraction:** an evaluation set of real NOA PDFs with hand-checked answers, measuring accuracy per field. A regression run on every prompt or model change.
- **Tenancy:** automated cross-company read/write tests for every table and file path.
- **Authorization:** staff can't approve; a qualifier with an expired license can't approve.
- **Invariants:** tests for I1–I6.
- **Retries:** extraction and reminder jobs are idempotent. Running one twice never duplicates fields or emails.
- **Privacy:** logs and prompts contain no license numbers or homeowner details beyond what the task needs.

---

## 7. Rollout and rollback

1. **Shadow mode (before any live use).** Run PermitDo's checks on 20–50 permits the pilot contractors *already* submitted, and compare with what the city actually said. This measures the main claim with no risk to anyone.
2. **Private pilot.** 3–5 contractors in the chosen jurisdictions, working alongside their current process.
3. **Live pilot.** The contractor uses the PermitDo package for real submissions.

Rollback: every slice is behind a per-company switch. Rule sets are versioned, so a bad rule set can be reverted and affected jobs re-checked. Database changes only add things in the MVP.

---

## 8. Risks, assumptions and open decisions

### Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | A wrong pass lets a non-compliant window through | Code-only rules, golden tests, contractor approval, shadow mode before live use |
| R2 | NOA tables are complex and vary by manufacturer | Match openings to config rows; anything ambiguous goes to "needs your input"; build the evaluation set from many manufacturers |
| R3 | Misreading F.S. 553.792 deadlines | Statutory clocks stay off until a Florida permitting attorney or expediter reviews the rule set |
| R4 | Code-edition and "superseded approval" rules differ by jurisdiction | Treat as `warn` until confirmed with a plans reviewer per jurisdiction |
| R5 | floridabuilding.org blocks or changes | Adapter with PDF fallback; failures surfaced as `warn`, never silently passed |
| R6 | Regulatory line: engineering, contracting, permit-runner rules | Hard limits in §1; legal review of terms and marketing before launch |
| R7 | Jurisdiction forms change | Jurisdiction profiles as versioned data, reviewed each quarter |

### Assumptions to test in pilot interviews
- A1. Contractors already have a wind calc with required pressures per opening.
- A2. Product approval problems are the top reason for rejection for *these* contractors.
- A3. Contractors will upload documents themselves, or forward them by email.
- A4. A flat monthly price works better than per-permit pricing.

### Open decisions (owner)
- **D1.** Which 2–3 jurisdictions come first. Pick them from where the pilot contractors work.
- **D2.** Who the 3–5 pilot contractors are.
- **D3.** Pricing for the pilot.
- **D4.** Supabase project creation. Blocked by permissions until the owner creates the project or allows the action.
- **D5.** App stack. Proposed: Next.js (TypeScript) + Supabase (Postgres, auth, storage, row-level security), which runs natively on Windows. To be recorded as an ADR once this scope is approved.
- **D6.** Reminder channel for the MVP: email only, or email plus text messages.
