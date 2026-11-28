"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/app/Toast";
import { Badge, Card, ErrorBanner, Field, Input, PageHeader, Skeleton, Spinner } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/api-client";
import { signOut } from "@/lib/auth-client";
import { useMe, useMeta } from "@/lib/hooks";
import type { Me } from "@/lib/types";

function ProfileForm({ me, onSaved }: { me: Me; onSaved: () => Promise<unknown> }) {
  const toast = useToast();
  const { data: meta } = useMeta();
  const [name, setName] = useState(me.name);
  const [timezone, setTimezone] = useState(me.timezone);
  const [phone, setPhone] = useState(me.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.patch("/api/v1/me", { name: name.trim(), timezone, phone: phone.trim() || null });
      await onSaved();
      toast.success("Settings saved");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-4 space-y-4">
      <ErrorBanner message={error} />
      <Field label="Your name" hint="Shown to recipients as the sender">
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="Email">
        <Input value={me.email} disabled />
      </Field>
      <Field label="Your time zone" hint="Reminders arrive at 9:00 AM in this zone">
        <Input list="tz-list" value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
        <datalist id="tz-list">{(meta?.timezones ?? []).map((tz) => <option key={tz} value={tz} />)}</datalist>
      </Field>
      <Field label="Your WhatsApp number" hint="International format. Used for test sends and account notices.">
        <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 300 1234567" />
      </Field>
      <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? <Spinner /> : null}Save</Button></div>
    </form>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { data: me, mutate } = useMe();

  if (!me) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-64 max-w-xl" /></div>;

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <h2 className="font-display text-lg font-semibold">Profile</h2>
          {/* Keyed on the saved values so the form re-initialises after a successful save. */}
          <ProfileForm key={`${me.name}|${me.timezone}|${me.phone ?? ""}`} me={me} onSaved={() => mutate()} />
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Plan</h2>
              <Badge tone={me.plan === "free" ? "neutral" : "info"} className="capitalize">{me.plan}</Badge>
            </div>
            <p className="mt-3 text-sm text-muted">
              {me.unlimitedVideo ? "Unlimited video greetings." : <>Unlimited text greetings and <strong className="text-foreground">{me.videoCredits}</strong> video greeting{me.videoCredits === 1 ? "" : "s"} left this year.</>}
            </p>
            {me.plan === "free" ? (
              <div className="mt-4 rounded-xl border border-brand-400/30 bg-brand-500/10 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-gold-300" /> Plus — $29/year</p>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  <li>Unlimited video greetings</li>
                  <li>Premium templates &amp; music</li>
                  <li>Group greetings with friends</li>
                </ul>
                <Button className="mt-4 w-full" disabled>Coming soon</Button>
              </div>
            ) : null}
          </Card>

          <Card>
            <h2 className="font-display text-lg font-semibold">Account</h2>
            <p className="mt-1 text-xs text-muted">Member since {new Date(me.createdAt).toLocaleDateString()}</p>
            <Button variant="secondary" className="mt-4 w-full" onClick={async () => { await signOut(); router.replace("/sign-in"); }}>
              <LogOut className="size-4" /> Sign out
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
