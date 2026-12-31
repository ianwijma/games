/**
 * The map on the phone (feedback 134): drag, scroll or pinch as on the page of the map maker, from the street you stand
 * in up to the whole city. It stays with you until you drag it away. Tap a spot, a friend or a hospital: that is your waypoint
 * then, on the small map too. What it points out besides friends and where they go is a list: `BIG` in `draw/mapmarks.ts`.
 */
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { BigMap, type Pin } from "../draw/bigmap";
import { BIG } from "../draw/mapmarks";
import { type Hunt, WAY } from "../draw/minimap";
import type { Other } from "../draw/other";
import type { Squares } from "../draw/squares";
import type { Goal } from "../play/goal";
import { carOf } from "../play/guest";
import { farText } from "../play/placewords";
import type { World } from "../play/world";
import { writtenOn } from "./controller";
import { attachHands, zoomAt } from "./hands";
import type { Leads } from "./navigate";
import { usePad } from "./ownkeys";
import { listenPad } from "./pads";

/** Metres from top to bottom when it opens, and the closest it goes. */
const [BEGIN, NEAREST] = [700, 90];
/** Milliseconds between two pictures when nobody touches it: friends move on. */
const IDLE = 100;
/** With a controller, in a second: how many times what is on the screen it slides, and how much closer it comes. */
const [SLIDES, ZOOMS] = [0.8, 1.6];

const pinOf = ({ id, x, y, name, colour, state }: Other): Pin =>
  state === "down"
    ? { x, y, name, friend: id, colour: [255, 84, 76], kind: "hurt" }
    : { x, y, name, friend: id, colour, kind: "mate" };
/** What they pointed at, and where: a friend moves on. */
const whereIs = (world: World, { friend, x, y }: Goal): { x: number; y: number } =>
  world.friends.find((f) => f.id === friend) ?? { x, y };

