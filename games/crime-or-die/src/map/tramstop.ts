/**
 * How the stops of a tram are laid out on the road. The width of the road decides what fits: on a wide
 * one the platforms lie between the lanes, on a narrow one the lane bends, ends or rises. Plans 1 to 8
 * of docs/crime-or-die/research/27-train-stations-and-tram-stops.md.
 */
import type { Rng } from "./num";
import { APART, Build, PLATFORM, SIDES, span } from "./stations";
import type { Station, StationPlan } from "./types";

/** Half the width of a tram's own strip in the middle of the road. */
export const TRAM_HALF = 3.2;
const HALF = PLATFORM.tram.half;
const HIGH = PLATFORM.tram.high;
/** A ramp from the platform to the road, and the zebra after it. */
const [RAMP, ZEBRA] = [5, 4.4];

export interface TramSite {
  base: Pick<Station, "stop" | "line" | "x" | "y" | "dx" | "dy" | "ground">;
  /** Metres from the middle of the road to the kerb. */
  half: number;
  /** Metres to the first side street or bend: back along the line, and on. */
  clear: readonly [back: number, on: number];
  /** On which end the line stops here, or 0. */
  end: -1 | 0 | 1;
  /** An old street, where nothing is built for the tram. */
  old: boolean;
}

/** The ramp and the zebra at one end of a platform, when there is room before the side street. */
function wayOut(o: Build, s: 1 | -1, { half, clear }: TramSite, [b0, b1]: [number, number]) {
  if ((clear[s < 0 ? 0 : 1] as number) < HALF + RAMP + 1) return;
  const middle = (b0 + b1) / 2;
  for (const side of SIDES) {
    o.way(
      "ramp",
      [s * HALF, side * middle, HIGH],
      [s * (HALF + RAMP), side * middle, 0.04],
      b1 - b0,
    );
  }
  if ((clear[s < 0 ? 0 : 1] as number) < HALF + RAMP + ZEBRA + 1) return;
  const a = s * (HALF + RAMP + ZEBRA / 2);
  o.way("crossing", [a, -half - 0.6, 0], [a, half + 0.6, 0], ZEBRA);
}

/** What stands on a platform beside the tracks. `back` is where you look away from the tram. */
function furnish(
  o: Build,
  side: 1 | -1,
  [a0, a1]: readonly [number, number],
  back: number,
  z: number,
) {
  const middle = (a0 + a1) / 2;
  o.put("shelter", middle - side * 8, side * (back - 0.75), z, 5.2, 1.4);
  o.put("bench", middle - side * 8, side * (back - 0.55), z, 3, 0.45);
  // At the first door: the sign with the name, and the map of all stops.
  const front = side > 0 ? a1 - 2 : a0 + 2;
  o.put("pole", front, side * (back - 0.35), z, 0.3, 0.3);
  o.put("board", front - side * 3, side * (back - 0.2), z, 1.6, 0.25);
}

/** Two platforms outside the tracks. On a wide road the cars pass behind them. */
function besideTracks(site: TramSite, wide: number, shelter: boolean): Build {
  const o = new Build();
  const back = TRAM_HALF + wide;
  for (const side of SIDES) {
    o.floor("platform", [-HALF, HALF], span(side * TRAM_HALF, side * back), HIGH);
    o.thing("fence", [-HALF, HALF], span(side * (back - 0.12), side * back), HIGH);
    if (shelter) furnish(o, side, [-HALF, HALF], back - 0.1, HIGH);
    else {
      o.put("pole", side * (HALF - 2), side * (back - 0.5), HIGH, 0.3, 0.3);
      o.put("board", side * (HALF - 5), side * (back - 0.3), HIGH, 1.6, 0.25);
      o.put("bench", -side * 4, side * (back - 0.5), HIGH, 3, 0.45);
    }
  }
  return o;
}

function boulevard(site: TramSite): Build | null {
  if (site.half < 12) return null;
  const o = besideTracks(site, 3.3, true);
  for (const s of SIDES) wayOut(o, s, site, [TRAM_HALF, TRAM_HALF + 3.3]);
  // Nobody runs across the rails between two trams.
  o.thing("fence", [-HALF, HALF], [-0.06, 0.06], 0);
  return o;
}

