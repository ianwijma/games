"use client";
/**
 * The small map in the World part of the lobby: the land that the picked seed, size and ore give, in the
 * colours of the minimap. Every page makes it itself, a slice a frame, so the lobby never waits for it.
 */
import { useEffect, useRef, useState } from "react";
import { createOverview } from "../overview";
import { WORLD } from "../tuning";
import type { Config } from "../types";
import { paintOverview } from "./mapview";

/** Wait until the typing in a setting stops for so long, ms. */
const PAUSE = 300;
/** Cells between two looks at the clock, and how long a frame may work on it, ms. */
const SLICE = 256;
const BUDGET = 8;

export function WorldMap({ config }: { config: Config }) {
  const { seed, side = WORLD.defaultSide, orePlenty = "normal" } = config;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (seed === undefined) return;
    setBusy(true);
    // Nobody is in it yet, so there is only what the generator makes.
    const map = createOverview({ side, seed, orePlenty, readTile: () => undefined });
    let frame = 0;
    const step = () => {
      const until = performance.now() + BUDGET;
      let done = false;
      while (!done && performance.now() < until) done = map.buildStep(SLICE);
      if (!done) {
        frame = requestAnimationFrame(step);
        return;
      }
      const el = canvas.current;
      const c = el?.getContext("2d");
      const wide = map.gridSide;
      if (el && c) {
        [el.width, el.height] = [wide, wide];
        c.putImageData(new ImageData(paintOverview(map.grid(), wide), wide, wide), 0, 0);
      }
      setBusy(false);
    };
    const timer = setTimeout(step, PAUSE);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [seed, side, orePlenty]);
  return (
    <figure className="mod-lobby-map" data-old={busy || undefined}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Map of seed ${seed ?? ""}, ${side} by ${side}`}
      />
      {busy && (
        <figcaption role="status" className="pill">
          Making the map…
        </figcaption>
      )}
    </figure>
  );
}
