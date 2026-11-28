"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/api-client";
import { browserTimezone } from "@/lib/format";
import { ErrorBanner, Field, Input, Spinner } from "./ui";

const googleEnabled = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") && params.get("next")!.startsWith("/app") ? params.get("next")! : "/app";

  const [name, setName] = useState("");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        mode === "sign-up"
          ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
          : await authClient.signIn.email({ email: email.trim(), password });
      if (res.error) {
        setError(res.error.message ?? "Could not sign you in");
        return;
      }
      if (mode === "sign-up") {
        // Best effort: remember the sender's own zone for reminder timing.
        api.patch("/api/v1/me", { timezone: browserTimezone() }).catch(() => undefined);
      }
      router.replace(next);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    await authClient.signIn.social({ provider: "google", callbackURL: next });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      {mode === "sign-up" ? (
        <Field label="Your name" hint="Recipients will see this as the sender">
          <Input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Hassaan" />
        </Field>
      ) : null}
      <Field label="Email">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" />
      </Field>
      <Field label="Password" hint={mode === "sign-up" ? "At least 8 characters" : undefined}>
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} placeholder="••••••••" />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? <Spinner /> : null}
        {mode === "sign-up" ? "Create account" : "Sign in"}
        {!busy ? <ArrowRight className="size-4" /> : null}
      </Button>

      {googleEnabled ? (
        <>
          <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
          <Button type="button" variant="secondary" size="lg" className="w-full" onClick={google}>
            Continue with Google
          </Button>
        </>
      ) : null}

      <p className="pt-2 text-center text-sm text-muted">
        {mode === "sign-up" ? (
          <>Already have an account? <Link href={`/sign-in${next !== "/app" ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-brand-200 hover:underline">Sign in</Link></>
        ) : (
          <>New here? <Link href="/sign-up" className="text-brand-200 hover:underline">Create an account</Link></>
        )}
      </p>
    </form>
  );
}
