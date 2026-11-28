# Wish o'clock — Backend

Modular monolith inside the Next.js app plus one background worker. Everything is TypeScript and shares one schema, one service layer and one set of providers.

```
Browser / future mobile app
        │  REST (JSON)  ─────────────────────────────┐
        ▼                                            │
Next.js (src/app/api/**)  ──►  services  ──►  Postgres (Drizzle)
        │                          │
        │  enqueue                 │  providers: WhatsApp (Meta) · Email (Resend) · Storage (S3/R2) · ffmpeg
        ▼                          ▼
      Redis (BullMQ)  ◄──  Worker (src/worker)  — tick every minute, deliver, transcode, remind
```

## Layout

| Path | What |
|---|---|
| `src/server/db/schema.ts` | Drizzle schema: auth tables + `contacts`, `events`, `greetings`, `assets`, `deliveries`, `reminders`, `opt_outs`, `webhook_events` |
| `src/server/domain/` | Pure logic: time-zone scheduling (tested), labels, limits |
| `src/server/services/` | Use-cases: contacts, events, greetings, uploads/media, dispatch (tick + delivery + reminders), webhooks, opt-outs, credits, users |
| `src/server/providers/` | External systems behind interfaces: `whatsapp.ts`, `email.ts`, `storage.ts`, `video.ts` |
| `src/server/queue/` | BullMQ queues, job names, producers, repeatable schedulers |
| `src/server/lib/` | `env` (zod-validated), `api` (route wrapper), errors, logger, rate limit, phone, ids |
| `src/server/auth/` | Better Auth config + `requireAuth` |
| `src/worker/index.ts` | Worker process (BullMQ consumers) |
| `src/app/api/**` | Route handlers (thin: validate → call service) |
| `src/app/g/[slug]` | Public greeting page (server-rendered, OG tags for WhatsApp previews) |

## Core flow

1. **Contact** is created with a phone/email, relationship and **IANA time zone** (from the city/country picker).
2. **Event** (birthday, anniversary, …) stores month/day; `next_occurrence_at` is materialised as the UTC instant of **00:00 local** in the contact's zone (`SEND_HOUR_LOCAL` configurable).
3. **Upload**: `POST /api/v1/uploads` → presigned PUT → browser uploads straight to S3/R2 → `POST /uploads/:id/complete` → worker transcodes with ffmpeg (H.264 ≤720p, ≤90 s, ≤16 MB for WhatsApp) + thumbnail → `status: ready`.
4. **Greeting**: `POST /api/v1/greetings` binds event + message + asset, computes `scheduled_for`, consumes a video credit on the free plan. One greeting per `(event, occurrence_year)`.
5. **Tick** (every minute, worker): `UPDATE … WHERE status='scheduled' AND scheduled_for <= now() … FOR UPDATE SKIP LOCKED RETURNING id` → enqueue `deliver:<id>` (jobId dedupes).
6. **Deliver**: one `deliveries` row per channel (unique index ⇒ retries never double-send). WhatsApp template with video header + "View greeting" URL button; email with thumbnail + link. Final status `sent` / `partially_sent` / `failed`. Event rolls forward; `auto_repeat` pre-creates next year's greeting.
7. **Webhooks**: Meta posts `sent/delivered/read/failed` → `deliveries` updated (idempotent via `webhook_events`). A reply of `STOP` adds a global opt-out.
8. **Reminders** (every 15 min): senders get emails 7/3/1 days before a date that has no greeting yet.

## Scheduling guarantees

- Exactly-once dispatch: DB row lock + BullMQ `jobId` + unique `(greeting, channel)` delivery rows.
- Crash safety: rows stuck in `queued` for 15 min are returned to `scheduled`.
- DST gaps are shifted forward; Feb 29 falls back to Feb 28 in non-leap years (`leapDayPolicy`).
- Changing a contact's time zone or an event's date moves pending greetings.
- Recipients can't open `/g/<slug>` before the send time.

## API (all under `/api/v1`, JSON, cookie or bearer session)

Envelope: `{ data }` on success, `{ error: { code, message, details } }` on failure, `x-request-id` on every response.

| Method | Path | Notes |
|---|---|---|
| GET/PATCH | `/me` | profile, plan, credits, stats |
| GET | `/meta` | relationships, event types, time zones, limits |
| GET/POST | `/contacts` · GET/PATCH/DELETE `/contacts/:id` | `?q=` search, `limit/offset` |
| GET/POST | `/events` · GET/PATCH/DELETE `/events/:id` | `?contactId=&withinDays=` |
| GET/POST | `/greetings` · GET/PATCH/DELETE `/greetings/:id` · POST `/greetings/:id/cancel` | DELETE = cancel |
| POST | `/uploads` · GET `/uploads/:id` · POST `/uploads/:id/complete` | presigned direct upload |
| POST | `/public/greetings/:slug/view` | view beacon |
| GET/POST | `/public/opt-out?token=` | one-click unsubscribe |
| GET/POST | `/api/webhooks/whatsapp` | Meta verification + events (signature-checked) |
| * | `/api/auth/*` | Better Auth (sign-up, sign-in, Google, session) |
| GET | `/api/health` | DB + Redis checks |

Example:

