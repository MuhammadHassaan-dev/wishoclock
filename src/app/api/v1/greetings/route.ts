import { paginationQuery, route } from "@/server/lib/api";
import { createGreeting, greetingInput, greetingListQuery, listGreetings } from "@/server/services/greetings";

export const GET = route(
  { query: greetingListQuery.extend(paginationQuery.shape) },
  async ({ auth, query }) => listGreetings(auth.user.id, query, query),
);

export const POST = route(
  { body: greetingInput, rateLimit: { limit: 30, windowSec: 60 } },
  async ({ auth, body }) => createGreeting(auth.user, body),
);
