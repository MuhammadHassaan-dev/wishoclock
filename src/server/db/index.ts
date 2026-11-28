import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/server/lib/env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Transaction;

declare global {
  var __greetingsDb: { sql: ReturnType<typeof postgres>; db: Database } | undefined;
}

function create() {
  const sql = postgres(env().DATABASE_URL, {
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idle_timeout: 20,
    connect_timeout: 10,
    // Required for transaction-mode poolers (PgBouncer, Neon, Supabase pooler).
    prepare: false,
  });
  return { sql, db: drizzle(sql, { schema, casing: "snake_case" }) };
}

// Cached on globalThis so Next.js HMR doesn't leak connection pools in dev.
const instance = globalThis.__greetingsDb ?? create();
if (process.env.NODE_ENV !== "production") globalThis.__greetingsDb = instance;

export const db: Database = instance.db;
export const sqlClient = instance.sql;
export { schema };

export async function closeDb() {
  await instance.sql.end({ timeout: 5 });
}
