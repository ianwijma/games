/** The city that comes out of the sketch, drawn by the same drawer as the map generator. */
import { useEffect, useRef, useState } from "react";
import { attachHands } from "../designer/hands";
import { CityView } from "../draw/index";
import { BUILDING_STRIDE, type City, defaults, type Sky } from "../map/index";
import {
  SKETCH_DEFAULTS,
  type Sketch,
  type SketchOptions,
  type SketchReport,
} from "../sketch/index";
import { startDrive, type TestDrive } from "./test-drive";
import type { FromSketchWorker, Order } from "./worker";

declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

interface Result extends SketchReport {
  ms: number;
  buildings: number;
}

const WEATHER: { sky: Sky | "local"; label: string }[] = [
  { sky: "clear", label: "Clear" },
  { sky: "local", label: "Belongs here" },
  { sky: "rain", label: "Rain" },
  { sky: "storm", label: "Tropical storm" },
  { sky: "snow", label: "Snow" },
  { sky: "sandstorm", label: "Sandstorm" },
  { sky: "fog", label: "Fog" },
  { sky: "ash", label: "Ash from a volcano" },
];
/** Seconds for one kind of weather to come or go. */
const FADE = 1.2;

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
  const pad = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const view = useRef<CityView | null>(null);
  const city = useRef<City | null>(null);
  const trip = useRef<TestDrive | null>(null);
  const [day, setDay] = useState(true);
  const [zones, setZones] = useState(false);
  const [sky, setSky] = useState<Sky | "local">("clear");
  const [driving, setDriving] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const look = useRef({ day, zones, sky });
  look.current = { day, zones, sky };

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
      Object.assign(window, { cityView: v, cityTrip: trip });
    }
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      v.look = {
        ...v.look,
        "time-of-day": look.current.day ? 14 : 21.5,
        "show-zones": look.current.zones,
      };
      // The old weather goes before the new one comes.
      const { weather } = v;
      const same = weather.sky === look.current.sky;
      const much = Math.max(0, Math.min(1, weather.much + ((same ? 1 : -1) * seconds) / FADE));
      v.weather = same || much > 0 ? { ...weather, much } : { sky: look.current.sky, much: 0 };
      trip.current?.frame(seconds);
      v.draw(now);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      v.clear();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    const [el, v] = [canvas.current, view.current];
    if (!el || !v || driving) return;
    return attachHands(el, v, () => {});
  }, [driving]);

  useEffect(() => {
    const [v, area, text] = [view.current, pad.current, meter.current];
    if (!driving || !v || !city.current || !area || !text) return;
    const drive = startDrive(v, city.current, area, text);
    if (!drive) {
      setProblem("There is no road here to drive on.");
      setDriving(false);
      return;
    }
    trip.current = drive;
    return () => {
      drive.stop();
      trip.current = null;
    };
  }, [driving]);

  useEffect(() => {
    setResult(null);
    setProblem(null);
    setDriving(false);
    city.current = null;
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
        if (step.type === "done") city.current = step.city;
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
        <div
          ref={pad}
          className="cos-pad"
          hidden={!driving}
          role="application"
          aria-label="Drive: drag the way the car should go, or use the arrow keys."
        />
        <label className="cos-sky">
          <span>Weather</span>
          <select value={sky} onChange={(e) => setSky(e.target.value as Sky | "local")}>
            {WEATHER.map((w) => (
              <option key={w.sky} value={w.sky}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <div className="cod-zoom">
          <button
            type="button"
            className="cod-main"
            aria-pressed={driving}
            disabled={!result}
            onClick={() => setDriving(!driving)}
          >
            {driving ? "Stop" : "Drive"}
          </button>
          {!driving && (
            <>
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
            </>
          )}
          <button type="button" onClick={() => setDay(!day)}>
            {day ? "Night" : "Day"}
          </button>
          {!driving && (
            <button type="button" aria-pressed={zones} onClick={() => setZones(!zones)}>
              Zones
            </button>
          )}
        </div>
        <div ref={meter} className="cos-meter" hidden={!driving} role="status" />
        <div className="cod-status" role="status" hidden={driving}>
          {problem ??
            (result
              ? `${result.buildings.toLocaleString("en")} buildings · ${result.exits} roadblocks · made in ${(result.ms / 1000).toFixed(1)} s`
              : "Building the city…")}
        </div>
        {result && result.networks > 1 && !driving && (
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
