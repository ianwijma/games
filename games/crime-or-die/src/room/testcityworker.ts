/**
 * For tests: the real `cityworker.ts`, on this page in place of in a worker. It puts itself on `onmessage` when it loads, and that happens once
 * in a process, whichever test file is first. So all of them get it here.
 */
import type { ToWorker } from "./cityworker";

type Serves = (e: { data: ToWorker }) => Promise<void>;
let serves: Serves | null = null;

/** What a worker does with a message. It says what it has to say with the `postMessage` of this page: put your own there first. */
export async function cityWorker(): Promise<Serves> {
  if (serves) return serves;
  const scope = globalThis as unknown as { self?: unknown; onmessage: Serves | null };
  // Node has no `self`, and jsdom does.
  const bare = scope.self === undefined;
  if (bare) scope.self = globalThis;
  await import("./cityworker");
  const own = scope.onmessage;
  if (!own) throw new Error("Somebody else loaded the worker already");
  scope.onmessage = null;
  if (bare) Reflect.deleteProperty(scope, "self");
  serves = own;
  return own;
}
