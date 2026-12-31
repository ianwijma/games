/**
 * The map on the phone (feedback 134): drag, scroll or pinch as on the page of the map maker, from the street you stand
 * in up to the whole city. It stays with you until you drag it away. Tap a spot, a friend or a hospital: that is your waypoint
 * then, on the small map too.
 */
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { BigMap, type Pin } from "../draw/bigmap";
import { giverMarks, hitMarks, jobMarks } from "../draw/jobs";
import { shutMarks } from "../draw/law";
import { CHOP, DEN, HULL, PRICE, SACK, SAIL, VAULT, WAY } from "../draw/minimap";
import type { Other } from "../draw/other";
import { raceMarks, startMark } from "../draw/races";
import type { Squares } from "../draw/squares";
import type { Goal } from "../play/goal";
import { carOf } from "../play/guest";
import { bagName, farText } from "../play/placewords";
import { AROUND, labelOf } from "../play/wanted";
import type { World } from "../play/world";
import { bankDoor } from "../shops/bank";
import { civicDoor } from "../shops/civic";
import { denDoor } from "../shops/den";
import { FOAM } from "../traffic/ferries";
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
/** Where the hospitals are. One you can go into has its own name, and the pin is at its door. */
const hospitalsOf = (world: World): Pin[] => {
  const open = world.hospitals;
  return world.flow.city.islands.flatMap((i, island) =>
    i.places.flatMap((p): Pin[] => {
      if (p.kind !== "hospital") return [];
      const own = open.find((u) => u.house.island === island && u.house.index === p.building);
      const [x, y] = own ? civicDoor(own) : [p.x, p.y];
      const name = own?.title.name ?? "Hospital";
      return [{ x, y, colour: [255, 255, 255], kind: "ring", name }];
    }),
  );
};

/** And the banks you can go into. */
const banksOn = (world: World): Pin[] =>
  world.banks.map((u) => {
    const [x, y] = bankDoor(u);
    return { x, y, colour: VAULT, kind: "bank", name: u.title.name };
  });

/** And the safehouses. */
const densOn = (world: World): Pin[] =>
  world.dens.map((u) => {
    const [x, y] = denDoor(u);
    return { x, y, colour: DEN, kind: "den", name: u.title.name };
  });

/** And their doors at the water (row 135). */
const waterDoorsOn = (world: World): Pin[] =>
  world.town.waterDoors.map(({ x, y, unit }) => {
    return { x, y, colour: DEN, kind: "ship", name: `${unit.title.name}, from the water` };
  });

/** And who buys cars, in the city and in the harbour, and boats at a pier. */
const buyersOn = (world: World): Pin[] =>
  world.dealers.all.map(({ x, y, name, what }) => {
    return { x, y, colour: CHOP, kind: what === "dock" ? "ship" : "chop", name };
  });

/** And where many boats lie together (feedback 291). */
const marinasOn = (world: World): Pin[] =>
  world.town.marinas.map(({ name, x, y, boats }) => {
    return { x, y, colour: SAIL, kind: "sail", name: `${name}, ${boats.length} boats` };
  });

/** And where the ferry leaves (row 493). */
const landingsOn = (world: World): Pin[] =>
  world.landings.map(({ x, y, to }) => {
    return { x, y, colour: FOAM, kind: "ship", name: `Ferry to ${to}` };
  });

/** And the cars that the team paid for, and the boat they left somewhere. */
const ownOn = (world: World): Pin[] => {
  const cars = world.ownCars.map(({ x, y, name }): Pin => {
    return { x, y, colour: DEN, kind: "chop", name };
  });
  const { ownBoat: b } = world;
  return b ? [...cars, { ...b, colour: DEN, kind: "ship", name: `Your ${b.name}` }] : cars;
};

/** And those that somebody wants: the middle of the circle each of them is in. */
const wantedOn = (world: World): Pin[] =>
  world.wanted.map(({ x, y, name }) => ({
    ...{ x, y, colour: PRICE, kind: "chop", name: `Wanted: ${labelOf(name)}` },
  }));

/** The bags with cash, of anybody (feedback 185). */
const bagsOn = (world: World): Pin[] =>
  world.town.bags.map(({ id, x, y, much }) => {
    return { x, y, colour: SACK, kind: "bag", name: bagName(much), bag: id };
  });

/** The container ships, those that sail their round and those somebody is close to. */
const shipsOn = ({ flow, town }: World): Pin[] =>
  [...flow.rounds.ships(flow.time), ...town.ships.all.map((v) => v.car)].map(({ x, y }) => {
    return { x, y, colour: HULL, kind: "ship", name: "Container ship" };
  });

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
    const places = [...hospitalsOf(world), ...banksOn(world), ...densOn(world)];
    const water = [...marinasOn(world), ...waterDoorsOn(world), ...startMark(world)];
    const fixed = [...landingsOn(world), ...buyersOn(world), ...water, ...places];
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
      const near = height < 3000 ? fixed.filter(inView) : [];
      const shut = shutMarks(world).map((m): Pin => ({ ...m, name: "Closed by the police" }));
      const friends = (world.friends as Other[]).map(pinOf);
      const ships = shipsOn(world).filter(inView);
      const own = [...ownOn(world), ...wantedOn(world), ...giverMarks(world), ...bagsOn(world)];
      const tasks = [...hitMarks(world), ...jobMarks(world), ...raceMarks(world)];
      pins = [...near, ...ships, ...shut, ...own, ...tasks, ...friends];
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
      const areas = world.wanted.map((w) => ({ x: w.x, y: w.y, r: AROUND }));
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
