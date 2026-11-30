import type { Instrumentation } from "next";

/**
 * Server errors: one JSON line in the host's logs (Vercel → Logs, filter "server_error"), and,
 * if ALERT_WEBHOOK_URL is set (a Slack or Discord incoming webhook), a short alert there too.
 * No request bodies, cookies or query strings are sent; invite tokens are cut from paths.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const message = err instanceof Error ? err.message : String(err);
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  const path = request.path.split("?")[0].replace(/^\/invite\/[^/]+/, "/invite/[token]");
  const entry = { event: "server_error", message: message.slice(0, 500), digest, method: request.method, path, route: context.routePath, kind: context.routerKind, type: context.routeType };
  console.error(JSON.stringify(entry));

  const hook = process.env.ALERT_WEBHOOK_URL;
  if (!hook) return;
  const text = `PermitDo server error on ${entry.method} ${entry.route ?? path}: ${entry.message.slice(0, 200)}${digest ? ` (digest ${digest})` : ""}`;
  try {
    await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(3000) });
  } catch {
    // never let alerting break the request
  }
};
