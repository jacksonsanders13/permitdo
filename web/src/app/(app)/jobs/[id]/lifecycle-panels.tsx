import { MarkTag } from "@/components/mark-tag";
import { VerdictBadge } from "@/components/ui/badge";
import { Notice, Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { DOC_KINDS, fmtBytes } from "@/lib/documents";
import { formFor } from "@/domain/forms/application";
// Approval times are UTC; the filing date is a Florida calendar date (after 7 p.m. Eastern they differ).
import { floridaDateOf } from "@/lib/dates";
import type { AuditRow, ExtractedFieldRow, Lifecycle, PackageRow } from "@/lib/lifecycle";
import {
  AcknowledgeEngineerButton,
  AddCommentForm,
  ApprovePackageForm,
  ApproveReplyButton,
  BuildPackageButton,
  CommentLetterForm,
  DraftRepliesButton,
  EngineerLetterUpload,
  MarkIssuedForm,
  PermitNumbersForm,
  ProposalForm,
  ReadDocumentButton,
  RecordSubmissionForm,
  ReplyEngineerUpload,
  ReplyForm,
  UnlockJobPermitButton,
  UploadSheetBody,
  type ProposalField,
} from "./lifecycle-forms";

const fmtDate = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: d.length === 10 ? "UTC" : "America/New_York" }) : "");
const fmtWhen = (d: string) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
const Tag = ({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "brand" | "ink" }) => (
  <span className={cn("text-[13px] font-semibold whitespace-nowrap", tone === "brand" ? "text-brand-deep" : tone === "ink" ? "text-ink" : "text-ink-2")}>{children}</span>
);
const docHref = (jobId: string, id: string) => `/jobs/${jobId}/documents/${id}`;

// ---------------------------------------------------------------- documents

export function DocumentsPanel({ jobId, companyId, life, canRead, aiNote, locked }: { jobId: string; companyId: string; life: Lifecycle; canRead: boolean; aiNote: string | null; locked: boolean }) {
  const readable = new Set(["noa", "fl_approval", "wind_calc", "opening_list"]);
  const proposedDocs = new Set(life.extracted.map((x) => x.document_id));
  return (
    <Panel id="documents">
      <PanelHeader
        title="Documents"
        action={
          <Sheet title="Upload documents" description="NOAs, the wind calc, plans, the contract, engineer's letters. Files stay private to your company." trigger="Upload" triggerProps={{ intent: "secondary", disabled: locked }}>
            <UploadSheetBody jobId={jobId} companyId={companyId} />
          </Sheet>
        }
      />
      {life.documents.length === 0 ? (
        <PanelEmpty>Upload the NOAs and the wind calc. {canRead ? "AI can read them and fill in the approvals and openings for you to check." : "Then enter their values below."}</PanelEmpty>
      ) : (
        <ul className="divide-y divide-line">
          {life.documents.map((d) => (
            <li key={d.id} className="flex flex-col gap-2 px-5 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <a href={docHref(jobId, d.id)} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium text-ink hover:text-brand-deep hover:underline">{d.file_name ?? "Document"}</a>
                  <div className="text-xs text-ink-2">{[DOC_KINDS[d.kind as keyof typeof DOC_KINDS] ?? d.kind, d.page_count ? `${d.page_count} page${d.page_count === 1 ? "" : "s"}` : null, fmtBytes(d.byte_size), fmtDate(d.created_at)].filter(Boolean).join(", ")}</div>
                </div>
                <a href={`${docHref(jobId, d.id)}?download=1`} className="shrink-0 text-xs text-ink-2 underline underline-offset-2 hover:text-ink" aria-label={`Download ${d.file_name ?? "document"}`}>Download</a>
              </div>
              {canRead && readable.has(d.kind) && !proposedDocs.has(d.id) && !locked ? <div><ReadDocumentButton jobId={jobId} documentId={d.id} /></div> : null}
            </li>
          ))}
        </ul>
      )}
      {aiNote ? <p className="border-t border-line px-5 py-3 text-xs text-ink-2">{aiNote}</p> : null}
    </Panel>
  );
}

// ---------------------------------------------------------------- AI proposals

