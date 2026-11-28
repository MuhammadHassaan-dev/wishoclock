import { noContent, route } from "@/server/lib/api";
import { deleteEvent, eventPatch, getEvent, updateEvent } from "@/server/services/events";

export const GET = route({}, async ({ auth, params }) => getEvent(auth.user.id, params.id));

export const PATCH = route({ body: eventPatch }, async ({ auth, params, body }) =>
  updateEvent(auth.user.id, params.id, body),
);

export const DELETE = route({}, async ({ auth, params }) => {
  await deleteEvent(auth.user.id, params.id);
  return noContent();
});
