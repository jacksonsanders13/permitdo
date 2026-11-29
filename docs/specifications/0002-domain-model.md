# 0002 — PermitDo Domain Model

- **Status:** Draft for owner review
- **Date:** 2026-11-28
- **Method:** `skills-for-saas/skills/architecture/domain-modeling`
- **Builds on:** [0001-mvp-scope.md](0001-mvp-scope.md)
- **Next:** `database-schema-design` and `row-level-security`, which turn this into Supabase tables and policies

Labels: **Fact** (from the brief or verified), **Decision** (proposed here), **Assumption** (to test).

---

## 1. Context

This document turns the MVP scope into the business language, the consistency boundaries, and the rules the code must enforce. It doesn't choose tables, columns or indexes; that's the next document. Supabase project `permitdo` exists (us-west-2) and is empty.

The rule that shapes everything: **AI produces proposals, people confirm facts, code produces verdicts.** The model enforces that split structurally, not by convention.

---

## 2. Shared vocabulary

The code, the interface and the docs all use these terms, so nobody has to translate between them.

| Term | Meaning | Not to be confused with |
|---|---|---|
| **Company** | A contractor business. The tenant | A user |
| **Qualifier** | The member whose state license the company works under. The only person who can approve | Any admin or owner |
| **Job** | One residential window/door replacement at one address, for one permit | A permit (the city's record) |
| **Opening** | One hole in the wall getting a product. Identified by its **mark** (W1, W2, D1) | A product, a unit |
| **Unit** | One manufactured window or door. A mulled opening has 2 or more units | An opening |
| **Mullion** | The structural member joining units in a mulled opening | A frame |
| **Product approval** | A Miami-Dade **NOA** or a **Florida Product Approval** (FL#), with a specific revision | The PDF that contains it |
| **Approval configuration** | One row of an approval's own tables: max size, glazing, anchoring → rated +DP / −DP | The approval as a whole |
| **Design pressure (DP)** | Wind load in psf. **+DP** pushes in, **−DP** pulls out. Always stored as two positive magnitudes | A wind speed |
| **Required DP** | What this opening must withstand, from the contractor's wind calc | Rated DP |
| **Rated DP** | What the chosen configuration is approved for | Required DP |
| **Wind zone** | Zone 4 (wall interior) or zone 5 (near corners), as in the wind calc | Wind-borne debris region |
| **Extracted field** | A value the AI read from a document, with page and quote, **not yet a fact** | A confirmed fact |
| **Confirmed fact** | A value a member accepted or entered. The only input the rules see | AI output |
| **Check run** | One execution of a rule set version over one exact set of confirmed facts | A single check |
| **Finding** | One rule's outcome: `pass`, `fail`, `engineer`, `warn` | An error |
| **Engineer item** | A finding outside the approval's tables that a licensed engineer must resolve | A failed check |
| **Package** | The application set PermitDo builds: opening schedule, field sheet, upload checklist | The submission |
| **Package version** | A frozen package. Once approved, it never changes | A draft |
| **Review round** | One submission to the city and its outcome. Round 1 is the first filing, each resubmittal is a new round | A job |
| **Comment letter** | The city's corrections for a round, split into **comments** | A rejection |
| **Reply** | The response to one comment. AI drafts it, the qualifier approves it | A comment |
| **Jurisdiction profile** | Versioned reference data for one building department: code edition, HVHZ, forms, deadline rules | A city |
| **Rule set** | A versioned set of deterministic checks | A prompt |

---

## 3. Aggregates (consistency boundaries)

An aggregate is a group of things that must change together in one transaction. Everything inside follows the same rules. Things in different aggregates reference each other by id only.

```mermaid
flowchart LR
  subgraph Tenant["Tenant scope: one Company"]
    CO[Company<br/>members, license, insurance]
    JOB[Job<br/>documents, approvals, configs,<br/>openings, extracted fields,<br/>check runs, engineer items]
    PKG[PackageVersion<br/>immutable snapshot]
    PER[Permit<br/>review rounds, comment letters,<br/>comments, replies, deadlines]
  end
  subgraph Ref["PermitDo reference data: global, read-only to tenants"]
    JUR[Jurisdiction profile v#]
    RS[Rule set v#]
  end
  AUD[(Audit log<br/>append-only)]
  CO --> JOB --> PKG --> PER
  JUR -.-> JOB
  RS -.-> JOB
  JOB & PKG & PER & CO --> AUD
```

### A1. Company (the tenant root)
- Contains: Company, Members (role `qualifier` | `staff`), License, InsuranceCerts.
- Rules:
  - A company has **exactly one active qualifier** in the MVP.
  - A license is **active** only when it hasn't expired and has been verified within the last 30 days (a manual check against DBPR in the MVP, *assumption*).
- Why one aggregate: whether someone can approve depends on member role, license and insurance together.

### A2. Job (the working file)
- Contains: Job, Document references, ProductApprovals, ApprovalConfigurations, Openings, ExtractedFields, CheckRuns and Findings, EngineerItems.
- Why this is big: one edit, such as changing W2's required −DP, has to make the current check run stale and void any draft package **in the same transaction**. Splitting these up would allow approving a package against stale checks.
- **Decision:** product approvals are scoped **per job** in the MVP, not shared across companies. A shared NOA catalog is attractive (read once, reuse everywhere) but risks one tenant's uploaded or mis-confirmed data reaching another. It can be revisited after the pilot as PermitDo-curated reference data.

### A3. PackageVersion (frozen output)
- Contains: version number, full snapshot of the confirmed facts and findings, rendered file references, content hash, approval record.
- Separate from Job because once approved it **never changes**. Editing the job afterwards creates a new draft version and leaves the old one untouched as evidence.

### A4. Permit (life at the city)
- Contains: city permit/application number, ReviewRounds, CommentLetters, Comments, Replies, Deadlines.
- Created when round 1 is recorded as submitted. Each round points to the PackageVersion it filed.

### Reference data (owned by PermitDo, global)
- **JurisdictionProfile** and **RuleSet** are versioned and never edited in place. A new version is a new row.
- Every CheckRun records the rule set version and jurisdiction profile version it used, so any past verdict can be reproduced.

### Audit log
- Append-only. Written by the server on every command in §5. Readable by the company, writable by nobody directly.

---

## 4. States and transitions

### Job

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> reading: document uploaded
  reading --> needs_confirmation: extraction done or failed
  draft --> needs_confirmation: manual entry started
  needs_confirmation --> checked: all required facts confirmed + checks run
  checked --> needs_confirmation: any fact edited
  checked --> approved: qualifier approves package (guards G1–G5)
  approved --> needs_confirmation: fact edited after approval (new draft version; old stays)
  approved --> filed: round submitted
  filed --> corrections: comment letter recorded
  corrections --> needs_confirmation: facts changed to answer comments
  corrections --> approved: replies approved, package re-approved
  filed --> issued: permit number + issued date recorded
  issued --> closed
  draft --> cancelled
  needs_confirmation --> cancelled
  checked --> cancelled
```

`checked` covers two sub-states shown in the interface: **blocked** (any `fail` or open engineer item) and **ready** (none).

**Approval guards**, all checked by the server inside one transaction:
- **G1.** The person approving is the company's qualifier, and their license and insurance are active today.
- **G2.** The latest check run's **facts hash equals the job's current facts hash**. You can't approve stale checks.
- **G3.** The latest check run has zero `fail` findings.
- **G4.** Every engineer item is `resolved` (engineer document attached and qualifier acknowledged).
- **G5.** The job version the person was looking at equals the current job version (optimistic concurrency, so two people editing can't overwrite each other's changes).

### ExtractedField
`proposed → confirmed | corrected | rejected`. Only `confirmed` and `corrected` values become facts. A field corrected by a person keeps the AI's original value for the extraction accuracy evaluation.

### EngineerItem
`open → document_attached → resolved`. `resolved` needs a qualifier acknowledgment. Editing the underlying opening reopens it.

### Reply
`drafted → edited → approved`. Editing after approval goes back to `edited`. A reply flagged `needs_engineer` can't be approved without an engineer document attached.

### Deadline
`scheduled → reminded → met | missed | cancelled`. Recalculated only by code from a recorded event (submission, comment letter). It's never set by AI.

---

## 5. Commands (what people and the system ask for)

| Command | Who | Aggregate | Key rule |
|---|---|---|---|
| CreateJob | qualifier, staff | Job | Jurisdiction must be a supported, active profile |
| UploadDocument | qualifier, staff | Job | File is hashed; the same hash in the same job is ignored (idempotent) |
| RequestExtraction | system | Job | One extraction per document hash + prompt version |
| ConfirmField / CorrectField / RejectField | qualifier, staff | Job | Bumps the job version and changes the facts hash |
| UpsertOpening / AssignConfiguration | qualifier, staff | Job | Same |
| RunChecks | system (automatic after any fact change) | Job | Pure function of facts + rule set + jurisdiction |
| AttachEngineerDocument / AcknowledgeEngineerItem | staff / **qualifier only** | Job | |
| BuildPackage | system | PackageVersion | Only from a check run that matches the current facts hash |
| **ApprovePackage** | **qualifier only** | PackageVersion | Guards G1–G5 |
| RecordSubmission | qualifier, staff | Permit | Requires an approved package version not filed before |
| RecordCommentLetter | qualifier, staff | Permit | Starts the response deadline |
| DraftReplies | system | Permit | AI. Input is one comment + this job's confirmed facts only |
| EditReply | qualifier, staff | Permit | |
| **ApproveReply** | **qualifier only** | Permit | Engineer-flagged replies need an attached document |
| RecordPermitIssued | qualifier, staff | Permit | |

## 6. Events (facts about what happened)

`JobCreated`, `DocumentUploaded`, `ExtractionCompleted`, `ExtractionFailed`, `FactsChanged`, `ChecksCompleted`, `EngineerItemOpened`, `EngineerItemResolved`, `PackageBuilt`, `PackageApproved`, `DraftPackageVoided`, `RoundSubmitted`, `CommentLetterRecorded`, `ReplyDrafted`, `ReplyApproved`, `PermitIssued`, `DeadlineDue`, `LicenseExpired`.

Each event carries `company_id`, `job_id`, `actor`, `occurred_at`, and a stable event type with a version number. Events are recorded in the same transaction as the state change, so side effects (emails, extraction jobs) are sent later and never lost or duplicated.

## 7. Policies (automatic reactions)

| When | Then |
|---|---|
| DocumentUploaded | Queue extraction (once per hash + prompt version) |
| FactsChanged | Mark the latest check run stale → RunChecks → void any **unapproved** draft package |
| ChecksCompleted with `engineer` findings | Open or refresh EngineerItems |
| RoundSubmitted | Schedule deadlines from the jurisdiction profile (statutory clocks only when that profile's rules are marked `legally_verified`) |
| CommentLetterRecorded | Schedule the response deadline; queue DraftReplies |
| DeadlineDue | Send a reminder to the qualifier and staff (once) |
| LicenseExpired / insurance expired | Block G1; notify the qualifier |

---

## 8. Value objects and identifiers

- **Pressure:** psf, non-negative decimal with one decimal place. +DP and −DP are separate fields, never a signed number. *(This avoids the classic sign mistake.)*
- **Length:** inches, decimal with up to 3 places. Fractions like 37½ are converted on input, and the original text is kept.
- **ApprovalNumber:** `{source, number, revision}`. Miami-Dade NOAs look like `24-0312.05`; Florida approvals look like `FL12345-R3`. Comparisons always include the revision.
- **OpeningMark:** unique per job, letter + number.
- **Ids:** random UUIDs. No user-visible sequence numbers that reveal how many companies or jobs exist.
- **Facts hash:** SHA-256 of the canonical JSON of all confirmed facts for the job. Used by G2 and stored on every check run and package version.

## 9. What AI may and may not touch

| Object | AI can create | AI can change | AI can decide |
|---|---|---|---|
| ExtractedField (proposed) | ✅ | ❌ | ❌ |
| Confirmed facts, openings, configurations | ❌ | ❌ | ❌ |
| Findings, check runs, engineer items | ❌ | ❌ | ❌ |
| Package, approvals | ❌ | ❌ | ❌ |
| Reply (drafted) | ✅ | only its own drafts | ❌ |
| Deadlines, states | ❌ | ❌ | ❌ |

AI runs under a service identity that can only write to ExtractedField and Reply drafts, for the job it was invoked on. That limit is enforced by database permissions, not by the prompt.

---

## 10. Tenant and authorization impact

- Every object in A1–A4 carries `company_id`, set by the server from the signed-in member, never accepted from the browser.
- Reference data (jurisdictions, rule sets) has no `company_id`. Tenants can read it, and only PermitDo operators can write new versions.
- Cross-aggregate references (Package → Job, Round → Package) must belong to the same company. The database enforces this with composite foreign keys that include `company_id`.
- PermitDo support access goes through a time-limited grant per company and is logged in the audit log.

## 11. Tests this model requires

- **Rules engine:** golden cases per rule, including exact-equal pressures, expiry on the check date, mulled units, revision mismatch.
- **Stale checks:** edit a fact, then try to approve the old check run → refused (G2).
- **Concurrency:** two members edit the same job; the second save is refused (G5).
- **Authorization:** staff can't approve; an expired-license qualifier can't approve.
- **Tenancy:** a member of company A can't read, reference or attach anything from company B, including via composite keys.
- **Immutability:** an approved package version can't be changed by any role.
- **AI scope:** the AI service identity can't write facts, findings or states.
- **Idempotency:** uploading the same file twice and redelivering an event each create no duplicates.

## 12. Open questions

- **Q1.** Can one job hold more than one permit (for example windows and doors filed separately in some jurisdictions)? *The MVP assumes one; confirm per jurisdiction.*
- **Q2.** When the wind calc gives one required DP per elevation instead of per opening, we copy it to each opening and record where it came from. *Confirm with pilot contractors.*
- **Q3.** License verification: manual DBPR lookup at onboarding and every 30 days in the MVP, or automated later if DBPR permits it.
- **Q4.** Does a superseded NOA revision fail or only warn in each MVP jurisdiction? *To confirm with plans reviewers (scope risk R4).*
