"use client";

import { useEffect } from "react";

/** Counts a view once per page load (fire-and-forget). */
export function ViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    const url = `/api/v1/public/greetings/${encodeURIComponent(slug)}/view`;
    if (navigator.sendBeacon) navigator.sendBeacon(url);
    else fetch(url, { method: "POST", keepalive: true }).catch(() => undefined);
  }, [slug]);
  return null;
}
