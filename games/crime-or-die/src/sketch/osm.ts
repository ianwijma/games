/**
 * A real place as a sketch, from OpenStreetMap data (ODbL: the credit has to stay on the screen).
 * This file only asks the question and reads the answer. Who fetches it, and from where, is up to the
 * page or the CLI.
 */
import { ZONES, type ZoneName } from "../map/settings";
import { ROAD } from "../map/types";
import { type Building, guessFrom } from "./guess";
import { LIMIT, type Ring, type Shape, type Sketch, type SketchRoad, simpler } from "./sketch";

export const CREDIT = "© OpenStreetMap contributors";

export interface Place {
  name: string;
  lat: number;
  lon: number;
  /** Metres in the real world. */
  width: number;
  height: number;
  /** How many metres of map one real metre becomes. Game roads are wide, so old towns need more. */
  stretch: number;
}

const EARTH = 111_320;

/** South, west, north, east. */
export function boxOf({ lat, lon, width, height }: Place): [number, number, number, number] {
  const up = height / 2 / EARTH;
  const side = width / 2 / (EARTH * Math.cos((lat * Math.PI) / 180));
  return [lat - up, lon - side, lat + up, lon + side];
}

const ROADS =
  "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian";
const LAND =
  "forest|grass|meadow|recreation_ground|village_green|cemetery|allotments|farmland|farmyard|" +
  "orchard|vineyard|greenhouse_horticulture|industrial|port|railway|quarry|depot|landfill";
const LEISURE = "park|garden|golf_course|nature_reserve|pitch|sports_centre|common|stadium";

/**
 * The question for an Overpass server: only what the sketch uses. Of buildings, most of the data by
 * far, it asks for the size and the kind and not for the outline.
 */
export function question(place: Place): string {
  const [s, w, n, e] = boxOf(place).map((v) => v.toFixed(5));
  const area = [
    `["natural"~"^(water|beach|wood|scrub|heath|grassland|wetland)$"]`,
    `["waterway"~"^(riverbank|dock)$"]`,
    `["landuse"~"^(${LAND}|basin|reservoir)$"]`,
    `["leisure"~"^(${LEISURE})$"]`,
    `["amenity"="grave_yard"]`,
    `["highway"="pedestrian"]["area"="yes"]`,
    `["place"="square"]`,
  ];
  return `[out:json][timeout:60][maxsize:268435456][bbox:${s},${w},${n},${e}];(
way["highway"~"^(${ROADS})(_link)?$"]["area"!="yes"];
way["natural"="coastline"];
${area.map((a) => `way${a};relation["type"="multipolygon"]${a};`).join("\n")}
node["place"~"^(suburb|quarter|neighbourhood)$"];
);out geom qt;
(way["building"];relation["building"];);out tags bb qt;`;
}

interface Spot {
  lat: number;
  lon: number;
}
interface Element {
  type: "node" | "way" | "relation";
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  nodes?: number[];
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  geometry?: (Spot | null)[];
  members?: { type: string; role: string; geometry?: (Spot | null)[] }[];
}

const CLASS: Record<string, number> = {
  motorway: ROAD.highway,
  trunk: ROAD.boulevard,
  primary: ROAD.boulevard,
  secondary: ROAD.avenue,
  tertiary: ROAD.avenue,
};

const has = (words: string, value: string | undefined): boolean =>
  value !== undefined && words.split("|").includes(value);

/**
 * Which tags mean which zone. A later line lies on top of an earlier one: a park on a meadow, a pond's
 * reeds in the park. Homes and shops are not here: `guess.ts` works those out from the buildings.
 */
const GROUND: [ZoneName, (t: Record<string, string>) => boolean][] = [
  [
    "countryside",
    (t) => has("farmland|farmyard|orchard|vineyard|greenhouse_horticulture|allotments", t.landuse),
  ],
  ["industry", (t) => has("industrial|port|quarry|depot|landfill", t.landuse)],
  ["railway", (t) => t.landuse === "railway"],
  ["parks", (t) => has(LEISURE, t.leisure) || has("recreation_ground|village_green", t.landuse)],
  ["grassland", (t) => has("grass|meadow", t.landuse) || has("grassland|heath", t.natural)],
  ["woodland", (t) => t.landuse === "forest" || has("wood|scrub", t.natural)],
  ["wetland", (t) => t.natural === "wetland"],
  ["cemetery", (t) => t.landuse === "cemetery" || t.amenity === "grave_yard"],
  ["square", (t) => t.place === "square" || t.highway === "pedestrian"],
];

