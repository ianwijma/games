/**
 * The last things that went wrong on this page, for a feedback report. It only listens: every error still goes where it went, and
 * nothing leaves the page before somebody sends a report.
 */
import type { ErrorSeen } from "@games/feedback";

const MOST = 20;
const LONG = 500;
let seen: ErrorSeen[] = [];
let watching = false;

const textOf = (v: unknown): string => {
  if (v instanceof Error) return `${v.name}: ${v.message} ${v.stack?.split("\n")[1]?.trim() ?? ""}`;
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
};
export function noteError(what: ErrorSeen["what"], ...values: unknown[]) {
  const message = values.map(textOf).join(" ").slice(0, LONG);
  // A broken frame says the same sixty times a second.
  if (seen.at(-1)?.message === message) return;
  seen = [...seen, { at: new Date().toISOString(), what, message }].slice(-MOST);
}
export const errorsSeen = (): ErrorSeen[] => seen;

/** Once for a page. */
export function watchErrors() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const { error } = console;
  console.error = (...values: unknown[]) => {
    noteError("console", ...values);
    error.apply(console, values);
  };
  window.addEventListener("error", (e) => noteError("error", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => noteError("rejection", e.reason));
}
