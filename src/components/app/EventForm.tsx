"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, api, errorMessage } from "@/lib/api-client";
import { MONTHS } from "@/lib/format";
import { useMeta } from "@/lib/hooks";
import type { EventDto, EventType } from "@/lib/types";
import { ErrorBanner, Field, Input, Select, Spinner, Toggle } from "./ui";

const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function EventForm({ contactId, initial, onSaved, onCancel }: { contactId: string; initial?: EventDto; onSaved: (e: EventDto) => void; onCancel: () => void }) {
  const { data: meta } = useMeta();
  const [type, setType] = useState<EventType>(initial?.type ?? "birthday");
  const [customLabel, setCustomLabel] = useState(initial?.customLabel ?? "");
  const [month, setMonth] = useState(initial?.month ?? new Date().getMonth() + 1);
  const [day, setDay] = useState(initial?.day ?? new Date().getDate());
  const [year, setYear] = useState<string>(initial?.year ? String(initial.year) : "");
  const [remindersEnabled, setReminders] = useState(initial?.remindersEnabled ?? true);
  const [autoRepeat, setAutoRepeat] = useState(initial?.autoRepeat ?? false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const maxDay = daysInMonth[month - 1];
  const thisYear = new Date().getFullYear();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      const body = {
        type,
        customLabel: type === "custom" ? customLabel.trim() : null,
        month,
        day: Math.min(day, maxDay),
        year: year ? Number(year) : null,
        remindersEnabled,
        autoRepeat,
      };
      const saved = initial
        ? await api.patch<EventDto>(`/api/v1/events/${initial.id}`, body)
        : await api.post<EventDto>("/api/v1/events", { contactId, ...body });
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error && !Object.keys(fieldErrors).length ? error : null} />
      <Field label="Occasion">
        <div className="grid grid-cols-3 gap-2">
          {(meta?.eventTypes ?? []).map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setType(t.value)}
              className={`rounded-xl border px-2 py-2.5 text-center text-xs font-medium transition sm:text-sm ${type === t.value ? "border-brand-400 bg-brand-500/20 text-brand-100" : "border-border bg-white/[0.03] text-muted hover:bg-white/[0.06]"}`}
            >
              <span className="mr-1" aria-hidden>{t.emoji}</span>{t.label}
            </button>
          ))}
        </div>
      </Field>
      {type === "custom" ? (
        <Field label="What is it?" error={fieldErrors.customLabel}>
          <Input value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} required placeholder="First date" />
        </Field>
      ) : null}

      <div className="grid grid-cols-[1fr_5rem_6rem] gap-3">
        <Field label="Month">
          <Select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Day" error={fieldErrors.day}>
          <Select value={Math.min(day, maxDay)} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Year" hint="optional">
          <Input type="number" inputMode="numeric" min={1900} max={thisYear} value={year} onChange={(e) => setYear(e.target.value)} placeholder="1996" />
        </Field>
      </div>

      <Toggle checked={remindersEnabled} onChange={setReminders} label="Remind me" description="Email me 7, 3 and 1 day before" />
      <Toggle checked={autoRepeat} onChange={setAutoRepeat} label="Repeat my greeting every year" description="Resend the saved video and message automatically if I don't record a new one" />

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? <Spinner /> : null}{initial ? "Save" : "Add date"}</Button>
      </div>
    </form>
  );
}
