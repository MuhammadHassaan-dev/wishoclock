# Wish o'clock — wishoclock.com

Be the first to wish them. Schedule personal video greetings for birthdays, anniversaries and work anniversaries; we deliver them on WhatsApp and email at **midnight in the recipient's time zone**.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind v4) — marketing site, public greeting pages, REST API
- **React Three Fiber + Framer Motion** — 3D hero and animations
- **PostgreSQL + Drizzle ORM** — data
- **Redis + BullMQ** — scheduling and delivery worker
- **Better Auth** — email/password + Google sign-in
- **S3-compatible storage + FFmpeg** — direct browser uploads, transcoding, thumbnails
- **WhatsApp Business Cloud API + Resend** — delivery channels

## Quick start

```bash
npm install
cp .env.example .env            # set BETTER_AUTH_SECRET=$(openssl rand -base64 32)
npm run infra:up                # Postgres, Redis, MinIO via Docker
npm run storage:init            # create the media bucket
npm run db:migrate              # apply SQL migrations
npm run dev                     # http://localhost:3000
npm run worker                  # in a second terminal
```

## Scripts

| Script | Purpose |
|---|---|
| `dev` / `build` / `start` | Next.js app |
| `worker` / `worker:start` | Background worker (delivery ticks, video processing, reminders) |
| `test` | Unit tests (time-zone scheduling, phone normalisation) |
| `e2e` | Browser test of the dashboard via your installed Chrome (`E2E_BASE_URL`) |
| `typecheck` / `lint` | Static checks |
| `db:generate` / `db:migrate` / `db:push` / `db:studio` | Drizzle migrations and studio |
| `storage:init` | Create bucket + public-read policy |
| `infra:up` / `infra:down` | Local Docker services |

## Docs

- [docs/BACKEND.md](docs/BACKEND.md) — architecture, data model, delivery pipeline, API reference, WhatsApp setup, deployment.
