import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/app/AuthForm";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-bold">Be the first to wish them</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Free to start. 3 video greetings a year, unlimited text greetings.</p>
      <Suspense>
        <AuthForm mode="sign-up" />
      </Suspense>
    </>
  );
}