/** The line in `GROUND`, or -1. */
const groundOf = (t: Record<string, string>): number =>
  GROUND.reduce((found, [, is], line) => (is(t) ? line : found), -1);

/** A strip of grass along a road, or somebody's garden, is not a zone. In square metres. */
const LEAST = 500;

const isWater = (t: Record<string, string>): boolean =>
  t.natural === "water" || t.waterway !== undefined || has("basin|reservoir", t.landuse);

const same = (a: Ring, i: number, b: Ring, j: number): boolean =>
  a.at(i) === b.at(j) && a.at(i + 1) === b.at(j + 1);
const reversed = (r: Ring): Ring => {
  const out: Ring = [];
  for (let i = r.length - 2; i >= 0; i -= 2) out.push(r[i] as number, r[i + 1] as number);
  return out;
};

/** Twice the area of a ring. More than 0 when it runs clockwise on the screen. */
function signedArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    a += (r[j] as number) * (r[i + 1] as number) - (r[i] as number) * (r[j + 1] as number);
  }
  return a;
}

/** Loose lines that share their ends, as closed rings. A line that never closes is left out. */
export function closeRings(lines: Ring[]): Ring[] {
  const left = lines.filter((l) => l.length >= 4);
  const out: Ring[] = [];
  while (left.length > 0) {
    let ring = left.pop() as Ring;
    while (!same(ring, 0, ring, -2)) {
      const next = left.findIndex((l) => same(ring, -2, l, 0) || same(ring, -2, l, -2));
      if (next < 0) break;
      const [line] = left.splice(next, 1) as [Ring];
      ring = [...ring, ...(same(ring, -2, line, 0) ? line : reversed(line)).slice(2)];
    }
    if (same(ring, 0, ring, -2) && ring.length >= 8) out.push(ring.slice(0, -2));
  }
  return out;
}

/** The part of a line inside a frame, in as many pieces as it takes. */
export function insideFrame(line: Ring, hw: number, hh: number): Ring[] {
  const out: Ring[] = [];
  let now: Ring = [];
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
    let [from, to] = [0, 1];
    for (const [p, d, h] of [
      [ax, bx - ax, hw],
      [ay, by - ay, hh],
    ] as const) {
      if (d === 0) {
        if (p < -h || p > h) to = -1;
        continue;
      }
      const [t0, t1] = d > 0 ? [(-h - p) / d, (h - p) / d] : [(h - p) / d, (-h - p) / d];
      from = Math.max(from, t0);
      to = Math.min(to, t1);
    }
    if (from >= to) {
      if (now.length > 0) out.push(now);
      now = [];
      continue;
    }
    if (from > 0 && now.length > 0) {
      out.push(now);
      now = [];
    }
    if (now.length === 0) now.push(ax + (bx - ax) * from, ay + (by - ay) * from);
    now.push(ax + (bx - ax) * to, ay + (by - ay) * to);
    if (to < 1) {
      out.push(now);
      now = [];
    }
  }
  if (now.length > 0) out.push(now);
  return out;
}

/**
 * The sea, from coastlines. They always have land on their left and water on their right, but they
 * only run through the frame; this walks along the frame to close them.
 */
