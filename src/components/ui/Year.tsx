"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getYear = () => new Date().getFullYear();
// Server snapshot: a stable fallback so SSR/prerender stays deterministic.
const getServerYear = () => 2026;

export function Year() {
  const year = useSyncExternalStore(subscribe, getYear, getServerYear);
  return <>{year}</>;
}
