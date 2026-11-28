import type {
  Channel,
  DeliveryStatus,
  EventType,
  GreetingStatus,
  Plan,
  Relationship,
} from "@/server/db/schema";

export type { Channel, DeliveryStatus, EventType, GreetingStatus, Plan, Relationship };

export type Me = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  plan: Plan;
  timezone: string;
  phone: string | null;
  videoCredits: number | null;
  unlimitedVideo: boolean;
  createdAt: string;
  stats: { contacts: number; events: number; scheduled: number; sent: number };
};

export type EventDto = {
  id: string;
  contactId: string;
  type: EventType;
  customLabel: string | null;
  month: number;
  day: number;
  year: number | null;
  recurring: boolean;
  autoRepeat: boolean;
  remindersEnabled: boolean;
  nextOccurrenceAt: string | null;
  nextOccurrenceYear: number | null;
  contact?: ContactSummary;
  greetings?: { id: string; status: GreetingStatus; scheduledFor: string; occurrenceYear: number; slug: string }[];
};

export type ContactSummary = {
  id: string;
  name: string;
  relationship: Relationship;
  timezone: string;
  phoneE164: string | null;
  email: string | null;
};

export type ContactDto = ContactSummary & {
  countryCode: string | null;
  city: string | null;
  notes: string | null;
  whatsappOptedOut: boolean;
  emailOptedOut: boolean;
  createdAt: string;
  events: EventDto[];
};

export type AssetDto = {
  id: string;
  status: "pending_upload" | "uploaded" | "processing" | "ready" | "failed";
  durationSec: number | null;
  width: number | null;
  height: number | null;
  error: string | null;
  playbackUrl: string | null;
  thumbnailUrl: string | null;
};

export type DeliveryDto = {
  id: string;
  channel: Channel;
  status: DeliveryStatus;
  recipient: string;
  error: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
};

export type GreetingDto = {
  id: string;
  slug: string;
  url: string;
  status: GreetingStatus;
  message: string;
  senderName: string;
  sendWhatsapp: boolean;
  sendEmail: boolean;
  occurrenceYear: number;
  scheduledFor: string;
  scheduledForLocal: string;
  timezone: string;
  sentAt: string | null;
  viewCount: number;
  failureReason: string | null;
  eventId: string;
  contactId: string;
  assetId: string | null;
  playbackUrl: string | null;
  thumbnailUrl: string | null;
  contact?: ContactSummary;
  event?: EventDto;
  asset?: AssetDto | null;
  deliveries?: DeliveryDto[];
};

export type Paginated<T> = { items: T[]; total: number; limit: number; offset: number };

export type MetaDto = {
  relationships: { value: Relationship; label: string }[];
  eventTypes: { value: EventType; label: string; emoji: string }[];
  timezones: string[];
  limits: { maxUploadBytes: number; maxVideoDurationSec: number; maxMessageChars: number; allowedVideoMime: string[] };
};

export type UploadTicket = {
  assetId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
};
