import { connection, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { redis } from "@/server/lib/redis";

export async function GET() {
  await connection(); // always run at request time, never prerender
  const checks: Record<string, "ok" | "fail"> = {};
  try {
    await db.execute(sql`select 1`);
    checks.database = "ok";
  } catch {
    checks.database = "fail";
  }
  try {
    const r = redis();
    if (r.status === "wait") await r.connect();
    await r.ping();
    checks.redis = "ok";
  } catch {
    checks.redis = "fail";
  }
  const healthy = Object.values(checks).every((v) => v === "ok");
  return NextResponse.json({ status: healthy ? "ok" : "degraded", checks, time: new Date().toISOString() }, { status: healthy ? 200 : 503 });
}