const FIELD_META: Record<string, { label: string; kind?: ProposalField["kind"] }> = {
  source: { label: "Type", kind: "source" },
  number: { label: "Approval number" },
  revision: { label: "Revision" },
  manufacturer: { label: "Manufacturer" },
  product_name: { label: "Product" },
  expires_on: { label: "Expires on", kind: "date" },
  hvhz_approved: { label: "Approved for the HVHZ", kind: "bool" },
  code_edition_year: { label: "Code edition year" },
  approval_number: { label: "Approval number" },
  label: { label: "Row" },
  max_width_in: { label: "Max width (in)" },
  max_height_in: { label: "Max height (in)" },
  rated_pos_psf: { label: "Rated positive (psf)" },
  rated_neg_psf: { label: "Rated negative (psf)" },
  mullion_covered: { label: "Covers mullions", kind: "bool" },
  mark: { label: "Mark" },
  opening_type: { label: "Type" },
  width: { label: "Width (in)" },
  height: { label: "Height (in)" },
  unit_count: { label: "Units" },
  required_pos_psf: { label: "Required positive (psf)" },
  required_neg_psf: { label: "Required negative (psf)" },
};
const ORDER = Object.keys(FIELD_META);
const tableName = { product_approvals: "Product approval", approval_configs: "Rating row", openings: "Opening", jobs: "Job" } as const;
const tableRank = { product_approvals: 0, approval_configs: 1, openings: 2, jobs: 3 } as const;

