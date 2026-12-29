"use client";

import { Download, RotateCcw, Trash2 } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { toIsoDate } from "@/lib/data/store";
import { exportMeasures } from "@/lib/domain/training";

const CONFIRM_WORD = "DELETE";

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataSection() {
  const store = useStore();
  const { mode, signOut, resetDemo } = useDataStore();
  const toast = useToast();
  const isDemo = mode === "demo";

  const [exporting, setExporting] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [confirmText, setConfirmText] = React.useState("");
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onExport() {
    setExporting(true);
    try {
      const bundle = await store.exportAll();
      downloadJson(
        { ...bundle, measures: exportMeasures(bundle.sessions) },
        `elite-performance-export-${toIsoDate()}.json`,
      );
      toast.success("Export ready", "Your data was downloaded as a JSON file.");
    } catch (err) {
      console.error("Export failed", err);
      toast.error("Couldn't export your data", "Check your connection and try again.");
    } finally {
      setExporting(false);
    }
  }

  function openDialog() {
    setConfirmText("");
    setError(null);
    setDialogOpen(true);
  }

  async function onConfirm() {
    if (!isDemo && confirmText.trim() !== CONFIRM_WORD) {
      setError(`Type ${CONFIRM_WORD} to confirm.`);
      return;
    }
    setWorking(true);
    setError(null);
    try {
      if (isDemo) {
        await resetDemo();
        toast.success("Demo data reset", "Fresh sample data is loaded.");
        setDialogOpen(false);
      } else {
        await store.deleteAllData();
        toast.success("Your data was deleted", "Your account and everything in it are gone.");
        await signOut();
      }
    } catch (err) {
      console.error(isDemo ? "Demo reset failed" : "Delete failed", err);
      setError(
        isDemo
          ? "Couldn't reset the demo data. Try again."
          : "Couldn't delete your data. Nothing was signed out; check your connection and try again.",
      );
    } finally {
      setWorking(false);
    }
  }

  const confirmMatches = confirmText.trim() === CONFIRM_WORD;

  return (
    <Card id="data">
      <CardHeader>
        <CardTitle>Data &amp; privacy</CardTitle>
        <CardDescription>
          {isDemo
            ? "Demo data lives only in this browser and is never sent to a server."
            : "Your data is private to your account. Take a copy or remove it whenever you like. Deleting it also takes back your agreement to storing it."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col divide-y divide-border">
        <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium text-foreground">Export my data</p>
            <p className="text-sm text-muted">
              Profile, plans, workouts, body metrics, nutrition and recovery as JSON. Photo files aren&apos;t
              included.
            </p>
          </div>
          <Button variant="secondary" onClick={onExport} loading={exporting} className="shrink-0">
            <Download aria-hidden="true" />
            Export
          </Button>
        </div>
        <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium text-foreground">
              {isDemo ? "Reset demo data" : "Delete all my data"}
            </p>
            <p className="text-sm text-muted">
              {isDemo
                ? "Replace everything in this browser with a fresh copy of the sample data."
                : "Permanently deletes your account, workouts, photos and everything else. This can't be undone."}
            </p>
          </div>
          <Button variant={isDemo ? "secondary" : "danger"} onClick={openDialog} className="shrink-0">
            {isDemo ? <RotateCcw aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
            {isDemo ? "Reset demo data" : "Delete all my data"}
          </Button>
        </div>
      </CardContent>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!working) setDialogOpen(open);
        }}
        dismissible={!working}
        size="sm"
        title={isDemo ? "Reset demo data?" : "Delete all your data?"}
        description={
          isDemo
            ? "Your changes in the demo will be replaced with fresh sample data."
            : "This permanently deletes your account and all of its data. Export a copy first if you want one."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)} disabled={working}>
              Cancel
            </Button>
            <Button
              variant={isDemo ? "primary" : "danger"}
              onClick={onConfirm}
              loading={working}
              disabled={!isDemo && !confirmMatches}
            >
              {isDemo ? "Reset demo data" : "Delete everything"}
            </Button>
          </>
        }
      >
        {isDemo ? (
          error ? (
            <FieldError>{error}</FieldError>
          ) : null
        ) : (
          <form
            className="flex flex-col gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (confirmMatches && !working) void onConfirm();
            }}
          >
            <Label htmlFor="delete-confirm">
              Type <span className="font-mono font-semibold">{CONFIRM_WORD}</span> to confirm
            </Label>
            <Input
              id="delete-confirm"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby="delete-confirm-hint delete-confirm-error"
              data-autofocus
            />
            <FieldHint id="delete-confirm-hint">You&apos;ll be signed out afterwards.</FieldHint>
            <FieldError id="delete-confirm-error">{error}</FieldError>
          </form>
        )}
      </Dialog>
    </Card>
  );
}
