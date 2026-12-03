/**
 * The "live file" tells a relay whether its version is the one new rooms go to. The deployment
 * rewrites it at a release while the process keeps running:
 *
 *   { "live": "0.2.5", "draining": { "0.2.4": "2026-12-03T21:40:00Z" } }
 *
 * A relay drains when `draining` lists its version. A version that is neither `live` nor listed
 * is "unlisted": a process that was never told to drain serves normally (the deployment starts the
 * new relay first and moves `live` afterwards). One that has drained stays drained, because the
 * entry is dropped in the same commit that deletes the relay; only `live` lifts a drain.
 */

export const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/;

export type DrainDecision =
  /** The file names this version as live. */
  | { kind: "live" }
  /**
   * Not mentioned: a new relay before the pointer moves to it, or an old one whose entry was just
   * removed. The caller tells them apart: a process that has drained stays drained.
   */
  | { kind: "unlisted" }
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
  if (entry === undefined) return { kind: "unlisted" };
  const at = typeof entry === "string" ? Date.parse(entry) : Number.NaN;
  if (Number.isNaN(at)) {
    return { kind: "invalid", reason: `"draining.${version}" is not a valid date` };
  }
  return { kind: "drain", at };
}
