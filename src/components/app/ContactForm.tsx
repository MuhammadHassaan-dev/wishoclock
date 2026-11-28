"use client";

import { useMemo, useState, type FormEvent } from "react";
import { getCountries, getCountryCallingCode } from "libphonenumber-js/min";
import { Button } from "@/components/ui/Button";
import { ApiError, api, errorMessage } from "@/lib/api-client";
import { browserTimezone } from "@/lib/format";
import { useMeta } from "@/lib/hooks";
import type { ContactDto, Relationship } from "@/lib/types";
import { ErrorBanner, Field, Input, Select, Spinner } from "./ui";

const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

function guessCountry(): string {
  try {
    const loc = new Intl.Locale(navigator.language);
    return loc.region ?? "US";
  } catch {
    return "US";
  }
}

export function ContactForm({ initial, onSaved, onCancel }: { initial?: ContactDto; onSaved: (c: ContactDto) => void; onCancel: () => void }) {
  const { data: meta } = useMeta();
  const [name, setName] = useState(initial?.name ?? "");
  const [relationship, setRelationship] = useState<Relationship>(initial?.relationship ?? "friend");
  const [countryCode, setCountryCode] = useState(initial?.countryCode ?? guessCountry());
  const [phone, setPhone] = useState(initial?.phoneE164 ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [timezone, setTimezone] = useState(initial?.timezone ?? browserTimezone());
  const [city, setCity] = useState(initial?.city ?? "");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const countries = useMemo(
    () =>
      getCountries()
        .map((c) => ({ code: c, name: regionNames?.of(c) ?? c, dial: getCountryCallingCode(c) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      const body = {
        name: name.trim(),
        relationship,
        countryCode,
        phone: phone.trim() || null,
        email: email.trim() || null,
        timezone,
        city: city.trim() || null,
      };
      const saved = initial
        ? await api.patch<ContactDto>(`/api/v1/contacts/${initial.id}`, body)
        : await api.post<ContactDto>("/api/v1/contacts", body);
      onSaved({ ...saved, events: initial?.events ?? [] });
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
      <Field label="Name" error={fieldErrors.name}>
        <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Sara Khan" autoFocus />
      </Field>
      <Field label="Relationship">
        <Select value={relationship} onChange={(e) => setRelationship(e.target.value as Relationship)}>
          {(meta?.relationships ?? [{ value: "friend", label: "Friend" }]).map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-[11rem_1fr]">
        <Field label="Country">
          <Select value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>{c.name} (+{c.dial})</option>
            ))}
          </Select>
        </Field>
        <Field label="WhatsApp number" error={fieldErrors.phone} hint="National or international format">
          <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" autoComplete="off" />
        </Field>
      </div>

      <Field label="Email" error={fieldErrors.email} hint="Add at least a number or an email">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sara@example.com" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Their time zone" error={fieldErrors.timezone} hint="We deliver at 12:00 AM in this zone">
          <Input list="tz-list" value={timezone} onChange={(e) => setTimezone(e.target.value)} required placeholder="Asia/Karachi" />
          <datalist id="tz-list">{(meta?.timezones ?? []).map((tz) => <option key={tz} value={tz} />)}</datalist>
        </Field>
        <Field label="City (optional)">
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Karachi" />
        </Field>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? <Spinner /> : null}{initial ? "Save changes" : "Add person"}</Button>
      </div>
    </form>
  );
}
