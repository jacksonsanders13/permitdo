import type { NextConfig } from "next";

/**
 * Security headers on every response. No framing (clickjacking), no MIME sniffing, a strict referrer,
 * HSTS (browsers only honor it over HTTPS), and no camera/mic/location access. A full script CSP is
 * left out on purpose: Next's inline bootstrap scripts would need per-request nonces.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The blank department forms are read from disk at request time, so ship them with that route.
  outputFileTracingIncludes: {
    "/jobs/*/package/*/application": ["./forms/**/*.pdf"],
    "/fill/*/preview": ["./forms/**/*.pdf"],
    "/fill/*/pdf": ["./forms/**/*.pdf"],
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
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
