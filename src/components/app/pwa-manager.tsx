"use client";

import { usePathname } from "next/navigation";
import * as React from "react";

import { useToast } from "@/components/ui/toast";
import { APP_NAME } from "@/lib/brand";
import { applyUpdate, startPwa } from "@/lib/pwa/client";
import { usePwa } from "@/lib/pwa/use-pwa";

/** Pages where a reload would interrupt the user; the notice waits until they leave. */
function busy(pathname: string | null): boolean {
  return !!pathname && pathname.startsWith("/app/training/workout");
}

/**
 * Registers the service worker and shows "Update available" once a new version
 * is waiting. Nothing reloads until the user taps Reload, and the notice is held
 * back during a workout.
 */
export function PwaManager() {
  const pathname = usePathname();
  const { updateReady } = usePwa();
  const { toast, dismiss } = useToast();
  const shown = React.useRef<number | null>(null);

  React.useEffect(() => {
    startPwa();
  }, []);

  React.useEffect(() => {
    if (!updateReady) return;
    if (busy(pathname)) {
      if (shown.current !== null) {
        dismiss(shown.current);
        shown.current = null;
      }
      return;
    }
    if (shown.current !== null) return;
    shown.current = toast({
      title: "Update available",
      description: `A new version of ${APP_NAME} is ready.`,
      tone: "info",
      duration: 0,
      action: { label: "Reload", onClick: applyUpdate },
    });
  }, [updateReady, pathname, toast, dismiss]);

  return null;
}
