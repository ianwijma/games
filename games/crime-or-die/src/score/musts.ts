/** What a map must have, or it is no good. */
import { holds, type Poly } from "../map/poly";
import { numberOf, type Settings, ZONES } from "../map/settings";
import { Stream } from "../map/stream";
import type { City } from "../map/types";
import { at, type Finding, type Land, type Spot } from "./common";

/** All main roads of an island hang together. */
export function whole(lands: Land[]): Finding {
  const spots: Spot[] = [];
  for (const { ways, hub } of lands) {
    const { far: cost } = ways.from(hub, () => 1);
    for (let k = 0; k < ways.count; k++) if (cost[k] === Infinity) spots.push(at(ways, k));
  }
  return {
    area: "Roads",
    name: "Every road can be reached",
    why: "No part of an island is cut off from the rest.",
    found: spots.length === 0 ? "yes" : `${spots.length} points cut off`,
    wanted: "yes",
    score: spots.length === 0 ? 1 : 0,
    spots,
  };
}

/** You can drive from every island to every other one. One that is meant to have no bridge has a ferry instead. */
export function joined(city: City, lands: Land[]): Finding {
  const seen = new Set([lands[0]?.island.index ?? 0]);
  for (let k = 0; k < city.islands.length; k++) {
    for (const { from, to } of city.bridges) {
      if (seen.has(from)) seen.add(to);
      if (seen.has(to)) seen.add(from);
    }
  }
  const lost = city.islands.filter((i) => !i.far && !seen.has(i.index));
  return {
    area: "Roads",
    name: "Bridges to every island",
    why: "A boat is a choice, not the only way.",
    found: lost.length === 0 ? "yes" : `${lost.length} without one`,
    wanted: "yes",
    score: lost.length === 0 ? 1 : 0,
    spots: lost,
  };
}

export function zones(lands: Land[], settings: Settings): Finding {
  const missing: Spot[] = [];
  const names = new Set<string>();
  for (const { island, blocks } of lands) {
    // One without a bridge is of one kind, and that kind is nowhere else.
    if (island.far) continue;
    for (const zone of ZONES) {
      if (zone === "ultra-rich") continue;
      const share = settings[`${zone}-share`];
      if (typeof share === "number" && share < 4) continue;
      if (zone === "airport" && (island.index > 0 || settings.airports === 0)) continue;
      if (blocks.some((b) => b.zone === zone)) continue;
      missing.push(island);
      names.add(zone);
    }
  }
  return {
    area: "Zones",
    name: "Every zone is there",
    why: "Each island has a downtown, homes, industry, a beach side and so on.",
    found: missing.length === 0 ? "yes" : `no ${[...names].join(", ")}`,
    wanted: "yes",
    score: missing.length === 0 ? 1 : 0,
    spots: missing,
  };
}

export function rivers(lands: Land[]): Finding {
  const spots: Spot[] = [];
  for (const { island } of lands) {
    const shore: Poly = { x: [], y: [], tag: [] };
    for (let i = 0; i < island.shore.length; i += 2) {
      shore.x.push(island.shore[i] as number);
      shore.y.push(island.shore[i + 1] as number);
    }
    for (const water of island.waters) {
      const s = new Stream(water);
      const [x, y] = s.spot(s.count - 1, 0);
      if (holds(shore, x, y)) spots.push({ x, y });
    }
  }
  return {
    area: "Land",
    name: "Rivers reach the sea",
    why: "A boat can always get in and out.",
    found: spots.length === 0 ? "yes" : `${spots.length} do not`,
    wanted: "yes",
    score: spots.length === 0 ? 1 : 0,
    spots,
  };
}

export function basics(lands: Land[], settings: Settings): Finding {
  const wanted = (
    [
      ["bank", "bank-density"],
      ["safehouse", "safehouses"],
      ["hospital", "emergency-services"],
      ["police", "emergency-services"],
      ["chop-shop", "car-services"],
      ["respray", "car-services"],
      ["store", "stores"],
    ] as const
  ).filter(([, name]) => numberOf(settings, name) > 0);
  const lacking = new Set<string>();
  const spots = lands.flatMap(({ island }) => {
    const gone = wanted.filter(([kind]) => !island.places.some((p) => p.kind === kind));
    for (const [kind] of gone) lacking.add(kind);
    return gone.length > 0 ? [island] : [];
  });
  return {
    area: "Places",
    name: "Every island has the basics",
    why: "A bank, a safehouse, a hospital, police, stores, a chop shop and a respray.",
    found: spots.length === 0 ? "yes" : `no ${[...lacking].join(", ")}`,
    wanted: "yes",
    score: spots.length === 0 ? 1 : 0,
    spots,
  };
}
