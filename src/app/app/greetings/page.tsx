"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCheck, ExternalLink, Eye, Mail, MessageCircle, Pencil, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/app/Toast";
import { Avatar, Badge, EmptyState, PageHeader, Skeleton } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/api-client";
import { occasionEmoji, occasionLabel, possessive } from "@/lib/format";
import { useGreetings } from "@/lib/hooks";
import type { DeliveryDto, GreetingDto, GreetingStatus } from "@/lib/types";

const tabs: { label: string; status?: GreetingStatus }[] = [
  { label: "All" },
  { label: "Scheduled", status: "scheduled" },
  { label: "Sent", status: "sent" },
  { label: "Cancelled", status: "cancelled" },
];

const statusTone: Record<GreetingStatus, { tone: "neutral" | "info" | "success" | "warning" | "danger"; label: string }> = {
  draft: { tone: "neutral", label: "Draft" },
  scheduled: { tone: "info", label: "Scheduled" },
  queued: { tone: "info", label: "Sending soon" },
  sending: { tone: "info", label: "Sending" },
  sent: { tone: "success", label: "Delivered" },
  partially_sent: { tone: "warning", label: "Partly delivered" },
  failed: { tone: "danger", label: "Failed" },
  cancelled: { tone: "neutral", label: "Cancelled" },
};

function DeliveryChip({ d }: { d: DeliveryDto }) {
  const Icon = d.channel === "whatsapp" ? MessageCircle : Mail;
  const tone = d.status === "failed" ? "danger" : d.status === "skipped" ? "neutral" : d.status === "pending" ? "neutral" : "success";
  const mark = d.status === "read" ? <CheckCheck className="size-3 text-sky-300" /> : d.status === "delivered" ? <CheckCheck className="size-3" /> : d.status === "sent" ? <Check className="size-3" /> : null;
  return (
    <Badge tone={tone} className="capitalize" >
      <Icon className="size-3" /> {d.channel}: {d.status}{mark}
    </Badge>
  );
}

function Row({ g, onCancelled }: { g: GreetingDto; onCancelled: () => void }) {
  const toast = useToast();
  const st = statusTone[g.status];
  const live = ["sent", "partially_sent"].includes(g.status);

  async function cancel() {
    if (!confirm("Cancel this greeting?")) return;
    try {
      await api.post(`/api/v1/greetings/${g.id}/cancel`);
      toast.success("Cancelled");
      onCancelled();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <li className="glass flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:p-5">
      {g.thumbnailUrl ? (
        // Thumbnails come from signed/CDN storage URLs; the image optimizer would need every host allow-listed.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={g.thumbnailUrl} alt="" className="aspect-video w-full rounded-xl object-cover sm:w-40" />
      ) : (
        <div className="grid aspect-video w-full place-items-center rounded-xl bg-white/[0.04] text-3xl sm:w-40">{occasionEmoji(g.event?.type ?? "custom")}</div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Avatar name={g.contact?.name ?? "?"} className="size-7 text-[10px]" />
          <p className="font-medium">{possessive(g.contact?.name ?? "")} {g.event ? occasionLabel(g.event).toLowerCase() : "greeting"} {g.occurrenceYear}</p>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted">{g.status === "scheduled" ? "Arrives" : "Sent"} {g.scheduledForLocal}</p>
        {g.message ? <p className="mt-2 line-clamp-2 text-sm">{g.message}</p> : null}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {g.deliveries?.map((d) => <DeliveryChip key={d.id} d={d} />)}
          {live && g.viewCount > 0 ? <Badge tone="neutral"><Eye className="size-3" /> {g.viewCount} view{g.viewCount === 1 ? "" : "s"}</Badge> : null}
        </div>
        {g.failureReason && g.status !== "cancelled" ? <p className="mt-2 text-xs text-accent-300">{g.failureReason}</p> : null}
      </div>
      <div className="flex shrink-0 flex-row gap-2 sm:flex-col sm:items-end">
        {live ? (
          <a href={g.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-200 hover:underline">Open page <ExternalLink className="size-3.5" /></a>
        ) : null}
        {g.status === "scheduled" || g.status === "draft" ? (
          <>
            <Link href={`/app/events/${g.eventId}/greet`} className="inline-flex items-center gap-1 text-sm text-brand-200 hover:underline"><Pencil className="size-3.5" /> Edit</Link>
            <button type="button" onClick={cancel} className="inline-flex items-center gap-1 text-sm text-muted hover:text-accent-300"><XCircle className="size-3.5" /> Cancel</button>
          </>
        ) : null}
      </div>
    </li>
  );
}

export default function GreetingsPage() {
  const [tab, setTab] = useState(0);
  const { data, isLoading, mutate } = useGreetings({ status: tabs[tab].status });
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader title="Greetings" description="Everything you've scheduled and sent, with delivery status." />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-full border border-border bg-white/[0.03] p-1 sm:inline-flex">
        {tabs.map((t, i) => (
          <button key={t.label} type="button" onClick={() => setTab(i)} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition ${tab === i ? "bg-brand-500/30 text-brand-100" : "text-muted hover:text-foreground"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : !items.length ? (
        <EmptyState icon="💌" title="Nothing here yet" body="Schedule a greeting from the Upcoming page and it will show up here with live delivery status." action={<Button href="/app">Go to upcoming</Button>} />
      ) : (
        <ul className="space-y-3">{items.map((g) => <Row key={g.id} g={g} onCancelled={() => mutate()} />)}</ul>
      )}
    </>
  );
}
