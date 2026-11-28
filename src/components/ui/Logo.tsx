import Link from "next/link";
import { siteConfig } from "@/lib/site";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight ${className}`}
      aria-label={`${siteConfig.name} home`}
    >
      <span className="relative grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 shadow-[0_8px_24px_-8px_rgba(109,93,252,0.9)]">
        <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" aria-hidden>
          <path
            d="M4 10h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V10Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path d="M3 7h18v3H3z" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 7v14" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M12 7c-2-3-6-3-5 0s5 0 5 0Zm0 0c2-3 6-3 5 0s-5 0-5 0Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>{siteConfig.name}</span>
    </Link>
  );
}
