import { route } from "@/server/lib/api";
import { getOwnedAsset, withUrls } from "@/server/services/uploads";

/** Poll this until `status === "ready"`. */
export const GET = route({}, async ({ auth, params }) => withUrls(await getOwnedAsset(auth.user.id, params.id)));
