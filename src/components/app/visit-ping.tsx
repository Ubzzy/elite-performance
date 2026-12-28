"use client";

import * as React from "react";

import { buildVisit, sendVisit } from "@/lib/visit-ping";

let sent = false;

/**
 * Sends one visit notice per full page load (it lives in the root layout, which
 * stays mounted while moving inside the app). See src/lib/visit-ping.ts.
 */
export function VisitPing() {
  React.useEffect(() => {
    if (sent) return;
    sent = true;
    try {
      const payload = buildVisit({
        production: process.env.NODE_ENV === "production",
        hostname: location.hostname,
        protocol: location.protocol,
        origin: location.origin,
        pathname: location.pathname,
        search: location.search,
        referrer: document.referrer,
        automated: navigator.webdriver === true,
      });
      if (payload) sendVisit(payload);
    } catch {
      /* never affects the page */
    }
  }, []);
  return null;
}
