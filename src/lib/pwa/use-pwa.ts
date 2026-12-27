"use client";

import * as React from "react";

import { getServerSnapshot, getSnapshot, subscribe, type PwaState } from "./client";

export function usePwa(): PwaState {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
