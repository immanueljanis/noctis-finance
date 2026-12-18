import { createHash, randomBytes } from "node:crypto";
import { isIPv6 } from "node:net";
import type { Sql } from "./db.ts";

/**
 * Counts one hit of `key` in its fixed window and answers whether the hit is within `limit`. One upsert per hit, so
 * concurrent hits on one key serialize on its row and each counts once. A window that ended starts again at this hit.
 */
export async function hitRateWindow(db: Sql, key: string, limit: number, windowMs: number, now: number): Promise<boolean> {
  const { rows } = await db.query(
    "INSERT INTO rate_windows (key, ends_at, count) VALUES ($1, $2::bigint + $3::bigint, 1) ON CONFLICT (key) DO UPDATE SET " +
      "count = CASE WHEN rate_windows.ends_at <= $2::bigint THEN 1 ELSE rate_windows.count + 1 END, " +
      "ends_at = CASE WHEN rate_windows.ends_at <= $2::bigint THEN $2::bigint + $3::bigint ELSE rate_windows.ends_at END " +
      "RETURNING count",
    [key, now, windowMs],
  );
  return Number((rows[0] as { count: unknown }).count) <= limit;
}

/** Deletes up to 1000 ended windows and returns how many went. */
export async function sweepRateWindows(db: Sql, now: number): Promise<number> {
  const { rows } = await db.query(
    "DELETE FROM rate_windows WHERE key IN (SELECT key FROM rate_windows WHERE ends_at <= $1 LIMIT 1000) RETURNING key",
    [now],
  );
  return rows.length;
}

/**
 * The client address that the reverse proxy (Easypanel's Traefik) appended last to `x-forwarded-for`; a client can
 * only prepend entries. Falls back to `x-real-ip`, then to "local" for a direct local call. This trusts exactly one
 * proxy hop: behind a second proxy (a CDN) every client would share the CDN's address.
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || "local";
}

/** A salt made at start and kept only in memory, so the stored keys never give back an IP, even by brute force. */
const SALT = randomBytes(16);

/**
 * What one rate window counts: an IPv4 address, or the /64 of an IPv6 address, because one home or server usually holds
 * a whole /64 and could otherwise use a new address per request. An IPv4-mapped IPv6 address counts as its IPv4.
 */
export function rateSubject(ip: string): string {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  const bare = ip.split("%")[0].toLowerCase();
  if (!isIPv6(bare)) return ip;
  const [head, tail] = bare.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/** The stored form of an IP: a salted hash of its rate subject, so `rate_windows` holds no address and links no IP to an account. */
export function ipKey(ip: string): string {
  return createHash("sha256").update(SALT).update(rateSubject(ip)).digest("hex").slice(0, 32);
}
