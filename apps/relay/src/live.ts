/**
 * The "live file" tells a relay whether its version is the one new rooms go to. The deployment
 * rewrites it at a release while the process keeps running:
 *
 *   { "live": "0.2.5", "draining": { "0.2.4": "2026-12-03T21:40:00Z" } }
 *
 * A relay drains only when `draining` lists its version. A version that is neither `live` nor
 * listed serves normally: the deployment starts the new relay first and moves `live` afterwards,
 * and deletes a relay once its time is over.
 */

export const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/;

export type DrainDecision =
  /** This version is live, or not mentioned in the file (a new relay before the pointer moves): no drain. */
  | { kind: "live" }
  /** Drain until `at` (epoch ms). `at <= now` means the hour is over: close everything. */
  | { kind: "drain"; at: number }
  /** The file cannot be used; change nothing. */
  | { kind: "invalid"; reason: string };

/** Pure: turns the text of the live file into what this relay should do. */
export function decideDrain(text: string, version: string, now: number): DrainDecision {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { kind: "invalid", reason: "not valid JSON" };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return { kind: "invalid", reason: "expected a JSON object" };
  }
  const { live, draining } = data as { live?: unknown; draining?: unknown };
  if (typeof live !== "string" || live === "") {
    return { kind: "invalid", reason: 'missing string field "live"' };
  }
  if (
    draining !== undefined &&
    (typeof draining !== "object" || draining === null || Array.isArray(draining))
  ) {
    return { kind: "invalid", reason: '"draining" must be an object' };
  }
  if (live === version) return { kind: "live" };
  const entry = Object.hasOwn(draining ?? {}, version)
    ? (draining as Record<string, unknown>)[version]
    : undefined;
  // Not mentioned: serve normally. A new relay starts before the `live` pointer moves to it, and
  // the deployment deletes old relays once their time is over, so "unlisted and old" never occurs.
  if (entry === undefined) return { kind: "live" };
  const at = typeof entry === "string" ? Date.parse(entry) : Number.NaN;
  if (Number.isNaN(at)) {
    return { kind: "invalid", reason: `"draining.${version}" is not a valid date` };
  }
  return { kind: "drain", at };
}