export function CityMap({
  world,
  squares,
  leads: { guide, transit, waypoint, going, go, stop: halt },
  more,
}: {
  world: World;
  squares: Squares;
  leads: Leads;
  /** Another button for the spot they pointed at. Only a test version has one: see `cheats.tsx`. */
  more?: (spot: { x: number; y: number }) => ReactNode;
}) {
  /** What they pointed at: their waypoint, that stays when the map is put away (feedback 313). */
  const [picked, setPicked] = useState<Goal | null>(waypoint.goal);
  const choose = useCallback(
    (goal: Goal | null) => {
      waypoint.set(goal);
      setPicked(goal);
    },
    [waypoint],
  );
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
    /** What stands still, by its entry in the list. */
    const fixed = new Map(
      BIG.filter((m) => m.big.shows === "still").map((m) => [m, m.spots(world)]),
    );
    let pins: Pin[] = [];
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
      // From far away the places would only be in the way, and so would a row of them along the edge.
      const { x: cx, y: cy, height } = big.camera;
      const [half, tall] = [((height / high) * wide) / 2, height / 2];
      const inView = (p: Pin) => Math.abs(p.x - cx) < half && Math.abs(p.y - cy) < tall;
      pins = [];
      const areas: Hunt[] = [];
      for (const part of BIG) {
        const { shows, round } = part.big;
        if (shows === "still" && height >= 3000) continue;
        const spots = fixed.get(part) ?? part.spots(world);
        pins.push(...(shows === "all" ? spots : spots.filter(inView)));
        if (round) areas.push(...spots.map((p) => ({ x: p.x, y: p.y, r: round })));
      }
      pins.push(...(world.friends as Other[]).map(pinOf));
      // They got there with the map in their hands, or the friend they pointed at left.
      setPicked(waypoint.goal);
      const goals = [waypoint.goal, transit.goal ?? guide.goal];
      const flag = goals.flatMap((goal): Pin[] =>
        goal ? [{ ...whereIs(world, goal), colour: WAY, kind: "goal" }] : [],
      );
      const { at: leg, journey } = transit;
      // The walk they are on is the pink line already.
      const rest = journey?.legs.slice(journey.legs[leg]?.kind === "walk" ? leg + 1 : leg);
      // While squares are missing it goes on at once.
      const [me, all] = [{ x, y, dir }, [...pins, ...flag]];
      const hunt = world.law.heat > 0 ? world.law.circle : null;
      const size = [wide, high] as const;
      soon = big.draw(c, size, dense, me, all, rails.current, guide.way, rest, hunt, areas);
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
    const taps = (px: number, py: number) => {
      const pin = big.pinAt(px, py, pins);
      const [x, y] = pin ? [pin.x, pin.y] : big.toMap(px, py);
      const name = pin?.name ?? "Your spot";
      const { friend, bag } = pin ?? {};
      const moves = { ...(friend !== undefined && { friend }), ...(bag !== undefined && { bag }) };
      choose({ name, x, y, ...moves });
    };
    // With a controller the stick moves it, the triggers zoom, and A picks what is in the middle.
    let before = performance.now();
    const quiet = listenPad(({ c, pressed, at: ms }) => {
      const dt = Math.min(0.1, (ms - before) / 1000);
      before = ms;
      const { camera } = big;
      const [px, py] = [el.clientWidth / 2, el.clientHeight / 2];
      if (c.left.far > 0) {
        if (follow.current) turn(false);
        camera.x += c.left.x * camera.height * SLIDES * dt;
        camera.y += c.left.y * camera.height * SLIDES * dt;
        moved();
      }
      const closer = c.rt - c.lt;
      if (Math.abs(closer) > 0.1) {
        zoomAt(big, Math.exp(-closer * ZOOMS * dt), px, py);
        moved();
      }
      if (document.activeElement === el && pressed.delete("a")) taps(px, py);
      return false;
    }, 2);
    const stop = attachHands(
      el,
      big,
      () => {
        const { x, y, height } = big.camera;
        const far = Math.hypot(x - at.x, y - at.y) / height;
        if (follow.current && fingers > 0 && far > 0.02) turn(false);
        moved();
      },
      taps,
      () => {
        at = { x: big.camera.x, y: big.camera.y };
        // Not from a finger, so it was an arrow key.
        if (fingers === 0) turn(false);
        return false;
      },
    );
    return () => {
      cancelAnimationFrame(next);
      quiet();
      stop();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      map.current = null;
    };
  }, [world, squares, guide, transit, waypoint, turn, choose]);

  const zoom = (factor: number) => {
    const [big, el] = [map.current, canvas.current];
    if (big && el) zoomAt(big, factor, el.clientWidth / 2, el.clientHeight / 2);
  };
  const spot = picked && whereIs(world, picked);
  const area = spot && !picked.friend ? world.flow.finder.areaAt(spot.x, spot.y)?.name : null;
  const straight = spot && Math.hypot(spot.x - world.hero.x, spot.y - world.hero.y);
  const under = going && !going.end;
  const pad = usePad();
  return (
    <div className="cod-citymap">
      <canvas
        ref={canvas}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys and + and - move it, as on the map page
        tabIndex={0}
        role="img"
        aria-label="Map of the city. Drag to move, scroll or pinch to zoom, tap a spot to set your waypoint."
      />
      <div className="cod-citymap-goal">
        {picked && straight !== null ? (
          <>
            <p>
              <b>{picked.name}</b>
              <small>{area ? `${area}, ${farText(straight)}` : farText(straight)}</small>
            </p>
            <button type="button" aria-label="Take the waypoint away" onClick={() => choose(null)}>
              ✕
            </button>
            <div>
              {(["navigate", "transit"] as const).map((by) => (
                <button
                  key={by}
                  type="button"
                  onClick={() => {
                    go(by, { ...picked, ...spot });
                    choose(null);
                  }}
                >
                  {by === "navigate" ? "Navigate" : "Transit"}
                </button>
              ))}
              {spot && more?.(spot)}
            </div>
          </>
        ) : under ? (
          <>
            <p>
              <b>{going.title}</b>
              <small>{going.about}</small>
            </p>
            <button type="button" onClick={halt}>
              Stop
            </button>
          </>
        ) : (
          <small>
            {pad
              ? `Move the map, and ${writtenOn("a", pad)} picks the middle`
              : "Tap a spot to set your waypoint"}
          </small>
        )}
      </div>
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