```bash
# sign up
curl -c c.txt -X POST localhost:3000/api/auth/sign-up/email -H 'content-type: application/json' \
  -d '{"name":"Hassaan","email":"h@example.com","password":"supersecret1"}'

# add a contact in Karachi
curl -b c.txt -X POST localhost:3000/api/v1/contacts -H 'content-type: application/json' \
  -d '{"name":"Sara","phone":"0300 1234567","countryCode":"PK","email":"sara@example.com","relationship":"partner","timezone":"Asia/Karachi"}'

# add her birthday (14 March)
curl -b c.txt -X POST localhost:3000/api/v1/events -H 'content-type: application/json' \
  -d '{"contactId":"<id>","type":"birthday","month":3,"day":14,"year":1996}'

# schedule a text greeting (video: create an upload first and pass assetId)
curl -b c.txt -X POST localhost:3000/api/v1/greetings -H 'content-type: application/json' \
  -d '{"eventId":"<id>","message":"Happy birthday, love!"}'
```

## Running locally

```bash
cp .env.example .env      # then set BETTER_AUTH_SECRET=$(openssl rand -base64 32)
npm run infra:up          # Postgres, Redis, MinIO  (already have Postgres on 5432? run: docker compose up -d redis minio)
npm run storage:init      # creates the bucket + public-read policy for public/*
npm run db:migrate        # applies drizzle/*.sql  (or db:push to sync the schema directly in dev)
npm run dev               # web + API on :3000
npm run worker            # background worker (separate terminal)
npm test                  # scheduling + phone unit tests
```

With `WHATSAPP_PROVIDER=console` and `EMAIL_PROVIDER=console` messages are logged instead of sent.

Quick end-to-end check: add a contact whose time zone is already on the event's date (e.g. a birthday "today" in `Asia/Karachi`) — `sendNowIfToday` schedules it immediately, the worker delivers within a minute, and `/g/<slug>` renders.

### Good to know

- **Non-browser clients** (curl, mobile apps, scripts) must send an `Origin: <APP_URL>` header to Better Auth endpoints; Node's `fetch` sends `Origin: null` and gets a 403. For a native app, add Better Auth's `bearer`/`expo` plugin.
- **`/g/<slug>` for an unknown slug** renders the not-found page but may return HTTP 200: Next.js streams the static shell first and, per its docs, the status stays 200 once streaming has started (a `noindex` meta is injected). Valid slugs are unaffected, and bots receive complete HTML because metadata streaming is disabled for crawlers.
- **BullMQ job ids** must not contain `:`; use `deliverJobId()` from `src/server/queue`.

## WhatsApp setup (production)

1. Meta Business → WhatsApp → create a phone number; copy `WHATSAPP_PHONE_NUMBER_ID`, a permanent system-user `WHATSAPP_ACCESS_TOKEN`, and the app's `WHATSAPP_APP_SECRET`.
2. Create two **Marketing/Utility templates** and get them approved:
   - `greeting_video`: header **Video**, body `🎉 {{1}}, you've received a {{3}} greeting from {{2}}! Tap below to watch it.`, button **Visit website** → `https://yourdomain.com/g/{{1}}`.
   - `greeting_text`: same without the video header.
3. Webhook URL `https://yourdomain.com/api/webhooks/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`.
4. Make processed media publicly fetchable (`STORAGE_PUBLIC_BASE_URL` → CDN/public bucket); Meta downloads the video from that URL.

## Deployment

- **Web**: Vercel (or any Node host). Set all env vars; `NODE_ENV=production` enforces required secrets at boot.
- **Worker**: a long-running Node process (Railway / Render / Fly / ECS): `npm run worker:start`. Scale horizontally; ticks are safe across instances. Needs ffmpeg (bundled via `ffmpeg-static`, or set `FFMPEG_PATH`).
- **DB**: Neon / Supabase / RDS. Use `npm run db:generate` to produce SQL migrations under `drizzle/` and `db:migrate` in CI.
- **Redis**: Upstash (TLS `rediss://`) or Redis Cloud.
- **Storage**: Cloudflare R2 with a custom domain for `STORAGE_PUBLIC_BASE_URL`.

## User dashboard (`/app`)

Client-rendered on top of the REST API (SWR for data), guarded by `src/proxy.ts` (cookie check → `/sign-in?next=…`) and re-validated in `AppShell` with `useSession`.

| Route | Purpose |
|---|---|
| `/sign-in`, `/sign-up` | Better Auth email/password (+ Google when `NEXT_PUBLIC_AUTH_GOOGLE=true`) |
| `/app` | Upcoming dates grouped by urgency, stats, "Record greeting" CTA |
| `/app/people` | Contacts + their dates; add/edit/delete; `?add=1` opens the form |
| `/app/events/[id]/greet` | Record (MediaRecorder) or upload a video → presigned PUT → transcode poll; message; channels; schedule/edit/cancel |
| `/app/greetings` | History with per-channel delivery status (sent/delivered/read/failed), view counts, cancel |
| `/app/settings` | Name, time zone, phone, plan & credits, sign out |

Browser e2e: `npm run e2e` (needs Google Chrome installed; set `E2E_BASE_URL`). It signs up, adds a person and a birthday that is "today" in Karachi, schedules a greeting and checks every page at desktop and phone width.

## Not yet built (next steps)

- Admin area (users, delivery failures, opt-outs, plan changes); for now use `npm run db:studio` + worker logs.
- Stripe billing (plan upgrades, credit packs); schema already has `plan` / `video_credits` / `credit_consumed`.
- Group greetings (multiple contributors → one stitched video).
- AI video generation as another `media` job type.
- HR import (CSV / HRIS) for the Teams plan.
- Integration tests against a Postgres container.
