import { route } from "@/server/lib/api";
import { cancelGreeting } from "@/server/services/greetings";

export const POST = route({}, async ({ auth, params }) => cancelGreeting(auth.user, params.id));
