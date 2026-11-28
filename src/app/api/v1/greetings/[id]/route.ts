import { route } from "@/server/lib/api";
import { cancelGreeting, getGreeting, greetingPatch, updateGreeting } from "@/server/services/greetings";

export const GET = route({}, async ({ auth, params }) => getGreeting(auth.user.id, params.id));

export const PATCH = route({ body: greetingPatch }, async ({ auth, params, body }) =>
  updateGreeting(auth.user, params.id, body),
);

/** DELETE = cancel (we keep the row for history and credit accounting). */
export const DELETE = route({}, async ({ auth, params }) => cancelGreeting(auth.user, params.id));
