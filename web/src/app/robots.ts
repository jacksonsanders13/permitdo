import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Public marketing pages are indexable; the app, invites and API are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/pricing", "/terms", "/privacy"], disallow: ["/jobs", "/permits", "/plans", "/chats", "/usage", "/settings", "/billing", "/onboarding", "/start", "/api", "/auth", "/reset-password"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
