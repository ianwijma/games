/** Makes the city of a sketch in the background, so the page stays smooth. */
import type { Settings, Step } from "../map/index";
import {
  generateSketch,
  type Sketch,
  type SketchOptions,
  type SketchReport,
} from "../sketch/index";

export interface Order {
  sketch: Sketch;
  settings: Settings;
  options: SketchOptions;
}
export type FromSketchWorker =
  | { step: Step }
  | { report: SketchReport; ms: number }
  | { error: string };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Order>) => void) | null;
  postMessage: (m: FromSketchWorker) => void;
};

scope.onmessage = ({ data }) => {
  const start = performance.now();
  try {
    const steps = generateSketch(data.sketch, data.settings, data.options);
    for (;;) {
      const next = steps.next();
      if (next.done) {
        scope.postMessage({ report: next.value.report, ms: performance.now() - start });
        return;
      }
      scope.postMessage({ step: next.value });
    }
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
