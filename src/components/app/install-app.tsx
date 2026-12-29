"use client";

import { Download, Share, SquarePlus, X } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { APP_NAME } from "@/lib/brand";
import { promptInstall } from "@/lib/pwa/client";
import { usePwa } from "@/lib/pwa/use-pwa";

const ELIGIBLE_KEY = "ep-install-eligible";
const DISMISSED_KEY = "ep-install-dismissed";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}

/** Call after a meaningful action (a finished workout) so the dashboard may offer install once. */
export function markInstallEligible(): void {
  write(ELIGIBLE_KEY, "1");
}

function IosSteps() {
  return (
    <ol className="flex flex-col gap-1.5 text-sm text-muted">
      <li className="flex items-center gap-2">
        <Share className="size-4 shrink-0 text-foreground" aria-hidden="true" />
        Tap Share in Safari&apos;s toolbar.
      </li>
      <li className="flex items-center gap-2">
        <SquarePlus className="size-4 shrink-0 text-foreground" aria-hidden="true" />
        Choose Add to Home Screen, then Add.
      </li>
    </ol>
  );
}

function useInstall() {
  const pwa = usePwa();
  const { success } = useToast();
  const install = React.useCallback(async () => {
    if (await promptInstall()) success(`Installing ${APP_NAME}`, "It will open from your home screen.");
  }, [success]);
  return { ...pwa, install };
}

/** Settings card: install state, the install button or steps, and whether offline use is ready. */
export function InstallSection() {
  const { standalone, canPrompt, ios, offlineReady, install } = useInstall();
  return (
    <Card id="install">
      <CardHeader>
        <CardTitle>Install app</CardTitle>
        <CardDescription>
          {standalone
            ? "You're using the installed app."
            : `Add ${APP_NAME} to your home screen so it opens full screen, like any other app.`}{" "}
          {offlineReady
            ? "Your plan, dashboard and workouts open on this device without a signal."
            : "Offline use starts once the app has finished loading on this device."}
        </CardDescription>
      </CardHeader>
      {standalone ? null : (
        <CardContent>
          {canPrompt ? (
            <Button onClick={() => void install()}>
              <Download aria-hidden="true" />
              Install app
            </Button>
          ) : ios ? (
            <IosSteps />
          ) : (
            <p className="text-sm text-muted">
              Use your browser&apos;s menu and choose Install app or Add to Home screen.
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}

/**
 * Quiet, dismissible offer shown on the dashboard after the first finished
 * workout, only where installing is possible and the app isn't installed.
 */
export function InstallNudge() {
  const { standalone, canPrompt, ios, install } = useInstall();
  const [hidden, setHidden] = React.useState(true);
  React.useEffect(() => {
    const t = setTimeout(() => setHidden(read(ELIGIBLE_KEY) !== "1" || read(DISMISSED_KEY) === "1"), 0);
    return () => clearTimeout(t);
  }, []);
  if (hidden || standalone || !(canPrompt || ios)) return null;
  const dismiss = () => {
    write(DISMISSED_KEY, "1");
    setHidden(true);
  };
  return (
    <aside
      aria-label="Install the app"
      className="flex flex-col gap-3 rounded-xl bg-surface p-4 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm font-semibold">Open your workouts from the home screen</p>
        {canPrompt ? (
          <p className="text-sm text-muted">
            Installing makes it open full screen, and it works without a signal.
          </p>
        ) : (
          <IosSteps />
        )}
      </div>
      <div className="flex items-center gap-2">
        {canPrompt ? (
          <Button size="sm" onClick={() => void install().then(dismiss)}>
            <Download aria-hidden="true" />
            Install
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={dismiss} aria-label="Not now">
          <X aria-hidden="true" />
          Not now
        </Button>
      </div>
    </aside>
  );
}
