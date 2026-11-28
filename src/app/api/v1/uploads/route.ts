import { route } from "@/server/lib/api";
import { createUpload, uploadInput } from "@/server/services/uploads";

/** Step 1: get a presigned URL, then PUT the file to it directly from the browser. */
export const POST = route(
  { body: uploadInput, rateLimit: { limit: 20, windowSec: 60 } },
  async ({ auth, body }) => createUpload(auth.user.id, body),
);
