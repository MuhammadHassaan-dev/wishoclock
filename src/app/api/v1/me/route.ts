import { route } from "@/server/lib/api";
import { getMe, mePatch, updateMe } from "@/server/services/users";

export const GET = route({}, async ({ auth }) => getMe(auth.user));

export const PATCH = route({ body: mePatch }, async ({ auth, body }) => updateMe(auth.user, body));
