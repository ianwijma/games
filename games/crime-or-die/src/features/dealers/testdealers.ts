/**
 * Who buys stolen things, on paper, for their tests: a harbour of which a test says what stands in it, and the cars and boats of the game.
 * Only the map is made up. Where a mat may lie, what they pay and what they do with a car is that of the game.
 */
import { vehicleOf } from "../../drive/vehicles";
import { testCity } from "../../level/testcity";
import { type City, PATH, SPOT, SPOT_STRIDE } from "../../map/types";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Pad } from "../../play/pads";
import type { Town } from "../../play/town";
import type { Hook, Machine } from "../../traffic/atwork";
import type { Works } from "../../traffic/works";
import { Dealers } from "./rules";

/** Every mat on paper lies at a slant, so nobody can take the one direction for the other. */
export const [DX, DY] = [0.6, -0.8];

/** An island without a street or a building, so nobody has a chop shop there. */
const [, EMPTY] = testCity().islands as [City["islands"][number], City["islands"][number]];

type Clear = (x: number, y: number, r: number, but?: { key: string } | null) => boolean;
export interface Paper {
  /** What is at work, as `Works` has it. */
  machines?: Machine[];
  /** Whether there is room. Everywhere, when a test does not say so. */
  clear?: Clear;
  islands?: City["islands"][number][];
  /** The boats at a quay, and what is water there: `quayAt`. Without it there is no boat at all. */
  sea?: Sea;
  /** A real one in place of those islands, for who needs the buildings. */
  city?: City;
}
type Sea = ReturnType<typeof quayAt>;
/** One boat at a quay that runs along the x. Everything below it on the map is land. */
export function quayAt(x: number) {
  const wet = (_x: number, y: number) => y < 0;
  const moored = [{ key: "moor:0:1", x, y: -2, dx: 1, dy: 0 } as Kerb];
  return {
    stands: { moored },
    ground: { wet, at: (px: number, py: number) => ({ water: wet(px, py), grip: 1, drag: 0 }) },
    berth: (k: Kerb) => ({ x: k.x, y: 1 }),
  };
}
/** Buyers in such a city. `at.time`: the clock of the traffic. `said`: what they asked and when, in that order. */
export function dealersOn({ machines = [], clear, islands = [], sea, ...more }: Paper = {}) {
  const at = { time: 50 };
  const mine = new Map<string, { hook: Hook; left: number | null }>();
  const said: string[] = [];
  const isClear: Clear = (x, y, r, but) => {
    said.push("clear");
    return clear?.(x, y, r, but) ?? true;
  };
  const works = { machines, mine, isClear } as unknown as Works;
  const { city = { ...testCity(), bridges: [], islands } } = more;
  const town = {
    flow: {
      ...{ city, works },
      get time() {
        return at.time;
      },
    },
    ...(sea ?? quayAt(0)),
    get stands() {
      said.push("docks");
      return sea?.stands ?? { moored: [] };
    },
  };
  const dealers = new Dealers(town as unknown as Town);
  /** How many times the team made a better deal. */
  const deals = (cars: number) => Object.assign(town, { shared: { cars, jobs: 0, damage: 0 } });
  return { dealers, at, mine, said, deals };
}
/** With these mats, and no others: then nobody looks at the map. */
export function dealersAt(...pads: Pad[]) {
  const own = dealersOn();
  Object.assign(own.dealers, { pads });
  return own;
}

/** A crane of the harbour. Its arm looks over the water. */
export const crane = (key: string, x: number, y: number, more: Partial<Machine> = {}): Machine => ({
  ...{ key, what: "gantry", x, y, dx: DX, dy: DY, floor: 0, dice: 0.5, phase: 0 },
  ...{ job: "alone", seed: 1, grab: false, ...more },
});
export const padOf = (what: Pad["what"], more: Partial<Pad> = {}): Pad => ({
  ...{ what, name: "", slogan: "", x: 100, y: 200, dx: DX, dy: DY, crane: null },
  ...(what === "chop" && { front: "parts" }),
  ...more,
});

/** An island with these things on it, `[name, x, y, dx, dy]`, and railways as boxes, `[x0, y0, x1, y1]`. */
export function island(
  things: readonly (readonly [keyof typeof SPOT, number, number, number, number])[],
  rails: readonly (readonly [number, number, number, number])[] = [],
): City["islands"][number] {
  const spots = new Float32Array(things.length * SPOT_STRIDE);
  things.forEach(([, ...at], s) => {
    spots.set(at, s * SPOT_STRIDE);
  });
  const boxes = rails.map(([x0, y0, x1, y1]) => [x0, y0, x1, y0, x1, y1, x0, y1]);
  const paths = {
    // The first one is a quay, and nobody minds that one.
    start: Uint32Array.from([0, 4, ...boxes.map((_, i) => 4 * i + 8)]),
    xy: Float32Array.from([-1e4, -1e4, 1e4, -1e4, 1e4, 1e4, -1e4, 1e4, ...boxes.flat()]),
    tag: new Uint8Array(4 * (boxes.length + 1)),
    kind: Uint8Array.from([PATH.quay, ...boxes.map(() => PATH.ballast)]),
  };
  const spotKind = Uint8Array.from(things.map(([name]) => SPOT[name]));
  return { ...EMPTY, spots, spotKind, paths };
}

/** A car or a boat of the game, that stands on the mats of `padOf` with its nose that way. */
export const carOn = (name: string, more: Partial<Loose> = {}): Loose => {
  const vehicle = vehicleOf(name);
  return {
    ...{ vehicle, long: vehicle.long, wide: vehicle.wide, mass: 1400, colour: [200, 60, 60] },
    ...{ x: 100, y: 200, dir: Math.atan2(DY, DX), vx: 0, vy: 0, spin: 0, h: 0, vh: 0 },
    ...{ damage: 0, from: "", aboard: [], driven: false, wild: false, trailer: null, dice: 0.4 },
    ...more,
  } as unknown as Loose;
};
