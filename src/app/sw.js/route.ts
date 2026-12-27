import { serviceWorkerSource } from "@/lib/pwa/sw-source";

/**
 * The service worker, served from the site root so its scope covers the whole
 * app. BUILD_ID is fixed at build time (next.config.ts), so this response is
 * prerendered once per deploy and changes on every deploy.
 */
export function GET(): Response {
  return new Response(serviceWorkerSource(process.env.BUILD_ID ?? "dev"), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
