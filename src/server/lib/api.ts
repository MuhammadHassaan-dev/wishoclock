import { NextResponse, type NextRequest } from "next/server";
import { ZodError, z, type ZodType } from "zod";
import { getAuth, type AuthContext } from "@/server/auth/session";
import { AppError, isAppError, unauthorized, validationError } from "./errors";
import { newRequestId } from "./ids";
import { logger, type Logger } from "./logger";
import { enforceRateLimit, type RateLimitRule } from "./ratelimit";

type AuthMode = "required" | "optional" | "none";

export type RouteContext<B, Q, A extends AuthMode> = {
  req: NextRequest;
  params: Record<string, string>;
  body: B;
  query: Q;
  auth: A extends "required" ? AuthContext : AuthContext | null;
  requestId: string;
  log: Logger;
  ip: string;
};

type RouteOptions<B, Q, A extends AuthMode> = {
  auth?: A;
  body?: ZodType<B>;
  query?: ZodType<Q>;
  /** Per-user (or per-IP when anonymous) limit for this endpoint. */
  rateLimit?: RateLimitRule & { name?: string };
};

type NextHandlerCtx = { params: Promise<Record<string, string | string[]>> };

export function clientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

function errorResponse(err: unknown, requestId: string, log: Logger) {
  if (isAppError(err)) {
    if (err.status >= 500) log.error({ err }, err.message);
    const res = NextResponse.json(err.toJSON(), { status: err.status });
    if (err.code === "rate_limited") {
      const retry = (err.details as { retryAfterSec?: number } | undefined)?.retryAfterSec;
      if (retry) res.headers.set("Retry-After", String(retry));
    }
    res.headers.set("x-request-id", requestId);
    return res;
  }
  if (err instanceof ZodError) {
    return errorResponse(validationError(formatZod(err)), requestId, log);
  }
  log.error({ err }, "unhandled error");
  const res = NextResponse.json(
    { error: { code: "internal", message: "Something went wrong", requestId } },
    { status: 500 },
  );
  res.headers.set("x-request-id", requestId);
  return res;
}

export function formatZod(err: ZodError) {
  return err.issues.map((i) => ({ path: i.path.join("."), message: i.message, code: i.code }));
}

/**
 * Wraps a Next.js route handler with: request id, structured logging, auth,
 * zod validation of body/query, rate limiting and a consistent JSON envelope
 * (`{ data }` on success, `{ error: { code, message, details } }` on failure).
 */
export function route<B = undefined, Q = undefined, A extends AuthMode = "required">(
  opts: RouteOptions<B, Q, A>,
  fn: (ctx: RouteContext<B, Q, A>) => Promise<unknown>,
) {
  const authMode: AuthMode = opts.auth ?? "required";

  return async (req: NextRequest, nextCtx: NextHandlerCtx): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? newRequestId();
    const log = logger.child({ requestId, method: req.method, path: req.nextUrl.pathname });
    const started = Date.now();

    try {
      const rawParams = await nextCtx.params;
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawParams ?? {})) params[k] = Array.isArray(v) ? v[0] : v;

      let auth: AuthContext | null = null;
      if (authMode !== "none") {
        auth = await getAuth(req.headers);
        if (!auth && authMode === "required") throw unauthorized();
      }

      const ip = clientIp(req);
      if (opts.rateLimit) {
        const subject = auth ? `u:${auth.user.id}` : `ip:${ip}`;
        const name = opts.rateLimit.name ?? req.nextUrl.pathname;
        await enforceRateLimit(`${name}:${subject}`, opts.rateLimit);
      }

      let body = undefined as B;
      if (opts.body) {
        const raw = await req.json().catch(() => {
          throw new AppError(400, "bad_request", "Body must be valid JSON");
        });
        body = opts.body.parse(raw);
      }

      let query = undefined as Q;
      if (opts.query) {
        const obj: Record<string, string> = {};
        req.nextUrl.searchParams.forEach((v, k) => (obj[k] = v));
        query = opts.query.parse(obj);
      }

      const result = await fn({
        req,
        params,
        body,
        query,
        auth: auth as RouteContext<B, Q, A>["auth"],
        requestId,
        log,
        ip,
      });

      const res =
        result instanceof Response
          ? result
          : NextResponse.json({ data: result ?? null }, { status: req.method === "POST" ? 201 : 200 });
      res.headers.set("x-request-id", requestId);
      log.info({ status: res.status, ms: Date.now() - started }, "request");
      return res;
    } catch (err) {
      const res = errorResponse(err, requestId, log);
      log.info({ status: res.status, ms: Date.now() - started }, "request");
      return res;
    }
  };
}

export const ok = (data: unknown, init?: ResponseInit) => NextResponse.json({ data }, init);
export const noContent = () => new Response(null, { status: 204 });

/* Shared query schemas */
export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type Pagination = z.infer<typeof paginationQuery>;
