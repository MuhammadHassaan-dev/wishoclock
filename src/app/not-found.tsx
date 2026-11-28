import type { Metadata } from "next";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main className="container-x flex flex-1 flex-col items-center justify-center py-24 text-center">
      <Logo />
      <p className="mt-10 font-display text-7xl font-extrabold text-gradient">404</p>
      <h1 className="mt-4 font-display text-2xl font-semibold">
        This page is missing
      </h1>
      <p className="mt-2 max-w-sm text-muted">
        The greeting you&apos;re looking for might have expired or the link is wrong.
      </p>
      <Button href="/" className="mt-8">
        Back to home
      </Button>
    </main>
  );
}