function thin(site: TramSite): Build | null {
  if (site.half < 8) return null;
  const wide = Math.min(2.3, site.half - TRAM_HALF - 3);
  const o = besideTracks(site, wide, false);
  for (const s of SIDES) wayOut(o, s, site, [TRAM_HALF, TRAM_HALF + wide]);
  return o;
}

/** The two platforms lie past each other, with one zebra in the middle for both. */
function staggered(site: TramSite): Build | null {
  const [from, long] = [3.4, 36];
  if (site.half < 12 || Math.min(...site.clear) < from + RAMP + long + 13) return null;
  const o = new Build();
  const back = TRAM_HALF + 3.3;
  for (const side of SIDES) {
    const [a0, a1] = [side * (from + RAMP), side * (from + RAMP + long)];
    o.floor("platform", span(a0, a1), span(side * TRAM_HALF, side * back), HIGH);
    o.way(
      "ramp",
      [a0, side * (TRAM_HALF + 1.65), HIGH],
      [side * from, side * (TRAM_HALF + 1.65), 0.04],
      3.3,
    );
    o.thing("fence", span(a0, a1), span(side * (back - 0.12), side * back), HIGH);
    o.thing("fence", span(a1, a1 - side * 0.12), span(side * TRAM_HALF, side * back), HIGH);
    furnish(o, side, span(a0, a1), back - 0.1, HIGH);
  }
  o.way("crossing", [0, -site.half - 0.6, 0], [0, site.half + 0.6, 0], from * 2 - 0.8);
  return o;
}

/** One platform between the tracks. They bend apart for it. */
function islandStop(site: TramSite): Build | null {
  if (site.half < 12 || Math.min(...site.clear) < 52) return null;
  const o = new Build();
  o.floor("platform", [-HALF, HALF], [-2, 2], HIGH);
  for (const s of SIDES) {
    o.way("ramp", [s * HALF, 0, HIGH], [s * (HALF + RAMP), 0, 0.04], 4);
    const a = s * (HALF + RAMP + ZEBRA / 2);
    o.way("crossing", [a, -site.half - 0.6, 0], [a, site.half + 0.6, 0], ZEBRA);
    o.put("pole", s * (HALF - 2), 0, HIGH, 0.3, 0.3);
    o.put("board", s * (HALF - 5), 0, HIGH, 0.25, 1.6);
    o.put("bench", s * 5, 0, HIGH, 3, 0.9);
    o.thing("fence", [-HALF, HALF], span(s * 5.2, s * 5.32), 0);
  }
  o.thing("roof", [-12, 12], [-1.7, 1.7], HIGH + 2.7);
  o.row("column", 0, [-9, 9], 6, HIGH, [0.3, 0.3]);
  return o;
}

/** The pavement grows out to the rails. Cars drive over the rails and wait behind the tram. */
function cape(site: TramSite): Build | null {
  if (site.half < 7 || site.half > 11 || Math.min(...site.clear) < 34) return null;
  const o = new Build();
  for (const side of SIDES) {
    const [b0, b1] = [side * TRAM_HALF, side * (site.half + 0.3)];
    o.floor("platform", [-HALF - 2, HALF + 2], span(b0, b1), 0.16);
    // The kerb goes back at a slant, so nobody drives into it.
    for (const s of SIDES) {
      const middle = (b0 + b1) / 2;
      o.way("ramp", [s * (HALF + 2), middle, 0.16], [s * (HALF + 12), b1, 0.14], 2.4);
    }
    furnish(o, side, [-HALF, HALF], site.half - 0.6, 0.16);
  }
  o.way("crossing", [HALF - 1, -TRAM_HALF, 0.02], [HALF - 1, TRAM_HALF, 0.02], 4);
  return o;
}

