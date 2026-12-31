/**
 * The small map at the top of the screen: streets, water, friends and the way to go. What else it points out is a list: `SMALL` in
 * `draw/mapmarks.ts`.
 */
import { memo, useEffect, useRef } from "react";
import { SMALL } from "../draw/mapmarks";
import { drawMinimap, type Mark, WAY, windOn } from "../draw/minimap";
import type { Other } from "../draw/other";
import type { Squares } from "../draw/squares";
import { speedOf } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import { carOf } from "../play/guest";
import type { Guide, Waypoint } from "../play/guide";
import type { World } from "../play/world";

/** Metres from left to right on the minimap, on foot and in a fast car. */
const [CLOSE, WIDE] = [230, 520];
/** Pixels of the drawing. The screen makes them bigger, so it looks as coarse as the city. */
const SIZE = [132, 84] as const;
/** Milliseconds between two pictures of it. */
const EVERY = 90;

/** Where a friend is, for the minimap. In the metro they are somewhere below it. */
const markOf = ({ x, y, colour, state }: Other): Mark =>
  state === "down" ? { x, y, colour: [255, 84, 76], kind: "hurt" } : { x, y, colour, kind: "mate" };

/** Streets, water, friends and the way to go. It draws itself, apart from the rest of the controls. */
export const Minimap = memo(function Minimap({
  world,
  squares,
  guide,
  waypoint,
  banks,
}: {
  world: World;
  squares: Squares;
  guide: Guide | null;
  waypoint: Waypoint | null;
  /** Points out the banks: those on it, and the way to the closest one. */
  banks: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    let metres = CLOSE;
    /** What stands still, by its entry in the list. */
    const fixed = new Map(SMALL.filter((m) => m.small.once).map((m) => [m, m.spots(world)]));
    const draw = () => {
      const { hero } = world;
      const { x, y } = world.focus();
      const car = carOf(hero);
      const { heat, circle } = world.law;
      const hunt = heat > 0 ? circle : null;
      const goal = CLOSE + (WIDE - CLOSE) * Math.min(1, (car ? 8 + speedOf(car) : 0) / 32);
      // Far enough out to see where the circle ends.
      metres += (Math.max(goal, hunt ? hunt.r * 2.5 : 0) - metres) * 0.08;
      const dir = car ? car.dir : Math.atan2(hero.dy, hero.dx);
      const marks: Mark[] = [];
      const far = (s: Mark) => Math.hypot(s.x - x, s.y - y);
      /** What of these it shows: see `OnSmall`. */
      const some = {
        all: (spots: readonly Mark[]) => spots,
        near: (spots: readonly Mark[]) =>
          spots.filter((m) => Math.abs(m.x - x) < metres / 2 && Math.abs(m.y - y) < metres / 2),
        closest: (spots: readonly Mark[]) => {
          const least = spots.reduce((a, s) => Math.min(a, far(s)), Infinity);
          return spots.filter((s) => far(s) <= Math.max(least, metres / 2));
        },
      };
      const afloat = hero.swims || (car !== null && isBoat(car));
      const now = { drives: car !== null, afloat, banks };
      const { job } = world;
      for (const part of SMALL) {
        const { shows, free, when, kind } = part.small;
        if ((free && job) || when?.(now) === false) continue;
        const spots = some[shows](fixed.get(part) ?? part.spots(world));
        marks.push(...(kind ? spots.map((m) => ({ ...m, kind })) : spots));
      }
      for (const to of [guide?.goal, waypoint?.goal]) {
        if (to) marks.push({ x: to.x, y: to.y, colour: WAY, kind: "goal" });
      }
      // Friends on top: one of them can be the goal.
      marks.push(...(world.friends as Other[]).map(markOf));
      drawMinimap(c, squares, SIZE, { x, y, dir }, metres, marks, guide?.way, hunt);
      // Only while they sail (row 482).
      if (car && isBoat(car)) windOn(c, SIZE, world.town.sea.wind);
    };
    draw();
    const timer = setInterval(draw, EVERY);
    return () => clearInterval(timer);
  }, [world, squares, guide, waypoint, banks]);
  return <canvas ref={canvas} width={SIZE[0]} height={SIZE[1]} />;
});
