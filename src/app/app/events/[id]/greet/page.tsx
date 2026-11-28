"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, ExternalLink, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/app/Toast";
import { VideoCapture } from "@/components/app/VideoCapture";
import { Avatar, Badge, Card, ErrorBanner, Field, PageHeader, Skeleton, Spinner, Textarea, Toggle } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/api-client";
import { formatDay, milestone, occasionEmoji, occasionLabel, possessive, relativeDays } from "@/lib/format";
import { useEvent, useGreetings, useMe } from "@/lib/hooks";
import type { EventDto, GreetingDto, Me } from "@/lib/types";

const MAX_CHARS = 1000;
const ACTIVE = ["scheduled", "queued", "sending"];

type Done = { greeting: GreetingDto; wasEdit: boolean; sendsNow: boolean };

function GreetForm({
  ev,
  me,
  existing,
  onDone,
  onCancelled,
}: {
  ev: EventDto & { contact: NonNullable<EventDto["contact"]> };
  me: Me | undefined;
  existing: GreetingDto | null;
  onDone: (d: Done) => void;
  onCancelled: () => void;
}) {
  const toast = useToast();
  const contact = ev.contact;
  const [message, setMessage] = useState(existing?.message ?? "");
  const [assetId, setAssetId] = useState<string | null>(existing?.assetId ?? null);
  const [sendWhatsapp, setSendWhatsapp] = useState(existing?.sendWhatsapp ?? true);
  const [sendEmail, setSendEmail] = useState(existing?.sendEmail ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onAsset = useCallback((a: string | null) => setAssetId(a), []);

  const canWhatsapp = Boolean(contact.phoneE164);
  const canEmail = Boolean(contact.email);
  // Is it already the event's date in the recipient's zone? Then the API sends immediately.
  const todayThere = new Intl.DateTimeFormat("en-US", { timeZone: contact.timezone, month: "numeric", day: "numeric" }).formatToParts(new Date());
  const isTheirDayToday = Number(todayThere.find((p) => p.type === "month")?.value) === ev.month && Number(todayThere.find((p) => p.type === "day")?.value) === ev.day;
  const needsCredit = Boolean(assetId) && !existing?.assetId && me && !me.unlimitedVideo;
  const outOfCredits = needsCredit && (me?.videoCredits ?? 0) <= 0;

  async function schedule() {
    setError(null);
    setBusy(true);
    try {
      const g = existing
        ? await api.patch<GreetingDto>(`/api/v1/greetings/${existing.id}`, { message, assetId, sendWhatsapp, sendEmail })
        : await api.post<GreetingDto>("/api/v1/greetings", { eventId: ev.id, message, assetId, sendWhatsapp, sendEmail });
      const merged: GreetingDto = { ...existing, ...g, url: g.url ?? existing?.url ?? "", scheduledForLocal: g.scheduledForLocal ?? existing?.scheduledForLocal ?? "" };
      const sendsNow = new Date(merged.scheduledFor).getTime() - Date.now() < 120_000;
      toast.success(existing ? "Greeting updated" : "Greeting scheduled");
      onDone({ greeting: merged, wasEdit: Boolean(existing), sendsNow });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!existing || !confirm("Cancel this greeting? Any video credit will be refunded.")) return;
    try {
      await api.post(`/api/v1/greetings/${existing.id}/cancel`);
      toast.success("Greeting cancelled");
      onCancelled();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
      <aside className="space-y-4">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar name={contact.name} />
            <div>
              <p className="font-semibold">{contact.name}</p>
              <p className="text-xs capitalize text-muted">{contact.relationship}</p>
            </div>
          </div>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-start gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-brand-200" /><div><dt className="text-muted">Arrives</dt><dd>{ev.nextOccurrenceAt ? `${formatDay(ev.nextOccurrenceAt, contact.timezone)} · 12:00 AM` : "—"}<br /><span className="text-xs text-muted">{contact.timezone} · {ev.nextOccurrenceAt ? relativeDays(ev.nextOccurrenceAt) : ""}</span></dd></div></div>
            <div className="flex items-start gap-2"><MessageCircle className="mt-0.5 size-4 shrink-0 text-emerald-300" /><div><dt className="text-muted">WhatsApp</dt><dd>{contact.phoneE164 ?? <span className="text-muted">Not added</span>}</dd></div></div>
            <div className="flex items-start gap-2"><Mail className="mt-0.5 size-4 shrink-0 text-brand-200" /><div><dt className="text-muted">Email</dt><dd className="break-all">{contact.email ?? <span className="text-muted">Not added</span>}</dd></div></div>
          </dl>
        </Card>
        {existing ? (
          <Card className="!p-4">
            <div className="flex items-center justify-between gap-2">
              <Badge tone="success">Scheduled</Badge>
              <a href={existing.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-200 hover:underline">Preview link <ExternalLink className="size-3" /></a>
            </div>
            <p className="mt-2 text-xs text-muted">You&apos;re editing the greeting already scheduled for {existing.scheduledForLocal}.</p>
            <button type="button" onClick={cancel} className="mt-3 text-xs font-medium text-accent-300 hover:underline">Cancel this greeting</button>
          </Card>
        ) : null}
      </aside>

      <div className="space-y-6">
        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">1. Your video <span className="text-sm font-normal text-muted">(optional)</span></h2>
          <VideoCapture onAsset={onAsset} initial={existing?.asset ?? null} />
          {me && !me.unlimitedVideo ? (
            <p className="mt-2 text-xs text-muted">
              {outOfCredits ? <span className="text-accent-300">You&apos;ve used your free video greetings this year. Remove the video to send a text greeting, or upgrade to Plus.</span> : `${me.videoCredits} free video greeting${me.videoCredits === 1 ? "" : "s"} left this year.`}
            </p>
          ) : null}
        </section>

        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">2. Your message</h2>
          <Field label="" hint={`${message.length}/${MAX_CHARS}`}>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, MAX_CHARS))} placeholder={`Happy ${occasionLabel(ev).toLowerCase()}, ${contact.name.split(" ")[0]}! …`} rows={5} />
          </Field>
        </section>

        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">3. Deliver via</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle checked={sendWhatsapp && canWhatsapp} onChange={setSendWhatsapp} disabled={!canWhatsapp} label="WhatsApp" description={canWhatsapp ? contact.phoneE164! : "Add a number to enable"} />
            <Toggle checked={sendEmail && canEmail} onChange={setSendEmail} disabled={!canEmail} label="Email" description={canEmail ? contact.email! : "Add an email to enable"} />
          </div>
        </section>

        <ErrorBanner message={error} />
        <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
          <p className="text-xs text-muted sm:mr-auto">
            {isTheirDayToday && !existing
              ? <span className="text-gold-300">It&apos;s already {contact.name.split(" ")[0]}&apos;s day in {contact.timezone} — this will be sent right away.</span>
              : <>Delivered at 12:00 AM in {contact.timezone}. You can edit or cancel until then.</>}
          </p>
          <Button size="lg" onClick={schedule} disabled={busy || outOfCredits || (!message.trim() && !assetId) || (!(sendWhatsapp && canWhatsapp) && !(sendEmail && canEmail))}>
            {busy ? <Spinner /> : null}
            {existing ? "Save changes" : "Schedule greeting"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function GreetPage() {
  const { id } = useParams<{ id: string }>();
  const { data: me, mutate: refreshMe } = useMe();
  const { data: ev, isLoading } = useEvent(id);
  const { data: greetingList, isLoading: loadingGreetings, mutate: refreshGreetings } = useGreetings(ev ? { contactId: ev.contactId } : {});
  const existing = greetingList?.items.find((g) => g.eventId === id && ACTIVE.includes(g.status)) ?? null;
  const [done, setDone] = useState<Done | null>(null);

  if (isLoading || !ev || !ev.contact || loadingGreetings) {
    return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  }
  const contact = ev.contact;
  const ms = milestone(ev);
  const title = `${possessive(contact.name)} ${occasionLabel(ev).toLowerCase()}`;

  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <Card className="text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/20 text-emerald-300"><CheckCircle2 className="size-8" /></div>
          <h1 className="mt-5 font-display text-2xl font-bold">{done.wasEdit ? "Updated" : "Scheduled"} ✨</h1>
          <p className="mt-2 text-muted">
            {contact.name} will receive it at <strong className="text-foreground">{done.greeting.scheduledForLocal}</strong>
            {done.sendsNow ? " — that's right now, since it's already their day." : "."}
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Button href="/app/greetings" variant="secondary">View all greetings</Button>
            <Button href="/app">Back to upcoming</Button>
          </div>
          <p className="mt-6 text-xs text-muted">Greeting link (live once delivered): <a className="text-brand-200 hover:underline" href={done.greeting.url} target="_blank" rel="noreferrer">{done.greeting.url}</a></p>
        </Card>
      </div>
    );
  }

  return (
    <>
      <Link href="/app" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" /> Upcoming</Link>
      <PageHeader title={`${occasionEmoji(ev.type)} ${title}`} description={ms ? `${contact.name} is ${ms}.` : undefined} />
      {/* Keyed on the active greeting so the form re-initialises when one is created/cancelled. */}
      <GreetForm
        key={existing?.id ?? "new"}
        ev={{ ...ev, contact }}
        me={me}
        existing={existing}
        onDone={(d) => {
          setDone(d);
          refreshGreetings();
          refreshMe();
        }}
        onCancelled={() => {
          refreshGreetings();
          refreshMe();
        }}
      />
    </>
  );
}
