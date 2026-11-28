import { route } from "@/server/lib/api";
import { completeUpload } from "@/server/services/uploads";

/** Step 2: tell us the PUT finished; we verify the object and start transcoding. */
export const POST = route({}, async ({ auth, params }) => completeUpload(auth.user.id, params.id));
