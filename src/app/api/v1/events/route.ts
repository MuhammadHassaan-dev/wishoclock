import { route } from "@/server/lib/api";
import { createEvent, eventInput, eventListQuery, listEvents } from "@/server/services/events";

export const GET = route({ query: eventListQuery }, async ({ auth, query }) => listEvents(auth.user.id, query));

export const POST = route(
  { body: eventInput, rateLimit: { limit: 60, windowSec: 60 } },
  async ({ auth, body }) => createEvent(auth.user.id, body),
);
