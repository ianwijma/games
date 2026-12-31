/** The small map at the top of the screen: streets, water, friends and the way to go. */
import { memo, useEffect, useRef } from "react";
import { giverMarks, hitMarks, jobMarks } from "../draw/jobs";
import { lawMarks, shutMarks } from "../draw/law";
import { CHOP, DEN, drawMinimap, type Mark, SACK, SAIL, VAULT, WAY, windOn } from "../draw/minimap";
import type { Other } from "../draw/other";
import { raceMarks, startMark } from "../draw/races";
import type { Squares } from "../draw/squares";
import { speedOf } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import { carOf } from "../play/guest";
import type { Guide, Waypoint } from "../play/guide";
import type { World } from "../play/world";
import { bankDoor } from "../shops/bank";
import { denDoor } from "../shops/den";
import { FOAM } from "../traffic/ferries";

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
    const vaults = banks ? world.banks.map(bankDoor).map(([x, y]) => ({ x, y })) : [];
    const fronts = world.dens.map((u) => denDoor(u)).map(([x, y]) => ({ x, y }));
    const { waterDoors } = world.town;
    const chops = world.dealers.all.filter((p) => p.what === "chop");
    const docks = world.dealers.all.filter((p) => p.what === "dock");
    const marinas = world.town.marinas.map(({ x, y }): Mark => {
      return { x, y, colour: SAIL, kind: "sail" };
    });
    const landings = world.landings.map(({ x, y }): Mark => {
      return { x, y, colour: FOAM, kind: "ship" };
    });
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
      const far = (s: { x: number; y: number }) => Math.hypot(s.x - x, s.y - y);
      /** The closest one, at the edge when it is further away, and all that are on the map. */
      const point = (all: readonly { x: number; y: number }[], more: Omit<Mark, "x" | "y">) => {
        const least = all.reduce((a, s) => Math.min(a, far(s)), Infinity);
        for (const s of all) {
          if (far(s) <= Math.max(least, metres / 2)) marks.push({ x: s.x, y: s.y, ...more });
        }
      };
      const afloat = hero.swims || (car !== null && isBoat(car));
      const on = (m: Mark) => Math.abs(m.x - x) < metres / 2 && Math.abs(m.y - y) < metres / 2;
      // In a job of the group only that counts, and what they cannot do without (feedback 321).
      if (!world.job) {
        // On foot there is nothing to sell.
        if (car && afloat) point(docks, { colour: CHOP, kind: "ship" });
        else if (car) point(chops, { colour: CHOP, kind: "chop" });
        point(vaults, { colour: VAULT, kind: "bank" });
        point(world.ownCars, { colour: DEN, kind: "chop" });
        // Only when it is close: along the edge it would be in the way all day.
        marks.push(...marinas.filter(on), ...landings.filter(on));
        // Whoever has a job you run into: only the big map says where all of them are.
        marks.push(...giverMarks(world).filter(on), ...hitMarks(world).filter(on));
        marks.push(...startMark(world).filter(on));
      }
      if (world.ownBoat) marks.push({ ...world.ownBoat, colour: DEN, kind: "ship" });
      // On the water it says where they can go in from there.
      point(afloat ? waterDoors : fronts, { colour: DEN, kind: "den" });
      point(world.town.bags, { colour: SACK, kind: "bag" });
      marks.push(...lawMarks(world).filter(on), ...shutMarks(world), ...raceMarks(world));
      marks.push(...jobMarks(world));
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
