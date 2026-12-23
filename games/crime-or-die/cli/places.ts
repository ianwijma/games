/**
 * Finds places on a map by what they are, so a picture can be made again without knowing where it
 * was: "street:downtown", "park:forest", "bridge". Every place has the height of someone looking.
 */
import {
  AIRPORT,
  BUILDING,
  BUILDING_STRIDE,
  type City,
  DESIGNS,
  type Design,
  heightAt,
  PARK,
  PATH,
  type PlaceKind,
  ROAD,
  SHORE,
  SPOT,
  SPOT_STRIDE,
  Stream,
  THEMES,
  ZONES,
} from "../src/map/index";
import { polyAt } from "../src/map/lots";
import { hash } from "../src/map/num";
import { area, centroid, holds } from "../src/map/poly";

export interface Place {
  /** As you would ask for it: "alley:poor-side". */
  kind: string;
  x: number;
  y: number;
  /** Set when the place itself decides how much you want to see, like a whole park. */
  height?: number;
}

const nameOf = (list: Record<string, number>, value: number): string =>
  Object.keys(list).find((k) => list[k] === value) ?? String(value);

/** Things that do not fit in a picture of someone on foot. */
const BIG: Record<string, number> = {
  ship: 190,
  gantry: 130,
  crane: 130,
  goliath: 160,
  bigtank: 160,
  coal: 160,
  wheel: 120,
  coaster: 150,
  clubhouse: 90,
  lighthouse: 100,
  windmill: 80,
  jet: 90,
};