export function seaFrom(coast: Ring[], hw: number, hh: number): Shape[] {
  // Pieces of one coast first become one line, or the loose ends in the middle go nowhere.
  const lines = coast.filter((l) => l.length >= 4);
  for (let i = 0; i < lines.length; ) {
    const a = lines[i] as Ring;
    const j = lines.findIndex((b, k) => k !== i && same(a, -2, b, 0));
    if (j < 0 || same(a, 0, a, -2)) {
      i++;
      continue;
    }
    lines[i] = [...a, ...(lines[j] as Ring).slice(2)];
    lines.splice(j, 1);
    i = 0;
  }
  const round = 4 * (hw + hh);
  /** How far along the frame, clockwise on the screen from the top left corner. */
  const along = (x: number, y: number): number => {
    const near = 0.5;
    if (y < -hh + near) return x + hw;
    if (x > hw - near) return 2 * hw + y + hh;
    if (y > hh - near) return 2 * hw + 2 * hh + (hw - x);
    return 4 * hw + 2 * hh + (hh - y);
  };
  const corners = [0, 2 * hw, 2 * hw + 2 * hh, 4 * hw + 2 * hh];
  const cornerAt: Ring[] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  const islands: Ring[] = [];
  const open: Ring[] = [];
  for (const line of lines) {
    const pieces = insideFrame(line, hw, hh);
    const whole =
      pieces.length === 1 && same(line, 0, line, -2) && pieces[0]?.length === line.length;
    if (whole) islands.push(line.slice(0, -2));
    else {
      // A closed line that leaves the frame starts somewhere inside: join its two halves again.
      const [first, last] = [pieces[0], pieces[pieces.length - 1]];
      if (first && last && first !== last && same(line, 0, line, -2) && same(last, -2, first, 0)) {
        pieces[0] = [...last, ...first.slice(2)];
        pieces.pop();
      }
      for (const p of pieces) {
        const edge = (x: number, y: number) => Math.abs(x) > hw - 0.5 || Math.abs(y) > hh - 0.5;
        // A coast that stops in the middle of nowhere is a hole in the data.
        if (edge(p[0] as number, p[1] as number) && edge(p.at(-2) as number, p.at(-1) as number))
          open.push(p);
      }
    }
  }
  const seas: Ring[] = [];
  const ends = open.map((l) => ({
    from: along(l[0] as number, l[1] as number),
    to: along(l.at(-2) as number, l.at(-1) as number),
  }));
  const used = new Set<number>();
  for (let first = 0; first < open.length; first++) {
    if (used.has(first)) continue;
    const ring: Ring = [];
    let at = first;
    while (!used.has(at)) {
      used.add(at);
      ring.push(...(open[at] as Ring));
      // Water is on the right. Leaving the frame, that is further round it, clockwise.
      const here = (ends[at] as (typeof ends)[number]).to;
      const ahead = (v: number) => (v - here + round) % round;
      let next = first;
      for (let k = 0; k < open.length; k++) {
        if (used.has(k) && k !== first) continue;
        if (ahead((ends[k] as (typeof ends)[number]).from) < ahead(ends[next]?.from ?? 0)) next = k;
      }
      const stop = ahead((ends[next] as (typeof ends)[number]).from);
      corners
        .map((c, k) => ({ far: ahead(c), at: cornerAt[k] as Ring }))
        .filter((c) => c.far > 0 && c.far < stop)
        .sort((a, b) => a.far - b.far)
        .forEach((c) => {
          ring.push(...c.at);
        });
      at = next;
    }
    if (ring.length >= 6) seas.push(ring);
  }
  // With y down, land on the left of a ring means it runs the negative way round.
  const lands = islands.filter((r) => signedArea(r) < 0);
  const lakes = islands.filter((r) => signedArea(r) >= 0);
  if (seas.length === 0 && lands.length > 0) seas.push(cornerAt.flat());
  // One shape: inside it every next ring turns water into land and back.
  return seas.length + lakes.length === 0 ? [] : [[...seas, ...lands], ...lakes.map((l) => [l])];
}

/** Streets in the data are cut up at every crossing and name change. This glues them together. */
function joined(roads: { road: number; line: Ring; from: number; to: number }[]): SketchRoad[] {
  const at = new Map<number, number[]>();
  const note = (node: number, i: number) => {
    const known = at.get(node);
    if (known) known.push(i);
    else at.set(node, [i]);
  };
  roads.forEach((r, i) => {
    note(r.from, i);
    note(r.to, i);
  });
  const gone = new Set<number>();
  for (const [node, both] of at) {
    if (both.length !== 2) continue;
    const [i, j] = both as [number, number];
    const [a, b] = [roads[i], roads[j]];
    if (!a || !b || i === j || a.road !== b.road) continue;
    const head = a.to === node ? a.line : reversed(a.line);
    const tail = b.from === node ? b.line : reversed(b.line);
    const far = b.from === node ? b.to : b.from;
    roads[i] = {
      road: a.road,
      line: [...head, ...tail.slice(2)],
      from: a.to === node ? a.from : a.to,
      to: far,
    };
    gone.add(j);
    const others = at.get(far);
    if (others) others[others.indexOf(j)] = i;
  }
  return roads.filter((_, i) => !gone.has(i)).map(({ road, line }) => ({ road, line }));
}

