export type ErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "CHAIN_REJECTED"
  | "UPSTREAM_ERROR"
  | "BUSY"
  | "CONFIG_MISSING"
  | "INTERNAL";

export const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  CHAIN_REJECTED: 422,
  UPSTREAM_ERROR: 502,
  BUSY: 503,
  CONFIG_MISSING: 500,
  INTERNAL: 500,
} as const satisfies Record<ErrorCode, number>;

/** An expected failure with a documented status. Its message is safe to show to the user. */
export class AppError extends Error {
  code: ErrorCode;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AppError";
    this.code = code;
  }
}

/**
 * Maps any thrown value to the error body `{ error: { code, message } }` with `Cache-Control: no-store`.
 * An unknown error logs its name only and answers a fixed INTERNAL message, so no internal detail reaches the client.
 */
export function toResponse(err: unknown): Response {
  const known = err instanceof AppError ? err : undefined;
  if (!known) console.error("Unhandled error", err instanceof Error ? err.name : typeof err);
  const error = known ? { code: known.code, message: known.message } : { code: "INTERNAL", message: "Internal error" };
  return Response.json({ error }, { status: STATUS[known?.code ?? "INTERNAL"], headers: { "cache-control": "no-store" } });
}

/**
 * Reads a JSON object body of at most `maxBytes`, chunk by chunk, so a large body never sits in memory whole.
 * A declared or actual size over the limit gives INVALID_INPUT "Body is too large"; a body that is not a JSON object
 * gives INVALID_INPUT "Body must be a JSON object".
 */
export async function readJsonObject(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  if (Number(req.headers.get("content-length")) > maxBytes) throw new AppError("INVALID_INPUT", "Body is too large");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  for (;;) {
    const chunk = reader ? await reader.read() : { done: true as const, value: undefined };
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > maxBytes) {
      await reader?.cancel();
      throw new AppError("INVALID_INPUT", "Body is too large");
    }
    chunks.push(chunk.value);
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    body = undefined;
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw new AppError("INVALID_INPUT", "Body must be a JSON object");
  return body as Record<string, unknown>;
}
