import { noContent, route } from "@/server/lib/api";
import { recordView } from "@/server/services/greetings";

/** Beacon from the public greeting page. Anonymous, rate-limited per IP. */
export const POST = route({ auth: "none", rateLimit: { limit: 30, windowSec: 60 } }, async ({ params }) => {
  await recordView(params.slug);
  return noContent();
});
