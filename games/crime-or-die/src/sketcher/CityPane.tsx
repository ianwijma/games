/** The city that comes out of the sketch, drawn by the same drawer as the map generator. */
import { useEffect, useRef, useState } from "react";
import { attachHands } from "../designer/hands";
import { CityView } from "../draw/index";
import { BUILDING_STRIDE, defaults } from "../map/index";
import {
  SKETCH_DEFAULTS,
  type Sketch,
  type SketchOptions,
  type SketchReport,
} from "../sketch/index";
import type { FromSketchWorker, Order } from "./worker";

declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

interface Result extends SketchReport {
  ms: number;
  buildings: number;
}

export function CityPane({
  sketch,
  options,
  seed,
}: {
  sketch: Sketch;
  options: SketchOptions;
  seed: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<CityView | null>(null);
  const [day, setDay] = useState(true);
  const [zones, setZones] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const look = useRef({ day, zones });
  look.current = { day, zones };

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let v: CityView;
    try {
      v = new CityView(el);
    } catch (e) {
      setProblem((e as Error).message);
      return;
    }
    view.current = v;
    if (process.env.NEXT_PUBLIC_TEST_TOOLS === "1") {
      // For screenshots and measurements from a script.
      (window as unknown as { cityView: CityView }).cityView = v;
    }
    const stop = attachHands(el, v, () => {});
    let frame = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      v.look = {
        ...v.look,
        "time-of-day": look.current.day ? 14 : 21.5,
        "show-zones": look.current.zones,
      };
      v.draw(now);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      stop();
      v.clear();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    setResult(null);
    setProblem(null);
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    let buildings = 0;
    w.onerror = (e) => setProblem(e.message || "This map is too big for this device.");
    w.onmessage = ({ data }: MessageEvent<FromSketchWorker>) => {
      if ("error" in data) setProblem(`The city could not be made: ${data.error}`);
      else if ("step" in data) {
        const { step } = data;
        view.current?.add(step);
        if (step.type === "coast") view.current?.showAll();
        if (step.type === "built") buildings = step.built.buildings.length / BUILDING_STRIDE;
      } else {
        setResult({ ...data.report, ms: data.ms, buildings });
        w.terminate();
      }
    };
    const settings = { ...defaults(), ...SKETCH_DEFAULTS, seed };
    w.postMessage({ sketch, settings, options } satisfies Order);
    return () => w.terminate();
  }, [sketch, options, seed]);

  return (
    <section className="cos-pane" aria-label="The city">
      <div className="cod-map">
        <canvas ref={canvas} tabIndex={0} aria-label="The city. Drag to move, pinch to zoom." />
        <div className="cod-zoom">
          <button type="button" onClick={() => view.current?.showAll()}>
            All
          </button>
          <button
            type="button"
            onClick={() => {
              const v = view.current;
              if (v) v.camera = { ...v.camera, height: 160 };
            }}
          >
            Street
          </button>
          <button type="button" onClick={() => setDay(!day)}>
            {day ? "Night" : "Day"}
          </button>
          <button type="button" aria-pressed={zones} onClick={() => setZones(!zones)}>
            Zones
          </button>
        </div>
        <div className="cod-status" role="status">
          {problem ??
            (result
              ? `${result.buildings.toLocaleString("en")} buildings · ${result.exits} roadblocks · made in ${(result.ms / 1000).toFixed(1)} s`
              : "Building the city…")}
        </div>
        {result && result.networks > 1 && (
          <p className="cod-message" role="status">
            The roads are in {result.networks} separate parts, so you can't drive everywhere. Join
            them in Draw.
          </p>
        )}
        {sketch.credit && (
          <a
            className="cos-credit"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener"
          >
            {sketch.credit}
          </a>
        )}
      </div>
    </section>
  );
}
