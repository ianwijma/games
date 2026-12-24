"use client";
/**
 * The small map in the World part of the lobby (row 294): the real city of the settings that are picked, seen as a street
 * map. Every device makes it itself, in the background, and draws the last one until the next is there.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { mapPart } from "../designer/shelf";
import { warningFor } from "../designer/weight";
import type { FromWorker, Job } from "../designer/worker";
import { BigMap } from "../draw/bigmap";
import { Squares } from "../draw/squares";
import { Assembly, type City, type Settings } from "../map/index";
import { settingsOf } from "./config";
import type { LobbyPart } from "./Settings";

/** Wait until the typing in a setting stops for so long, ms. */
const PAUSE = 350;

const worker = () =>
  new Worker(new URL("../designer/worker.ts", import.meta.url), { type: "module" });
const onPhone = () => matchMedia("(pointer: coarse)").matches;

/** The city of these settings, once it is made. Another one takes its place, and what was being made stops. */
function useCity(settings: Settings | null): { city: City | null; busy: boolean; failed: boolean } {
  const [city, setCity] = useState<City | null>(null);
  const [state, setState] = useState<"busy" | "done" | "failed">("busy");
  useEffect(() => {
    if (!settings) return;
    setState("busy");
    let own: Worker | null = null;
    const timer = setTimeout(() => {
      const parts = new Assembly();
      own = worker();
      own.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if ("error" in data) return setState("failed");
        if (!("step" in data)) return;
        const whole = parts.add(data.step);
        if (!whole) return;
        setCity(whole);
        setState("done");
        own?.terminate();
      };
      own.onerror = () => setState("failed");
      own.postMessage({ make: settings } satisfies Job);
    }, PAUSE);
    return () => {
      clearTimeout(timer);
      own?.terminate();
    };
  }, [settings]);
  return { city, busy: state === "busy", failed: state === "failed" };
}

export function WorldMap({ config }: LobbyPart) {
  // Only what decides the map: another mode or day length is the same city.
  const wanted = JSON.stringify(mapPart(settingsOf(config, () => 0)));
  const { map, seed } = config;
  const settings = useMemo(() => JSON.parse(wanted) as Settings, [wanted]);
  const [phone, setPhone] = useState(true);
  useEffect(() => setPhone(onPhone()), []);
  /** Too much for this device, only to look at. */
  const heavy = warningFor(settings, phone) !== null;
  const { city, busy, failed } = useCity(heavy || seed === "" ? null : settings);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext("2d");
    if (!el || !c || !city) return;
    const big = new BigMap(city, new Squares(city));
    let next = 0;
    const draw = () => {
      const [wide, high] = [el.clientWidth, el.clientHeight];
      if (wide === 0 || high === 0) return;
      const dense = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(wide * dense), Math.round(high * dense)];
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      const { x0, y0, x1, y1 } = big.bounds;
      Object.assign(big.camera, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, height: Infinity });
      // Nobody is in it yet. A square or two at a time, so the page never waits.
      const nobody = { x: Infinity, y: Infinity, dir: 0 };
      if (big.draw(c, [wide, high], dense, nobody, [], false)) next = requestAnimationFrame(draw);
    };
    draw();
    const sizes = new ResizeObserver(() => {
      cancelAnimationFrame(next);
      next = requestAnimationFrame(draw);
    });
    sizes.observe(el);
    return () => {
      cancelAnimationFrame(next);
      sizes.disconnect();
    };
  }, [city]);

  const word = heavy
    ? "This map is very big. It is made when you start."
    : failed
      ? "This map could not be made."
      : busy
        ? "Making the map…"
        : null;
  return (
    <figure className="cod-lobby-map" data-old={busy || heavy || failed || undefined}>
      <canvas ref={canvas} role="img" aria-label={`Map of ${map}, seed ${seed}`} />
      {word && (
        <figcaption role="status" className="pill">
          {word}
        </figcaption>
      )}
    </figure>
  );
}
