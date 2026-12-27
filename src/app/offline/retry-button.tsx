"use client";

import { RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export function RetryButton() {
  return (
    <Button variant="ghost" onClick={() => window.location.reload()}>
      <RotateCw aria-hidden="true" />
      Try again
    </Button>
  );
}
