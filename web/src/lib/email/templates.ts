/**
 * Plain, readable emails: one message, one link, no images or tracking. Each returns subject, HTML
 * and a text version (some contractors read mail on old phones and in plain-text clients).
 */
const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(heading: string, paragraphs: string[], cta: { label: string; href: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#f5f6f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#132033">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px">PermitDo</p>
<div style="background:#ffffff;border:1px solid #e2e6eb;border-radius:12px;padding:24px">
<h1 style="font-size:20px;line-height:1.3;margin:0 0 12px">${esc(heading)}</h1>
${paragraphs.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 12px;color:#4b5769">${esc(p)}</p>`).join("")}
<p style="margin:20px 0 0"><a href="${esc(cta.href)}" style="display:inline-block;background:#132033;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 18px;border-radius:8px">${esc(cta.label)}</a></p>
</div>
<p style="font-size:12px;color:#687385;margin:16px 4px 0">You're getting this because you're on a PermitDo company account.</p>
</div></body></html>`;
  const text = `${heading}\n\n${paragraphs.join("\n\n")}\n\n${cta.label}: ${cta.href}\n`;
  return { html, text };
}

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function deadlineReminder(p: { address: string; jobId: string; dueOn: string; daysLeft: number }) {
  const when = p.daysLeft > 1 ? `in ${p.daysLeft} days` : p.daysLeft === 1 ? "tomorrow" : p.daysLeft === 0 ? "today" : `${-p.daysLeft} day${p.daysLeft === -1 ? "" : "s"} ago`;
  const subject = p.daysLeft >= 0 ? `Corrections for ${p.address} are due ${when}` : `Corrections for ${p.address} were due ${when}`;
  return {
    subject,
    ...layout(subject, [`The city's response deadline is ${fmt(p.dueOn)}.`, "Review the drafted replies, have the license holder approve them, and resubmit on the city's portal."], { label: "Open the job", href: `${site()}/jobs/${p.jobId}` }),
  };
}

export function teamInvite(p: { companyName: string; inviterEmail: string; token: string }) {
  const subject = `${p.companyName} invited you to PermitDo`;
  return {
    subject,
    ...layout(subject, [`${p.inviterEmail} added you to ${p.companyName}'s PermitDo account, where you can prepare fence and shed permits.`, "The link works for 7 days. Sign in or create an account with this email address to accept."], { label: "Accept the invite", href: `${site()}/invite/${p.token}` }),
  };
}

export function jobUpdate(p: { jobId: string; title: string; heading: string; line: string }) {
  return { subject: `${p.heading}: ${p.title}`, ...layout(p.heading, [p.title, p.line], { label: "Open the job", href: `${site()}/jobs/${p.jobId}` }) };
}

export function newJobAlert(p: { jobId: string; what: "new" | "reply"; title: string; company: string }) {
  const heading = p.what === "new" ? "New job" : "The contractor answered";
  return { subject: `${heading}: ${p.title}`, ...layout(heading, [p.title, p.company], { label: "Open it in admin", href: `${site()}/admin/jobs/${p.jobId}` }) };
}
