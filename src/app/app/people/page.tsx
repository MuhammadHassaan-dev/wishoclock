"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarPlus, Mail, MessageCircle, Pencil, Plus, Trash2, Video } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ContactForm } from "@/components/app/ContactForm";
import { EventForm } from "@/components/app/EventForm";
import { Modal } from "@/components/app/Modal";
import { useToast } from "@/components/app/Toast";
import { Avatar, Badge, EmptyState, Input, PageHeader, Skeleton } from "@/components/app/ui";
import { api, errorMessage } from "@/lib/api-client";
import { MONTHS, occasionEmoji, occasionLabel } from "@/lib/format";
import { useContacts } from "@/lib/hooks";
import type { ContactDto, EventDto } from "@/lib/types";

type ModalState =
  | { kind: "none" }
  | { kind: "contact"; contact?: ContactDto }
  | { kind: "event"; contact: ContactDto; event?: EventDto };

function PeopleInner() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [q, setQ] = useState("");
  const { data, isLoading, mutate } = useContacts(q);
  // `?add=1` (from the Upcoming page / emails) opens the form immediately.
  const [modal, setModal] = useState<ModalState>(() => (params.get("add") === "1" ? { kind: "contact" } : { kind: "none" }));
  const close = useCallback(() => setModal({ kind: "none" }), []);

  useEffect(() => {
    if (params.get("add") === "1") router.replace("/app/people");
  }, [params, router]);

  async function removeContact(c: ContactDto) {
    if (!confirm(`Remove ${c.name}? Scheduled greetings for them will be cancelled.`)) return;
    try {
      await api.del(`/api/v1/contacts/${c.id}`);
      toast.success(`${c.name} removed`);
      mutate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function removeEvent(ev: EventDto) {
    if (!confirm(`Delete this ${occasionLabel(ev).toLowerCase()}?`)) return;
    try {
      await api.del(`/api/v1/events/${ev.id}`);
      toast.success("Date removed");
      mutate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const contacts = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="People"
        description="The people you never want to forget, and their special dates."
        action={<Button onClick={() => setModal({ kind: "contact" })}><Plus className="size-4" /> Add person</Button>}
      />

      <div className="mb-5 max-w-sm">
        <Input placeholder="Search by name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}</div>
      ) : !contacts.length ? (
        <EmptyState
          icon="👤"
          title={q ? "No one matches that search" : "Add your first person"}
          body={q ? undefined : "Their WhatsApp number or email, where they live, and the dates that matter."}
          action={q ? undefined : <Button onClick={() => setModal({ kind: "contact" })}>Add person</Button>}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {contacts.map((c) => (
            <li key={c.id} className="glass flex flex-col rounded-2xl p-5">
              <div className="flex items-start gap-3">
                <Avatar name={c.name} className="size-11 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="text-xs text-muted"><span className="capitalize">{c.relationship}</span> · {c.timezone}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {c.phoneE164 ? <Badge tone={c.whatsappOptedOut ? "danger" : "success"}><MessageCircle className="size-3" />{c.whatsappOptedOut ? "Opted out" : c.phoneE164}</Badge> : null}
                    {c.email ? <Badge tone={c.emailOptedOut ? "danger" : "info"}><Mail className="size-3" />{c.emailOptedOut ? "Opted out" : c.email}</Badge> : null}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" aria-label="Edit" onClick={() => setModal({ kind: "contact", contact: c })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-foreground"><Pencil className="size-4" /></button>
                  <button type="button" aria-label="Remove" onClick={() => removeContact(c)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-accent-500/20 hover:text-accent-300"><Trash2 className="size-4" /></button>
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {c.events.map((ev) => (
                  <li key={ev.id} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2 text-sm">
                    <span aria-hidden>{occasionEmoji(ev.type)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {occasionLabel(ev)} · {ev.day} {MONTHS[ev.month - 1].slice(0, 3)}{ev.year ? ` ${ev.year}` : ""}
                    </span>
                    <Link href={`/app/events/${ev.id}/greet`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-200 hover:underline"><Video className="size-3.5" /> Greet</Link>
                    <button type="button" aria-label="Edit date" onClick={() => setModal({ kind: "event", contact: c, event: ev })} className="text-muted hover:text-foreground"><Pencil className="size-3.5" /></button>
                    <button type="button" aria-label="Delete date" onClick={() => removeEvent(ev)} className="text-muted hover:text-accent-300"><Trash2 className="size-3.5" /></button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => setModal({ kind: "event", contact: c })} className="mt-3 inline-flex items-center gap-1.5 self-start text-sm font-medium text-brand-200 hover:underline">
                <CalendarPlus className="size-4" /> Add a date
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={modal.kind === "contact"} onClose={close} title={modal.kind === "contact" && modal.contact ? `Edit ${modal.contact.name}` : "Add a person"} description="We deliver at 12:00 AM in their time zone.">
        {modal.kind === "contact" ? (
          <ContactForm
            initial={modal.contact}
            onCancel={close}
            onSaved={(c) => {
              toast.success(modal.contact ? "Saved" : `${c.name} added`);
              mutate();
              setModal(modal.contact ? { kind: "none" } : { kind: "event", contact: c });
            }}
          />
        ) : null}
      </Modal>

      <Modal open={modal.kind === "event"} onClose={close} title={modal.kind === "event" && modal.event ? "Edit date" : `Add a date for ${modal.kind === "event" ? modal.contact.name : ""}`}>
        {modal.kind === "event" ? (
          <EventForm
            contactId={modal.contact.id}
            initial={modal.event}
            onCancel={close}
            onSaved={() => {
              toast.success(modal.event ? "Saved" : "Date added — we'll remind you");
              mutate();
              close();
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}

export default function PeoplePage() {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <PeopleInner />
    </Suspense>
  );
}
