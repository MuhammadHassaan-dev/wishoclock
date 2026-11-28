import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/server/lib/api";
import { addOptOut, verifyOptOutToken } from "@/server/services/optouts";

const q = z.object({ token: z.string().min(10) });

/** One-click unsubscribe link used in emails (also honoured for List-Unsubscribe). */
async function optOut(token: string) {
  const parsed = verifyOptOutToken(token);
  if (!parsed) {
    return new NextResponse("This opt-out link is invalid or expired.", { status: 400 });
  }
  await addOptOut(parsed.channel, parsed.identifier, "unsubscribe link");
  return new NextResponse(
    `<!doctype html><meta charset="utf-8"><title>Unsubscribed</title>
     <body style="font-family:system-ui;background:#07060f;color:#f4f3ff;display:grid;place-items:center;height:100vh;margin:0">
     <div style="text-align:center"><h1>You're unsubscribed</h1><p>You won't receive further greetings on this ${parsed.channel === "email" ? "email address" : "number"}.</p></div>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

export const GET = route({ auth: "none", query: q, rateLimit: { limit: 20, windowSec: 60 } }, ({ query }) => optOut(query.token));
export const POST = route({ auth: "none", query: q, rateLimit: { limit: 20, windowSec: 60 } }, ({ query }) => optOut(query.token));
