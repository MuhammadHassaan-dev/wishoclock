"use client";

import useSWR, { type SWRConfiguration } from "swr";
import { fetcher } from "./api-client";
import type { AssetDto, ContactDto, EventDto, GreetingDto, Me, MetaDto, Paginated } from "./types";

const stable: SWRConfiguration = { revalidateOnFocus: false, dedupingInterval: 60_000 };

export const useMe = () => useSWR<Me>("/api/v1/me", fetcher);

export const useMeta = () => useSWR<MetaDto>("/api/v1/meta", fetcher, { ...stable, dedupingInterval: 3_600_000 });

export const useContacts = (q = "") =>
  useSWR<Paginated<ContactDto>>(`/api/v1/contacts?limit=100${q ? `&q=${encodeURIComponent(q)}` : ""}`, fetcher);

export const useEvents = (params: { withinDays?: number; contactId?: string } = {}) => {
  const qs = new URLSearchParams();
  if (params.withinDays) qs.set("withinDays", String(params.withinDays));
  if (params.contactId) qs.set("contactId", params.contactId);
  const s = qs.toString();
  return useSWR<EventDto[]>(`/api/v1/events${s ? `?${s}` : ""}`, fetcher);
};

export const useEvent = (id: string | null) => useSWR<EventDto>(id ? `/api/v1/events/${id}` : null, fetcher);

export const useGreetings = (params: { status?: string; contactId?: string } = {}) => {
  const qs = new URLSearchParams({ limit: "100" });
  if (params.status) qs.set("status", params.status);
  if (params.contactId) qs.set("contactId", params.contactId);
  return useSWR<Paginated<GreetingDto>>(`/api/v1/greetings?${qs}`, fetcher);
};

export const useAsset = (id: string | null, poll: boolean, onSuccess?: (a: AssetDto) => void) =>
  useSWR<AssetDto>(id ? `/api/v1/uploads/${id}` : null, fetcher, { refreshInterval: poll ? 2000 : 0, onSuccess });
