import type { NextConfig } from "next";

// One id per build: the service worker embeds it so each deploy installs as an update.
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString(36)).slice(0, 12);

/**
 * Content-Security-Policy, sent as Report-Only for now: the browser reports
 * what it would block (in the console) but blocks nothing, so sign-in, photos,
 * offline and the theme script keep working while the policy is checked.
 * See docs/SECURITY.md for what enforcing it takes.
 */
function contentSecurityPolicy(): string {
  // The Supabase project's origin comes from the build's environment, never the repo.
  let supabase = "";
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (url) supabase = new URL(url).origin;
  } catch {
    supabase = "";
  }
  const realtime = supabase ? supabase.replace(/^https:/, "wss:") : "";
  const list = (...xs: string[]) => xs.filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    // Next.js streams its page data in inline scripts, and the theme script runs
    // before paint; both need 'unsafe-inline' until nonces are added.
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    list("img-src 'self' data: blob:", supabase),
    "font-src 'self'",
    // The visitor counter's script and requests use this site's own address (src/lib/analytics.ts).
    list("connect-src 'self'", supabase, realtime),
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const nextConfig: NextConfig = {
  env: { BUILD_ID, NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  // Baseline security headers for every route, and the Report-Only CSP above.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          // Development needs eval for fast refresh, so the policy is only sent by production builds.
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy() }]
            : []),
        ],
      },
      {
        // Browsers must always fetch the newest worker so updates are found.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