/** Reads an answer to `question`. */
export function sketchOf(place: Place, answer: unknown): Sketch {
  const elements = (answer as { elements?: Element[] }).elements ?? [];
  const width = Math.min(LIMIT.most, place.width * place.stretch);
  const height = Math.min(LIMIT.most, place.height * place.stretch);
  const [hw, hh] = [width / 2, height / 2];
  const sx = EARTH * Math.cos((place.lat * Math.PI) / 180) * place.stretch;
  const sy = EARTH * place.stretch;
  const tidy = (v: number) => Math.round(v * 10) / 10;
  const ringOf = (points: (Spot | null)[] | undefined): Ring =>
    (points ?? []).flatMap((p) =>
      p ? [tidy((p.lon - place.lon) * sx), tidy((place.lat - p.lat) * sy)] : [],
    );
  const touches = (ring: Ring): boolean => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i] as number);
      x1 = Math.max(x1, ring[i] as number);
      y0 = Math.min(y0, ring[i + 1] as number);
      y1 = Math.max(y1, ring[i + 1] as number);
    }
    return x0 < hw && x1 > -hw && y0 < hh && y1 > -hh;
  };
  const roads: { road: number; line: Ring; from: number; to: number }[] = [];
  const coast: Ring[] = [];
  const buildings: Building[] = [];
  const grounds: { line: number; shape: Shape }[] = [];
  const sketch: Sketch = {
    name: place.name,
    width: Math.round(width),
    height: Math.round(height),
    base: "land",
    roads: [],
    areas: [],
    cuts: [],
    beaches: [],
    names: [],
    credit: CREDIT,
  };
  for (const e of elements) {
    const t = e.tags ?? {};
    if (e.type === "node") {
      const [x, y] = ringOf([{ lat: e.lat ?? 0, lon: e.lon ?? 0 }]) as [number, number];
      if (t.name && Math.abs(x) < hw && Math.abs(y) < hh) sketch.names.push({ text: t.name, x, y });
      continue;
    }
    if (t.building && !e.geometry && !e.members) {
      if (!e.bounds) continue;
      const { minlat, minlon, maxlat, maxlon } = e.bounds;
      const [x0, y0, x1, y1] = ringOf([
        { lat: maxlat, lon: minlon },
        { lat: minlat, lon: maxlon },
      ]) as [number, number, number, number];
      // Most houses stand at an angle in the box round them.
      const size = (((x1 - x0) * (y1 - y0)) / place.stretch ** 2) * 0.65;
      const floors = Number.parseFloat(t["building:levels"] ?? "") || 0;
      const high = Number.parseFloat(t.height ?? "") || 0;
      buildings.push({
        x: (x0 + x1) / 2,
        y: (y0 + y1) / 2,
        wide: x1 - x0,
        deep: y1 - y0,
        size,
        floors: floors || high / 3.2,
        kind: t.building,
      });
      continue;
    }
    if (t.highway && t.area !== "yes" && e.type === "way") {
      // Under the ground is not on this map.
      if (t.tunnel && t.tunnel !== "no") continue;
      const line = ringOf(e.geometry);
      if (line.length < 4 || !touches(line)) continue;
      const [from, to] = [e.nodes?.[0] ?? -1, e.nodes?.at(-1) ?? -2];
      // A slip road is one lane wide, whatever it leads to.
      const road = CLASS[t.highway] ?? ROAD.street;
      roads.push({ road, line, from, to });
      continue;
    }
    if (t.natural === "coastline") {
      coast.push(ringOf(e.geometry));
      continue;
    }
    const rings =
      e.type === "way"
        ? closeRings([ringOf(e.geometry)])
        : closeRings(
            (e.members ?? []).filter((m) => m.type === "way").map((m) => ringOf(m.geometry)),
          );
    const shape = rings.map((r) => simpler(r, 1)).filter((r) => r.length >= 6);
    if (!shape.some(touches)) continue;
    if (isWater(t)) sketch.cuts.push(shape);
    else if (t.natural === "beach") sketch.beaches.push(shape);
    else {
      const line = groundOf(t);
      const size = shape.reduce((most, r) => Math.max(most, Math.abs(signedArea(r)) / 2), 0);
      const least = t.leisure === "garden" ? LEAST * 5 : LEAST;
      if (line >= 0 && size > least * place.stretch ** 2) grounds.push({ line, shape });
    }
  }
  sketch.cuts.push(...seaFrom(coast, hw, hh));
  sketch.areas = grounds
    .sort((a, b) => a.line - b.line)
    .map(({ line, shape }) => ({
      zone: ZONES.indexOf((GROUND[line] as (typeof GROUND)[number])[0]),
      shape,
    }));
  if (buildings.length > 0) sketch.guess = guessFrom(buildings, width, height, place.stretch);
  sketch.roads = joined(roads).flatMap(({ road, line }) =>
    // A bit past the edge, so the road runs right up to it.
    insideFrame(simpler(line, 0.8), hw + 30, hh + 30).map((part) => ({
      road,
      line: part.map(tidy),
    })),
  );
  return sketch;
}
