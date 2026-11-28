"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";

const HeroScene = dynamic(() => import("./HeroScene"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full animate-pulse-slow rounded-full bg-brand-500/10 blur-3xl" />
  ),
});

export function HeroCanvas() {
  const reduceMotion = useReducedMotion();
  return (
    <div className="relative h-full w-full">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(109,93,252,0.35),transparent_60%)]" />
      <HeroScene animate={!reduceMotion} />
    </div>
  );
}
