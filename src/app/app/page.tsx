"use client";

import Link from "next/link";
import { ArrowRight, CalendarPlus, Video } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Avatar, Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/app/ui";
import { useEvents, useMe } from "@/lib/hooks";
import { daysUntil, formatDay, milestone, occasionEmoji, occasionLabel, possessive, relativeDays } from "@/lib/format";
import type { EventDto } from "@/lib/types";

function bucket(days: number) {
  if (days <= 7) return "This week";
  if (days <= 30) return "This month";
  if (days <= 90) return "Next 3 months";
  return "Later this year";
}

function EventRow({ ev }: { ev: EventDto }) {
  const active = ev.greetings?.find((g) => ["scheduled", "queued", "sending"].includes(g.status));
  const days = ev.nextOccurrenceAt ? daysUntil(ev.nextOccurrenceAt) : 999;
  const urgent = days <= 3 && !active;
  const ms = milestone(ev);
  return (
    <li className={`glass flex flex-col gap-4 rounded-2xl p-4 transition hover:bg-white/[0.06] sm:flex-row sm:items-center sm:p-5 ${urgent ? "border-accent-500/40" : ""}`}>
      <Avatar name={ev.contact?.name ?? "?"} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {occasionEmoji(ev.type)} {possessive(ev.contact?.name ?? "")} {occasionLabel(ev).toLowerCase()}
          {ms ? <span className="text-muted"> · {ms}</span> : null}
        </p>
        <p className="mt-0.5 text-sm text-muted">
          {ev.nextOccurrenceAt ? formatDay(ev.nextOccurrenceAt, ev.contact?.timezone) : "—"} · {ev.contact?.timezone} · <span className="capitalize">{ev.contact?.relationship}</span>
        </p>
      </div>
      <div className="flex items-center gap-3 sm:flex-col sm:items-end">
        <Badge tone={days <= 3 ? "danger" : days <= 14 ? "warning" : "neutral"}>{ev.nextOccurrenceAt ? relativeDays(ev.nextOccurrenceAt) : ""}</Badge>
        {active ? (
          <Link href="/app/greetings" className="inline-flex items-center gap-1 text-sm text-emerald-200 hover:underline">
            Greeting scheduled <ArrowRight className="size-3.5" />
          </Link>
        ) : (
          <Button href={`/app/events/${ev.id}/greet`} size="md">
            <Video className="size-4" /> Record greeting
          </Button>
        )}
      </div>
    </li>
  );
}

export default function UpcomingPage() {
  const { data: me } = useMe();
  const { data: events, isLoading } = useEvents({ withinDays: 366 });

  const groups = new Map<string, EventDto[]>();
  for (const ev of events ?? []) {
    const k = bucket(ev.nextOccurrenceAt ? daysUntil(ev.nextOccurrenceAt) : 999);
    groups.set(k, [...(groups.get(k) ?? []), ev]);
  }

  const stats = [
    { label: "People", value: me?.stats.contacts },
    { label: "Dates tracked", value: me?.stats.events },
    { label: "Scheduled", value: me?.stats.scheduled },
    { label: "Delivered", value: me?.stats.sent },
  ];

  return (
    <>
      <PageHeader
        title={me ? `Hi ${me.name.split(" ")[0]} 👋` : "Upcoming"}
        description="Everyone you care about, in order of who's next."
        action={
          <Button href="/app/people?add=1" variant="secondary">
            <CalendarPlus className="size-4" /> Add a person
          </Button>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="!p-4">
            <p className="text-xs uppercase tracking-wider text-muted">{s.label}</p>
            {/* div, not p: the skeleton is a block element and <div> inside <p> breaks hydration */}
            <div className="mt-1 font-display text-2xl font-bold">{s.value ?? <Skeleton className="h-7 w-10" />}</div>
          </Card>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : !events?.length ? (
        <EmptyState
          icon="🎂"
          title="No dates yet"
          body="Add the people you never want to forget. We'll remind you before each date and deliver your greeting at midnight their time."
          action={<Button href="/app/people?add=1">Add your first person</Button>}
        />
      ) : (
        <div className="space-y-8">
          {["This week", "This month", "Next 3 months", "Later this year"].filter((k) => groups.has(k)).map((k) => (
            <section key={k}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">{k}</h2>
              <ul className="space-y-3">{groups.get(k)!.map((ev) => <EventRow key={ev.id} ev={ev} />)}</ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
