/** Makes the city in the background, so the page stays smooth and a run can be stopped. */
import { generate, type Settings, type Step } from "../map/index";

export type FromWorker = { step: Step; ms: number } | { error: string };

/** Only what this file uses; the DOM types describe a page, not a worker. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Settings>) => void) | null;
  postMessage: (m: FromWorker) => void;
};

scope.onmessage = (e) => {
  const start = performance.now();
  try {
    for (const step of generate(e.data)) scope.postMessage({ step, ms: performance.now() - start });
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
