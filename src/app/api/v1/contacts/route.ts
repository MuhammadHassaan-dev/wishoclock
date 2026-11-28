import { paginationQuery, route } from "@/server/lib/api";
import { contactInput, contactListQuery, createContact, listContacts } from "@/server/services/contacts";

export const GET = route(
  { query: contactListQuery.extend(paginationQuery.shape) },
  async ({ auth, query }) => listContacts(auth.user.id, query.q, query),
);

export const POST = route(
  { body: contactInput, rateLimit: { limit: 60, windowSec: 60 } },
  async ({ auth, body }) => createContact(auth.user.id, body),
);
