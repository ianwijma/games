/** Makes the city in the background, so the page stays smooth and a run can be stopped. */
import { generate, type Settings, type Step } from "../map/index";

export type FromWorker = { step: Step; ms: number } | { error: string };

/** Only what this file uses; the DOM types describe a page, not a worker. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Settings>) => void) | null;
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

scope.onmessage = (e) => {
  const start = performance.now();
  try {
    for (const step of generate(e.data)) {
      const message = { step, ms: performance.now() - start };
      // The biggest part of a map goes over without a copy, or a phone runs out of memory.
      scope.postMessage(message, step.type === "built" ? buffersIn(step.built) : []);
    }
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