/** Every place on the map that has a name. */
export function allPlaces(city: City): Place[] {
  const out: Place[] = [];
  for (const island of city.islands) {
    out.push({ kind: "island", x: island.x, y: island.y, height: 1800 });
    const blocks = Array.from({ length: island.blocks.kind.length }, (_, b) =>
      polyAt(island.blocks, b),
    );
    const zoneAt = (x: number, y: number) => {
      const b = blocks.findIndex((p) => holds(p, x, y));
      return b < 0 ? "nowhere" : ZONES[island.blocks.kind[b] as number];
    };

    blocks.forEach((p, b) => {
      const zone = ZONES[island.blocks.kind[b] as number];
      p.x.forEach((x, i) => {
        const j = (i + 1) % p.x.length;
        const y = p.y[i] as number;
        const dx = (p.x[j] as number) - x;
        const dy = (p.y[j] as number) - y;
        const len = Math.hypot(dx, dy);
        const tag = p.tag[i] as number;
        if (len < 45 || tag === ROAD.none) return;
        const off = (city.widths[tag] as number) / 2;
        const road = nameOf(ROAD, tag);
        const at = { x: x + dx / 2 + (dy / len) * off, y: y + dy / 2 - (dx / len) * off };
        out.push({ kind: `street:${zone}`, ...at }, { kind: `road:${road}`, ...at });
        out.push({ kind: `corner:${zone}`, x, y });
      });
    });

    for (let i = 0; i < island.paths.kind.length; i++) {
      if (island.paths.kind[i] !== PATH.alley) continue;
      const [x, y] = centroid(polyAt(island.paths, i));
      out.push({ kind: `alley:${zoneAt(x, y)}`, x, y });
    }
    for (let l = 0; l < island.lots.kind.length; l++) {
      const p = polyAt(island.lots, l);
      const [x, y] = centroid(p);
      const park = island.lotPark[l] as number;
      const wide = Math.max(...p.y) - Math.min(...p.y);
      if (island.lots.kind[l] === AIRPORT) {
        out.push({ kind: "airport", x, y, height: Math.max(wide, 900) * 1.1 });
      } else if (park !== PARK.none) {
        const small = area(p) < 9000 ? "small-" : "";
        out.push({ kind: `park:${small}${nameOf(PARK, park)}`, x, y, height: wide * 1.1 });
      } else if ((island.lotBuilding[l] as number) < 0) {
        out.push({ kind: `empty:${ZONES[island.lots.kind[l] as number]}`, x, y });
      }
    }
    for (let b = 0; b < island.buildingKind.length; b++) {
      const at = (k: number) => island.buildings[b * BUILDING_STRIDE + k] as number;
      const front = at(BUILDING.depth) / 2 + 3;
      const place = {
        x: at(BUILDING.x) + at(BUILDING.uy) * front,
        y: at(BUILDING.y) - at(BUILDING.ux) * front,
      };
      const design = DESIGNS[island.buildingKind[b] as number] as Design;
      const wide = Math.max(at(BUILDING.width), at(BUILDING.depth));
      out.push(
        { kind: `building:${ZONES[island.buildingZone[b] as number]}`, ...place },
        {
          kind: `design:${design.name}`,
          x: at(BUILDING.x),
          y: at(BUILDING.y),
          height: Math.max(55, wide * 1.7),
        },
      );
    }
    for (let s = 0; s < island.spotKind.length; s++) {
      const name = nameOf(SPOT, island.spotKind[s] as number);
      out.push({
        kind: `spot:${name}`,
        x: island.spots[s * SPOT_STRIDE] as number,
        y: island.spots[s * SPOT_STRIDE + 1] as number,
        height: BIG[name],
      });
    }
    for (const d of island.districts) {
      const theme = THEMES[d.theme];
      if (!theme) continue;
      const slug = theme.name.toLowerCase().replaceAll(" ", "-");
      out.push({ kind: `district:${slug}`, x: d.x, y: d.y, height: 520 });
      const plot = blocks[d.landmark];
      if (!plot) continue;
      const [x, y] = centroid(plot);
      const size = Math.max(
        Math.max(...plot.x) - Math.min(...plot.x),
        Math.max(...plot.y) - Math.min(...plot.y),
      );
      out.push({ kind: `landmark:${theme.landmark}`, x, y, height: size * 0.95 });
    }
    for (const p of island.places) {
      const height = p.kind === "jump" || p.kind === "ramp" || p.kind === "jetty" ? 70 : 95;
      out.push({ kind: `place:${p.kind}`, x: p.x, y: p.y, height });
    }
    for (const s of island.transit.stops) {
      const height = s.system === "express" ? 130 : s.system === "bus" ? 70 : 95;
      out.push({ kind: `stop:${s.system}`, x: s.x, y: s.y, height });
    }
    // Every way to build a station or a tram stop. For the metro, look below the street.
    for (const s of island.transit.stations) {
      const system = island.transit.lines[s.line]?.system;
      const height = system === "metro" ? 135 : system === "express" ? 110 : 80;
      out.push({ kind: `station:${s.plan}`, x: s.x, y: s.y, height });
    }
    for (const line of island.transit.lines) {
      if (line.system === "metro") continue;
      // Halfway, and on the first crossing after that.
      const middle = Math.floor(line.path.length / 4) * 2;
      const [x, y] = [line.path[middle] as number, line.path[middle + 1] as number];
      out.push({ kind: `line:${line.system}`, x, y, height: 170 });
    }
    for (const k of island.transit.kerbs) {
      if (k.system !== "tram") out.push({ kind: `stairs:${k.system}`, x: k.x, y: k.y, height: 50 });
    }
    if (island.station >= 0) {
      const [x, y] = centroid(blocks[island.station] as (typeof blocks)[number]);
      out.push({ kind: "stop:bus-station", x, y, height: 170 });
    }
    // The highest spot, and the blocks on a real slope: 12 metres up over 80 metres, or more.
    let top = { x: 0, y: 0, up: 0 };
    blocks.forEach((p) => {
      const [x, y] = centroid(p);
      const up = (dx: number, dy: number) => heightAt(city.terrain, x + dx, y + dy);
      const climb = Math.hypot(up(40, 0) - up(-40, 0), up(0, 40) - up(0, -40));
      if (climb > 12) out.push({ kind: "hill:side", x, y, height: 260 });
      if (up(0, 0) > top.up) top = { x, y, up: up(0, 0) };
    });
    if (top.up > 0) {
      out.push(
        { kind: "hill:top", x: top.x, y: top.y, height: 260 },
        { kind: "hill:all", x: top.x, y: top.y, height: 1700 },
      );
    }
    for (const water of island.waters) {
      const s = new Stream(water);
      const [from, to] = water.town;
      const spot = (kind: string, at: number, height?: number) => {
        const [x, y] = s.spot(at, 0);
        out.push({ kind: `${water.kind}:${kind}`, x, y, height });
      };
      for (let i = from + 4; i < to - 2; i += 3) spot("middle", i, 230);
      spot("start", 1, 260);
      spot("mouth", to, 420);
      for (const r of water.ramps) spot("ramp", (r.top + r.foot) / 2, 110);
    }
    for (const c of island.crossings) {
      const kind = `crossing:${island.waters[c.water]?.kind}`;
      out.push({ kind, x: (c.ax + c.bx) / 2, y: (c.ay + c.by) / 2, height: 170 });
    }
    for (let i = 0; i < island.shoreKind.length; i += 3) {
      const at = (a: Float32Array, k: number) => a[i * 2 + k] as number;
      out.push({
        kind: `coast:${nameOf(SHORE, island.shoreKind[i] as number)}`,
        x: (at(island.shore, 0) + at(island.city, 0)) / 2,
        y: (at(island.shore, 1) + at(island.city, 1)) / 2,
      });
    }
  }
  for (const { line, kind } of city.bridges) {
    const n = line.length / 3;
    const at = (i: number) => ({ x: line[i * 3] as number, y: line[i * 3 + 1] as number });
    out.push(
      { kind: "bridge:middle", ...at(Math.floor(n / 2)) },
      // Where there is most to see: at a tower, not between them.
      {
        kind: `bridge:${kind}`,
        ...at(Math.round(n * (kind === "suspension" ? 0.25 : 0.5))),
        height: 190,
      },
      { kind: "bridge:end", ...at(0) },
      { kind: "bridge:end", ...at(n - 1) },
    );
  }
  return out;
}

