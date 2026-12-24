/**
 * The map on the phone (feedback 134): drag, scroll or pinch as on the page of the map maker, from the street you stand
 * in up to the whole city. It stays with you until you drag it away.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { BigMap, type Pin } from "../draw/bigmap";
import type { Other } from "../draw/play";
import type { Squares } from "../draw/squares";
import { carOf } from "../play/town";
import type { World } from "../play/world";
import { attachHands, zoomAt } from "./hands";

/** Metres from top to bottom when it opens, and the closest it goes. */
const [BEGIN, NEAREST] = [700, 90];
/** Milliseconds between two pictures when nobody touches it: friends move on. */
const IDLE = 100;

const pinOf = ({ x, y, name, colour, state }: Other): Pin =>
  state === "down"
    ? { x, y, name, colour: [255, 84, 76], kind: "cross" }
    : { x, y, name, colour, kind: "dot" };
/** Where the hospitals are: that is where you wake up. */
const hospitalsOf = (world: World): Pin[] =>
  world.flow.city.islands
    .flatMap((i) => i.places.filter((p) => p.kind === "hospital"))
    .map(({ x, y }) => ({ x, y, colour: [255, 255, 255], kind: "ring", name: "Hospital" }));

export function CityMap({ world, squares }: { world: World; squares: Squares }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<BigMap | null>(null);
  /** It stays with whoever plays. Also what the button says, so that is state. */
  const [follows, setFollows] = useState(true);
  const follow = useRef(true);
  const [lines, setLines] = useState(true);
  const rails = useRef(true);
  rails.current = lines;
  const turn = useCallback((on: boolean) => {
    follow.current = on;
    setFollows(on);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext("2d");
    if (!el || !c) return;
    const big = new BigMap(world.flow.city, squares);
    map.current = big;
    Object.assign(big.camera, { x: world.hero.x, y: world.hero.y, height: BEGIN });
    const fixed = hospitalsOf(world);
    let [next, soon, last] = [0, true, 0];
    const loop = (now: number) => {
      next = requestAnimationFrame(loop);
      if (!soon && now - last < IDLE) return;
      last = now;
      const [wide, high] = [el.clientWidth, el.clientHeight];
      if (wide === 0 || high === 0) return;
      const dense = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(wide * dense), Math.round(high * dense)];
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      const { x, y } = world.focus();
      const car = carOf(world.hero);
      const dir = car ? car.dir : Math.atan2(world.hero.dy, world.hero.dx);
      if (follow.current) Object.assign(big.camera, { x, y });
      // From far away the hospitals would only be in the way.
      const near = big.camera.height < 3000 ? fixed : [];
      const pins = [...near, ...(world.friends as Other[]).map(pinOf)];
      // While squares are missing it goes on at once.
      soon = big.draw(c, [wide, high], dense, { x, y, dir }, pins, rails.current);
    };
    next = requestAnimationFrame(loop);
    const moved = () => {
      const { camera } = big;
      camera.height = Math.max(NEAREST, camera.height);
      big.stay();
      soon = true;
    };
    // Dragging takes it away from you, and so do the arrow keys. The wheel of a mouse only zooms.
    let [fingers, at] = [0, { x: 0, y: 0 }];
    const down = () => fingers++;
    const up = () => {
      fingers = Math.max(0, fingers - 1);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    const stop = attachHands(
      el,
      big,
      () => {
        const { x, y, height } = big.camera;
        const far = Math.hypot(x - at.x, y - at.y) / height;
        if (follow.current && fingers > 0 && far > 0.02) turn(false);
        moved();
      },
      () => {},
      () => {
        at = { x: big.camera.x, y: big.camera.y };
        // Not from a finger, so it was an arrow key.
        if (fingers === 0) turn(false);
        return false;
      },
    );
    return () => {
      cancelAnimationFrame(next);
      stop();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      map.current = null;
    };
  }, [world, squares, turn]);

  const zoom = (factor: number) => {
    const [big, el] = [map.current, canvas.current];
    if (big && el) zoomAt(big, factor, el.clientWidth / 2, el.clientHeight / 2);
  };
  return (
    <div className="cod-citymap">
      <canvas
        ref={canvas}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys and + and - move it, as on the map page
        tabIndex={0}
        role="img"
        aria-label="Map of the city. Drag to move, scroll or pinch to zoom."
      />
      <div className="cod-citymap-keys">
        <button type="button" aria-label="Closer" onClick={() => zoom(0.6)}>
          +
        </button>
        <button type="button" aria-label="Further away" onClick={() => zoom(1 / 0.6)}>
          −
        </button>
        <button type="button" aria-pressed={follows} onClick={() => turn(true)}>
          Me
        </button>
        <button
          type="button"
          aria-label="The whole city"
          onClick={() => {
            const { current: big } = map;
            if (!big) return;
            turn(false);
            const { x0, y0, x1, y1 } = big.bounds;
            Object.assign(big.camera, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, height: big.furthest });
          }}
        >
          All
        </button>
        <button type="button" aria-pressed={lines} onClick={() => setLines(!lines)}>
          Lines
        </button>
      </div>
    </div>
  );
}
