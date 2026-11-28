export type ErrorCode =
  | "bad_request"
  | "validation_error"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "payment_required"
  | "unprocessable"
  | "internal";

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  toJSON() {
    return {
      error: { code: this.code, message: this.message, details: this.details ?? undefined },
    };
  }
}

export const badRequest = (msg: string, details?: unknown) =>
  new AppError(400, "bad_request", msg, details);
export const validationError = (details: unknown) =>
  new AppError(400, "validation_error", "Request failed validation", details);
export const unauthorized = (msg = "Authentication required") =>
  new AppError(401, "unauthorized", msg);
export const paymentRequired = (msg: string) =>
  new AppError(402, "payment_required", msg);
export const forbidden = (msg = "You do not have access to this resource") =>
  new AppError(403, "forbidden", msg);
export const notFound = (what = "Resource") =>
  new AppError(404, "not_found", `${what} not found`);
export const conflict = (msg: string, details?: unknown) =>
  new AppError(409, "conflict", msg, details);
export const unprocessable = (msg: string, details?: unknown) =>
  new AppError(422, "unprocessable", msg, details);
export const rateLimited = (retryAfterSec: number) =>
  new AppError(429, "rate_limited", "Too many requests", { retryAfterSec });

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