/** The lane rises to the height of a platform. Lights stop the cars while people cross it. */
function raised(site: TramSite): Build | null {
  if (site.half < 7 || site.half > 11 || Math.min(...site.clear) < HALF + RAMP + 2) return null;
  const o = new Build();
  for (const side of SIDES) {
    const [b0, b1] = [side * TRAM_HALF, side * (site.half + 0.2)];
    o.floor("platform", [-HALF, HALF], span(b0, b1), 0.14);
    const middle = (b0 + b1) / 2;
    for (const s of SIDES) {
      o.way("ramp", [s * HALF, middle, 0.14], [s * (HALF + RAMP), middle, 0.03], Math.abs(b1 - b0));
    }
    // The shelter stands on the pavement, and the lights before the raised part.
    furnish(o, side, [-HALF, HALF], site.half + 2.6, 0.16);
    o.put("pole", -side * (HALF + RAMP), side * (site.half + 0.5), 0, 0.3, 0.3);
  }
  return o;
}

/** Nothing is built. You wait on the pavement and walk over the lane when the tram stands there. */
function road(site: TramSite): Build | null {
  if (site.half > 11 && !site.old) return null;
  const o = new Build();
  for (const side of SIDES) {
    o.floor(
      "refuge",
      [-HALF, HALF],
      span(side * (site.half + 0.2), side * (site.half + 2.6)),
      0.15,
    );
    furnish(o, side, [-HALF, HALF], site.half + 2.6, 0.15);
  }
  for (const s of SIDES) {
    if ((site.clear[s < 0 ? 0 : 1] as number) < HALF + ZEBRA) continue;
    const a = s * (HALF + 1);
    o.way("crossing", [a, -site.half - 0.6, 0], [a, site.half + 0.6, 0], ZEBRA);
  }
  return o;
}

/** The end of the line: buffers, and past them an easy way from one platform to the other. */
function lineEnd(site: TramSite): Build | null {
  const s = site.end;
  if (s === 0 || (site.clear[s < 0 ? 0 : 1] as number) < HALF + RAMP + ZEBRA + 1) return null;
  const wide = site.half < 12 ? Math.min(2.3, site.half - TRAM_HALF - 3) : 3.3;
  if (wide < 1.5) return null;
  const o = besideTracks(site, wide, site.half >= 12);
  wayOut(o, s, site, [TRAM_HALF, TRAM_HALF + wide]);
  for (const side of SIDES) o.put("buffer", s * (HALF + 3.4), side * APART.tram, 0, 0.8, 2.2);
  return o;
}

const OFTEN: Partial<Record<StationPlan, number>> = {
  boulevard: 1,
  thin: 0.8,
  // These two need a long piece of road, so where they fit they come up more often.
  staggered: 2.4,
  "island-stop": 2.4,
  cape: 1.1,
  raised: 1,
  road: 0.35,
};

/** One stop of a tram. There is always one that fits: a stop where nothing is built. */
export function layStop(site: TramSite, rng: Rng, before: StationPlan | undefined): Station {
  const make: Partial<Record<StationPlan, () => Build | null>> = {
    boulevard: () => boulevard(site),
    thin: () => (site.half < 12 ? thin(site) : null),
    staggered: () => staggered(site),
    "island-stop": () => islandStop(site),
    cape: () => cape(site),
    raised: () => raised(site),
    road: () => road(site),
  };
  const order = (Object.keys(make) as StationPlan[])
    .map((plan) => {
      let often = OFTEN[plan] as number;
      if (site.old && plan === "road") often *= 6;
      if (plan === before) often *= 0.25;
      return { plan, score: rng.next() / often };
    })
    .sort((a, b) => a.score - b.score);
  let made = lineEnd(site);
  let plan: StationPlan = made ? "end" : "road";
  for (const o of made ? [] : order) {
    made = make[o.plan]?.() ?? null;
    if (!made) continue;
    plan = o.plan;
    break;
  }
  const { floors, ways, things } = made ?? new Build();
  const apart = plan === "island-stop" ? 3.525 : APART.tram;
  return { ...site.base, plan, look: 0, rails: 0, apart, floors, ways, things };
}
