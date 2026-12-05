/**
 * Where to go after signing in. Only same-site paths are allowed ("/invite/abc", "/permits/123"),
 * never another host ("//evil.com", "https://…", "/\\evil.com"), so a crafted link can't bounce
 * someone off the site after they sign in.
 */
export function safeNext(raw: unknown, fallback = "/permits"): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\") || /[\u0000-\u001f]/.test(s)) return fallback;
  try {
    const u = new URL(s, "https://permitdo.invalid");
    if (u.origin !== "https://permitdo.invalid") return fallback;
    return u.pathname + u.search;
  } catch {
    return fallback;
  }
}
