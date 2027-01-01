/**
 * Makes the city in the background, or opens one from a file, so the page stays smooth. For a room, for the small map in the lobby and for
 * the map maker. Who starts it does that by its path: `workers.test.ts` says whether that is right.
 */
import { checkStart, type Level, LevelError, openLevel, START } from "../level/index";
import { generate } from "../map/generate";
import type { Settings } from "../map/settings";
import type { Step } from "../map/types";
import { keepCity } from "./levels";

/** `keep`: makes the city with this map code once more, and keeps its file: see `room/levels.ts`. */
export type Job = { make: Settings } | { open: Blob } | { keep: Settings; code: string };
export type FromWorker =
  | { step: Step; ms: number }
  | { level: Level; ms: number }
  | { kept: boolean }
  | { error: string };

/** Only what this file uses; the DOM types describe a page, not a worker. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Job>) => void) | null;
  postMessage: (m: FromWorker, give?: ArrayBuffer[]) => void;
};

/** The memory behind every list of numbers in here. */
function buffersIn(value: unknown, out: ArrayBuffer[] = []): ArrayBuffer[] {
  if (ArrayBuffer.isView(value)) out.push(value.buffer as ArrayBuffer);
  else if (value && typeof value === "object") {
    for (const part of Object.values(value)) buffersIn(part, out);
  }
  return out;
}

function make(settings: Settings, start: number) {
  for (const step of generate(settings)) {
    const message = { step, ms: performance.now() - start };
    // The biggest part of a map goes over without a copy, or a phone runs out of memory.
    scope.postMessage(message, step.type === "built" ? buffersIn(step.built) : []);
  }
}

async function open(file: Blob, start: number) {
  // Someone can pick a film of a few gigabytes. The first bytes already say that it is no level.
  checkStart(new Uint8Array(await file.slice(0, START).arrayBuffer()));
  const level = await openLevel(new Uint8Array(await file.arrayBuffer()));
  scope.postMessage({ level, ms: performance.now() - start }, buffersIn(level.city));
}

scope.onmessage = async ({ data }) => {
  const start = performance.now();
  try {
    if ("make" in data) make(data.make, start);
    else if ("keep" in data) scope.postMessage({ kept: await keepCity(data.keep, data.code) });
    else await open(data.open, start);
  } catch (error) {
    // Whatever else goes wrong with a file is about reading it, and the browser says that its own way.
    const unread = "open" in data && !(error instanceof LevelError);
    const why = error instanceof Error ? error.message : String(error);
    scope.postMessage({ error: unread ? "This file could not be read." : why });
  }
};
