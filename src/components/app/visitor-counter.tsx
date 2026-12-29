"use client";

import * as React from "react";

import { ANALYTICS_SRC, analyticsAllowed, countedUrl } from "@/lib/analytics";
import { rememberSource } from "@/lib/signup-source";

type CountEvent = { type: string; url: string };
type AnalyticsQueue = (...args: unknown[]) => void;

declare global {
  interface Window {
    va?: AnalyticsQueue;
    vaq?: unknown[];
  }
}

let started = false;

/**
 * Remembers which link brought this browser here, and on the live site loads
 * the visitor counter. See src/lib/analytics.ts for what it may send.
 */
export function VisitorCounter() {
  React.useEffect(() => {
    if (started) return;
    started = true;
    try {
      rememberSource(window.location.search, window.localStorage);
      if (
        !analyticsAllowed({
          production: process.env.NODE_ENV === "production",
          hostname: window.location.hostname,
          protocol: window.location.protocol,
          automated: navigator.webdriver === true,
        })
      )
        return;
      window.va = (...args: unknown[]) => {
        (window.vaq = window.vaq ?? []).push(args);
      };
      window.va("beforeSend", (event: CountEvent) => {
        const url = countedUrl(event.url);
        return url ? { ...event, url } : null;
      });
      const script = document.createElement("script");
      script.defer = true;
      script.src = ANALYTICS_SRC;
      document.head.appendChild(script);
    } catch {
      /* never affects the page */
    }
  }, []);
  return null;
}
