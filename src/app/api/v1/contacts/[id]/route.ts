import { noContent, route } from "@/server/lib/api";
import { contactPatch, deleteContact, getContact, updateContact } from "@/server/services/contacts";

export const GET = route({}, async ({ auth, params }) => getContact(auth.user.id, params.id));

export const PATCH = route({ body: contactPatch }, async ({ auth, params, body }) =>
  updateContact(auth.user.id, params.id, body),
);

export const DELETE = route({}, async ({ auth, params }) => {
  await deleteContact(auth.user.id, params.id);
  return noContent();
});