/** All places of one kind in a fixed random order. "street" finds them in every zone. */
export function placesLike(places: Place[], wanted: string): Place[] {
  const mix = (i: number) => hash(i, 91, 7, 3);
  return places
    .filter((p) => p.kind === wanted || p.kind.startsWith(`${wanted}:`))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => mix(a.i) - mix(b.i))
    .map(({ p }) => p);
}

/** What a tour shows: every sort of place a player comes across. */
export const TOUR = [
  ...ZONES.filter((z) => z !== "parks").map((z) => `street:${z}`),
  "alley:downtown",
  "alley:poor-side",
  "alley:waterfront",
  "spot:fire",
  "spot:hatch",
  "park:sports",
  "park:walking",
  "park:forest",
  "coast:sand",
  "coast:quay",
  "coast:park",
  "coast:cliff",
  "coast:wall",
  "coast:rocks",
  "coast:marsh",
  ...["start", "middle", "mouth"].map((k) => `river:${k}`),
  ...["start", "middle", "ramp", "mouth"].map((k) => `channel:${k}`),
  "crossing:river",
  "crossing:channel",
  ...THEMES.map((t) => `landmark:${t.landmark}`),
  ...(
    "bank safehouse jetty hospital police chop-shop respray store jump ramp".split(
      " ",
    ) as PlaceKind[]
  ).map((kind) => `place:${kind}`),
  ...["tram", "express", "metro", "bus", "bus-station"].map((k) => `stop:${k}`),
  ...["tram", "express"].map((k) => `line:${k}`),
  "stairs:metro",
  "hill:all",
  "hill:top",
  "hill:side",
  "airport",
  "design:terminal",
  "spot:jet",
  "spot:propplane",
  "bridge:middle",
  "bridge:end",
  "road:highway",
  "road:boulevard",
  "corner:downtown",
  "corner:suburbs",
  "building:suburbs",
  "building:rich-side",
  "building:industry",
  "building:countryside",
  ...ZONES.filter((z) => z !== "parks").map((z) => `empty:${z}`),
  ...(
    "wheel coaster boat ship gantry bigtank goliath coal lighthouse crane stall canopy grave " +
    "terrace rack roofbar poolroof clubhouse skatepark"
  )
    .split(" ")
    .map((s) => `spot:${s}`),
  "design:strip-mall",
  "design:supermarket",
  ...["suspension", "cable-stayed", "arch", "truss", "lift", "causeway"].map((k) => `bridge:${k}`),
];