export function ProposalsPanel({ jobId, life, locked }: { jobId: string; life: Lifecycle; locked: boolean }) {
  const open = life.extracted.filter((x) => x.status === "proposed");
  if (!open.length) return null;
  const groups = new Map<string, ExtractedFieldRow[]>();
  for (const x of open) groups.set(`${x.document_id}|${x.target_key}`, [...(groups.get(`${x.document_id}|${x.target_key}`) ?? []), x]);
  const docName = new Map(life.documents.map((d) => [d.id, d.file_name ?? "Document"]));
  const sorted = [...groups.values()].sort((a, b) => tableRank[a[0].target_table] - tableRank[b[0].target_table] || a[0].target_key.localeCompare(b[0].target_key, undefined, { numeric: true }));
  return (
    <Panel className="self-stretch">
      <PanelHeader title={`Read from your documents (${sorted.length} to check)`} />
      <p className="px-5 text-sm text-ink-2">The AI copied these values from your files. Nothing counts until you check each one against the document and add it. Add approvals before their rating rows.</p>
      <ul className="divide-y divide-line">
        {sorted.map((g) => {
          const first = g[0];
          const fields: ProposalField[] = [...g]
            .sort((a, b) => ORDER.indexOf(a.field) - ORDER.indexOf(b.field))
            .map((x) => ({ field: x.field, label: FIELD_META[x.field]?.label ?? x.field, value: x.proposed_value ?? "", kind: FIELD_META[x.field]?.kind ?? "text" }));
          const title = first.target_table === "openings" ? g.find((x) => x.field === "mark")?.proposed_value : first.target_table === "product_approvals" ? g.find((x) => x.field === "number")?.proposed_value : g.find((x) => x.field === "label")?.proposed_value;
          return (
            <li key={`${first.document_id}|${first.target_key}`} className="flex flex-col gap-3 px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="font-semibold">
                  {tableName[first.target_table]}: {title}
                </div>
                <a href={`/jobs/${jobId}/documents/${first.document_id}${first.page ? `#page=${first.page}` : ""}`} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-deep underline underline-offset-2">
                  {docName.get(first.document_id)}{first.page ? `, page ${first.page}` : ""}
                </a>
              </div>
              {first.quote ? <blockquote className="rounded-lg bg-ground px-3 py-2 text-xs text-ink-2">&ldquo;{first.quote}&rdquo;</blockquote> : null}
              {locked ? null : <ProposalForm jobId={jobId} documentId={first.document_id} targetKey={first.target_key} fields={fields} />}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- engineer letters

export function EngineerPanel({ jobId, companyId, life, marks, isQualifier, locked }: { jobId: string; companyId: string; life: Lifecycle; marks: Map<string, { mark: string; type: string }>; isQualifier: boolean; locked: boolean }) {
  if (!life.engineerItems.length) return null;
  const docName = new Map(life.documents.map((d) => [d.id, d.file_name ?? "Engineer's letter"]));
  return (
    <Panel className="self-stretch">
      <PanelHeader title="Engineer's letters" />
      <p className="px-5 text-sm text-ink-2">These openings are outside the approval&apos;s own tables, so a licensed engineer has to sign off. Upload each letter; the license holder reads and acknowledges it before the package can be approved.</p>
      <ul className="divide-y divide-line">
        {life.engineerItems.map((e) => {
          const o = marks.get(e.opening_id);
          return (
            <li key={e.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                {o ? <MarkTag mark={o.mark} type={o.type} /> : null}
                <div className="text-sm">
                  <div>{e.rule_id === "MULLION_COVERED" ? "Mullion not covered by the approval" : e.rule_id}</div>
                  <div className="text-xs text-ink-2">
                    {e.status === "resolved" ? `Acknowledged ${fmtDate(e.acknowledged_at)}` : e.status === "document_attached" ? "Letter attached, waiting for the license holder" : "Letter needed"}
                    {e.document_id ? (
                      <>
                        {": "}
                        <a href={docHref(jobId, e.document_id)} target="_blank" rel="noopener noreferrer" className="text-brand-deep underline underline-offset-2">{docName.get(e.document_id)}</a>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="shrink-0 sm:w-64">
                {locked || e.status === "resolved" ? (
                  <VerdictBadge outcome="pass" />
                ) : e.status === "open" ? (
                  <EngineerLetterUpload jobId={jobId} companyId={companyId} itemId={e.id} />
                ) : isQualifier ? (
                  <AcknowledgeEngineerButton jobId={jobId} itemId={e.id} />
                ) : (
                  <span className="text-xs text-ink-2">The license holder acknowledges it</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- package

/**
 * The department's own application, pre-filled from the approved package. Lists what PermitDo can't
 * know, so the contractor finishes it before anyone signs.
 */
function ApplicationFormBlock({ jobId, pkg }: { jobId: string; pkg: PackageRow }) {
  const data = pkg.snapshot.applicationData;
  const form = data ? formFor(data.jurisdictionCode) : null;
  if (!data) return <p className="text-sm text-ink-2">To get the department&apos;s application filled in for you, build and approve a new package version.</p>;
  if (!form) return <p className="text-sm text-ink-2">This department takes applications online only. Copy the values from the application field sheet (page 2 of the package) into its portal.</p>;
  const plan = form.fill(data);
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-ground px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{form.title}</div>
          <div className="text-xs text-ink-2">Form {form.revision}, filled in from this package. You can still edit every field.</div>
        </div>
        <a href={`/jobs/${jobId}/package/${pkg.id}/application`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-sm font-medium text-brand-deep underline underline-offset-2">Open filled application</a>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-ink-2">Fill in by hand before signing ({plan.byHand.length})</summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-ink-2">
          {plan.byHand.map((x) => <li key={x}>{x}</li>)}
        </ul>
      </details>
    </div>
  );
}

const pkgTag = (p: PackageRow) => (p.status === "approved" ? <Tag tone="ink">Approved</Tag> : p.status === "draft" ? <Tag tone="brand">Draft</Tag> : <Tag>Voided</Tag>);

export function PackagePanel({
  jobId,
  jobStatus,
  jobVersion,
  life,
  canBuild,
  buildBlocker,
  isQualifier,
  today,
  permitPaid,
  priceLabel,
}: {
  jobId: string;
  jobStatus: string;
  jobVersion: number;
  life: Lifecycle;
  canBuild: boolean;
  buildBlocker: string | null;
  isQualifier: boolean;
  today: string;
  /** This job's permit is paid for (Contractor Pro permit or $39), so the approved package downloads. */
  permitPaid: boolean;
  priceLabel: string;
}) {
  const latest = life.packages[0];
  const draft = latest?.status === "draft" ? latest : null;
  const approvedCurrent = jobStatus === "approved" ? life.packages.find((p) => p.status === "approved") : null;
  const filedIds = new Set(life.rounds.map((r) => r.package_version_id));
  const show = canBuild || buildBlocker || life.packages.length;
  if (!show) return null;
  return (
    <Panel className="self-stretch" id="package">
      <PanelHeader title="Permit package" />
      <div className="flex flex-col gap-4 px-5 pb-5">
        {approvedCurrent && !filedIds.has(approvedCurrent.id) ? (
          <>
            <Notice>Approved. Download the package, file it yourself on the building department&apos;s portal, then record the filing here.</Notice>
            {permitPaid ? <ApplicationFormBlock jobId={jobId} pkg={approvedCurrent} /> : <UnlockJobPermitButton jobId={jobId} priceLabel={priceLabel} />}
            <RecordSubmissionForm jobId={jobId} packageId={approvedCurrent.id} today={today} minDate={approvedCurrent.approved_at ? floridaDateOf(approvedCurrent.approved_at) : today} />
          </>
        ) : draft ? (
          isQualifier ? (
            <>
              <p className="text-sm text-ink-2">Open the package and review every page. Approving it freezes this version; any later change to the job needs a new version.</p>
              <ApprovePackageForm jobId={jobId} packageId={draft.id} jobVersion={jobVersion} />
            </>
          ) : (
            <Notice>Ready for the license holder to review and approve. Only the license holder can approve a permit package.</Notice>
          )
        ) : canBuild ? (
          <>
            <p className="text-sm text-ink-2">Every check passes. Build the package: the opening schedule, the product approvals, any engineer&apos;s letters and the upload checklist, as one PDF.</p>
            <div><BuildPackageButton jobId={jobId} primary /></div>
          </>
        ) : buildBlocker ? (
          <p className="text-sm text-ink-2">{buildBlocker}</p>
        ) : null}

        {life.packages.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {life.packages.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">Version {p.version_no}</span>
                  {pkgTag(p)}
                  {filedIds.has(p.id) ? <Tag>Filed</Tag> : null}
                  <span className="text-xs text-ink-2">{p.approved_at ? `Approved ${fmtDate(p.approved_at)}` : `Built ${fmtDate(p.created_at)}`}</span>
                </div>
                <div className="flex items-center gap-4">
                  {p.status === "approved" && !permitPaid ? (
                    <span className="text-sm text-ink-2">Unlock above to download</span>
                  ) : (
                    <>
                      {p.status === "approved" && p.snapshot.applicationData && formFor(p.snapshot.applicationData.jurisdictionCode) ? (
                        <a href={`/jobs/${jobId}/package/${p.id}/application`} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-brand-deep underline underline-offset-2">Application</a>
                      ) : null}
                      <a href={`/jobs/${jobId}/package/${p.id}`} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-brand-deep underline underline-offset-2">Open PDF</a>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- the city

export function CityPanel({ jobId, companyId, jobStatus, life, isQualifier, today, aiDrafts }: { jobId: string; companyId: string; jobStatus: string; life: Lifecycle; isQualifier: boolean; today: string; aiDrafts: boolean }) {
  if (!life.permit) return null;
  const openDeadline = life.deadlines.find((d) => d.status === "scheduled" || d.status === "reminded");
  const letterDocs = life.documents.filter((d) => d.kind === "comment_letter" && !life.letters.some((l) => l.document_id === d.id)).map((d) => ({ id: d.id, name: d.file_name ?? "Comment letter" }));
  const canRecordLetter = jobStatus === "filed" || jobStatus === "corrections";
  return (
    <Panel className="self-stretch" id="city">
      <PanelHeader
        title="At the city"
        action={
          canRecordLetter ? (
            <Sheet title="Record a comment letter" description="When the building department sends corrections, record the letter and its response deadline here." trigger="Record comment letter">
              <CommentLetterForm jobId={jobId} companyId={companyId} today={today} letterDocs={letterDocs} />
            </Sheet>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-5 border-t border-line px-5 py-4">
        {jobStatus === "issued" ? <Notice>Permit {life.permit.permit_no} issued {fmtDate(life.permit.issued_on)}</Notice> : null}
        {openDeadline ? (
          <div className="rounded-lg bg-ground px-4 py-3 text-sm">
            <span className="font-semibold">Corrections due {fmtDate(openDeadline.due_on)}</span>
            <span className="block text-xs text-ink-2">Reminders go to everyone on your account 7 days, 2 days and on the day before it&apos;s due</span>
          </div>
        ) : null}

        <ol className="flex flex-col gap-1 text-sm">
          {life.rounds.map((r) => (
            <li key={r.id}>
              Round {r.round_no} filed {fmtDate(r.submitted_on)}
              {r.portal_confirmation ? <span className="text-ink-2">, confirmation {r.portal_confirmation}</span> : null}
            </li>
          ))}
        </ol>

        {jobStatus !== "issued" ? <PermitNumbersForm jobId={jobId} applicationNo={life.permit.city_application_no} /> : null}

        {life.letters.map((l) => {
          const comments = life.comments.filter((c) => c.comment_letter_id === l.id);
          const missingReplies = comments.some((c) => !life.replies.some((r) => r.comment_id === c.id));
          return (
            <section key={l.id} className="flex flex-col gap-3 rounded-xl bg-ground p-4" aria-label={`Comment letter received ${fmtDate(l.received_on)}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">
                  Comment letter, {fmtDate(l.received_on)}
                  {l.document_id ? (
                    <a href={docHref(jobId, l.document_id)} target="_blank" rel="noopener noreferrer" className="ml-2 text-sm font-normal text-brand-deep underline underline-offset-2">Open</a>
                  ) : null}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {aiDrafts && missingReplies ? <DraftRepliesButton jobId={jobId} letterId={l.id} /> : null}
                  <Sheet title="Add a comment" description="Type or paste one comment from the letter." trigger="Add comment">
                    <AddCommentForm jobId={jobId} letterId={l.id} />
                  </Sheet>
                </div>
              </div>
              {comments.length === 0 ? <p className="text-sm text-ink-2">No comments yet. Add each one from the letter.</p> : null}
              <ol className="flex flex-col gap-4">
                {comments.map((c) => {
                  const r = life.replies.find((x) => x.comment_id === c.id);
                  return (
                    <li key={c.id} className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
                      <div className="text-sm">
                        <span className="num mr-2 text-ink-3">{c.seq}</span>
                        {c.discipline ? <span className="mr-2 text-xs font-semibold text-ink-2">{c.discipline}</span> : null}
                        <span className="whitespace-pre-line">{c.body}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {r ? (r.status === "approved" ? <Tag tone="ink">Reply approved</Tag> : r.ai_text && r.status === "drafted" ? <Tag tone="brand">AI draft, review it</Tag> : <Tag>Reply edited</Tag>) : <Tag>No reply yet</Tag>}
                        {r?.needs_engineer ? <VerdictBadge outcome="engineer" /> : null}
                      </div>
                      <ReplyForm jobId={jobId} commentId={c.id} body={r?.body ?? ""} isNew={!r} />
                      {r && r.needs_engineer && !r.engineer_document_id ? <ReplyEngineerUpload jobId={jobId} companyId={companyId} replyId={r.id} /> : null}
                      {r && r.status !== "approved" ? (
                        isQualifier ? (
                          r.needs_engineer && !r.engineer_document_id ? null : <div><ApproveReplyButton jobId={jobId} replyId={r.id} /></div>
                        ) : (
                          <span className="text-xs text-ink-2">The license holder approves replies</span>
                        )
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}

        {jobStatus === "corrections" ? (
          <Notice>To resubmit: fix the job if the comments need it, run checks, build and approve a new package version, then file it with your approved replies and record the filing.</Notice>
        ) : null}

        {jobStatus === "filed" || jobStatus === "corrections" ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Permit issued?</h3>
            <MarkIssuedForm jobId={jobId} today={today} />
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- activity (audit trail, C12)

function describeAudit(a: AuditRow): string | null {
  const d = a.details as Record<string, string | undefined> & { changed?: string[] };
  const [op, table] = a.action.split(":");
  const verb = op === "insert" ? "Added" : op === "delete" ? "Deleted" : "Changed";
  switch (table) {
    case "openings":
      return `${verb} opening ${d.mark ?? ""}`.trim();
    case "product_approvals":
      return `${verb} approval ${d.number ?? ""}`.trim();
    case "approval_configs":
      return `${verb} a rating row`;
    case "documents":
      return op === "insert" ? `Uploaded ${d.file_name ?? "a document"}` : null;
    case "package_versions":
      if (op === "insert") return `Built package version ${d.version_no}`;
      if (d.status === "approved") return `Approved package version ${d.version_no}`;
      if (d.status === "voided") return `Package version ${d.version_no} voided because the job changed`;
      return null;
    case "engineer_items":
      return op === "insert" ? `Flagged ${d.mark ?? "an opening"} for an engineer's letter` : "Engineer's letter updated";
    case "jobs":
      if (op === "insert") return "Created the job";
      if (d.changed?.includes("status") && d.changed.length <= 3) return null; // status moves are shown by the events that cause them
      if (d.changed?.some((k) => ["address_line", "city", "zip", "folio", "contract_value_cents", "contract_signed_confirmed", "owner_name", "owner_mailing_address", "owner_phone", "owner_email", "owner_mailing_city", "owner_mailing_state", "owner_mailing_zip"].includes(k))) return "Changed the job details";
      return null;
    case "permits":
      return op === "insert" ? "Recorded the city filing" : "Updated permit numbers";
    default:
      return null;
  }
}

export function ActivityPanel({ events, names }: { events: AuditRow[]; names: Map<string, string> }) {
  const rows = events.map((e) => ({ e, text: describeAudit(e) })).filter((x) => x.text);
  if (!rows.length) return null;
  return (
    <Panel className="self-stretch" id="activity">
      <PanelHeader title="Activity" />
      <ol className="divide-y divide-line">
        {rows.slice(0, 25).map(({ e, text }) => (
          <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-2.5 text-sm">
            <span>{text}</span>
            <span className="text-xs text-ink-2">
              {e.actor_kind === "system" ? "PermitDo" : (e.actor_user_id && names.get(e.actor_user_id)) || "Someone on your team"}, {fmtWhen(e.at)}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
