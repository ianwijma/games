/**
 * Where somebody buys boats that were stolen: a mat of light on the water, beside a pier with many boats. Whoever sells there
 * steps off onto that pier. Where they are follows from the map alone, so every device knows the same ones. No screen.
 */
import { finish } from "../../map/bites";
import { ashore } from "../../play/afloat";
import type { Kerb } from "../../play/kerb";
import type { Town } from "../../play/town";
import type { Shore } from "../../play/waterside";

export interface Dock {
  x: number;
  y: number;
  /** Which way the pier is. */
  dx: number;
  dy: number;
  /** Where somebody stands dry who sold a boat there. */
  foot: { x: number; y: number };
}
/** Metres from its middle that still count, for a boat. */
export const ON_WATER = 4.6;
/** Metres that have to be water round its middle: along the pier, and away from it. */
const [LONG, WIDE, OPEN] = [5, 3.4, 13];
/** Metres to the boats that lie there, to the next buyer, and round a pier for how many boats lie at it. */
const [CLEAR, APART, MARINA] = [7, 650, 70];
/** Metres from the edge of the pier where they stand, the first one that is free. */
const INLAND = [3, 2, 1];
/** The most of them on one island, and how far along the pier one may lie from the boat it is found by. */
const [MOST, ALONG] = [2, 24];

export interface Waters extends Shore {
  /** The dry spot beside a boat that would lie here, along the pier. Null: there is none within a step. */
  foot(x: number, y: number, dir: number): { x: number; y: number } | null;
}
/** On which island a boat lies: its key says so. */
const islandOf = (k: Kerb): string => k.key.split(":")[1] ?? "";

export const docksOf = (waters: Waters): Dock[] => finish(docksInBites(waters));
/** The same, boat by boat. */
function* docksInBites({ moored, wet, blocked, berth, foot }: Waters): Generator<void, Dock[]> {
  const near = (k: Kerb) =>
    moored.filter((o) => Math.abs(o.x - k.x) < MARINA && Math.abs(o.y - k.y) < MARINA).length;
  const all = moored.map((k) => ({ k, many: near(k) })).sort((p, q) => q.many - p.many);
  const out: (Dock & { island: string })[] = [];
  for (const { k } of all) {
    const island = islandOf(k);
    if (out.filter((d) => d.island === island).length >= MOST) continue;
    if (out.some((d) => Math.hypot(d.x - k.x, d.y - k.y) < APART)) continue;
    yield;
    const at = berth(k);
    if (!at) continue;
    const far = Math.hypot(at.x - k.x, at.y - k.y) || 1;
    const [dx, dy] = [(at.x - k.x) / far, (at.y - k.y) / far];
    const free = (x: number, y: number): Dock["foot"] | null => {
      for (const a of [-LONG, 0, LONG]) {
        for (const b of [-OPEN, -WIDE, 0]) {
          if (!wet(x - dy * a + dx * b, y + dx * a + dy * b)) return null;
        }
      }
      if (blocked(x, y) || moored.some((o) => Math.hypot(o.x - x, o.y - y) < CLEAR)) return null;
      const edge = foot(x, y, Math.atan2(dx, -dy));
      if (!edge) return null;
      // Straight behind it, and not at the end of another pier.
      const [ex, ey] = [edge.x - x, edge.y - y];
      if (ex * dx + ey * dy < 0.8 * Math.hypot(ex, ey)) return null;
      // Past the edge of the quay, where the ground is dry for the eye too.
      const further = INLAND.map((d) => ({ x: edge.x + dx * d, y: edge.y + dy * d }));
      return further.find((p) => !wet(p.x, p.y) && !blocked(p.x, p.y)) ?? edge;
    };
    for (let off = 0; off <= ALONG; off += 2) {
      const spot = [off, -off]
        .map((a) => ({ x: k.x - dy * a, y: k.y + dx * a }))
        .find(({ x, y }) => free(x, y) !== null);
      if (!spot) continue;
      const dry = free(spot.x, spot.y) as Dock["foot"];
      out.push({ ...spot, dx, dy, foot: dry, island });
      break;
    }
  }
  return out.map(({ island: _, ...dock }) => dock);
}

/** Those of this town. */
export const docksIn = (town: Town): Dock[] => finish(findsDocks(town));
/** The same, a bit at a time. */
export function findsDocks(town: Town): Generator<void, Dock[]> {
  const { ground, stands, flow } = town;
  // Not where a crane or a ship is at work.
  const blocked = (x: number, y: number) => !flow.works.isClear(x, y, 6);
  // A boat of the most usual size, along the pier.
  const boat = { long: 7, wide: 2.4, vx: 0, vy: 0, spin: 0, mass: 1 };
  return docksInBites({
    ...{ moored: stands.moored, wet: ground.wet, blocked },
    berth: (k) => town.berth(k),
    foot: (x, y, dir) => {
      const at = ashore({ x, y, dir, ...boat }, ground, () => true);
      return at.dry ? { x: at.x, y: at.y } : null;
    },
  });
}
