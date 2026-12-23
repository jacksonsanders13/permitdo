import type { NextConfig } from "next";

/**
 * Security headers on every response. No framing (clickjacking), no MIME sniffing, a strict referrer,
 * HSTS (browsers only honor it over HTTPS), and no camera or location access. The microphone is
 * allowed for this site only (the chat's talk button); embedded frames still can't use it. A full script CSP is
 * left out on purpose: Next's inline bootstrap scripts would need per-request nonces.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The blank department forms are read from disk at request time, so ship them with that route.
  outputFileTracingIncludes: {
    "/permits/*/preview": ["./forms/**/*.pdf"],
    "/permits/*/pdf": ["./forms/**/*.pdf"],
    "/jobs/*/package": ["./forms/**/*.pdf"],
    "/admin/jobs/*/package": ["./forms/**/*.pdf"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Kept out of search engines and shared caches. Not named in robots.txt, which anyone can read.
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
};

export default nextConfig;
