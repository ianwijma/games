/** The map maker: settings in, city out. The same settings always give exactly the same city. */
import { Code } from "./code";
import { coastOf, layIslands, makeWarp, placeIslands } from "./islands";
import { buildLots } from "./lots";
import { hash, hashText } from "./num";
import { layReserve, reserveGround } from "./reserve";
import { layRich, richGround } from "./richisland";
import { layRough, roughGround } from "./rough";
import { numberOf, type Settings } from "./settings";
import { layStreets } from "./streets";
import { FLAT } from "./terrain";
import { CAR_WIDTH, THINGS } from "./things";
import type { City, Coast, Ground, Island, Step, Widths } from "./types";

/** Each step gets its own seed, so a reroll of one leaves the dice of the others alone. */
function seedOf(settings: Settings, step: string): number {
  return hash(
    hashText(String(settings.seed)),
    hashText(step),
    numberOf(settings, `reroll-${step}`),
    1,
  );
}

/**
 * Hands out each part of the city as soon as it is ready, so it can be drawn while it grows. What it
 * hands out with `built` is no longer used here, so that can be given away instead of copied.
 * `rough`: also hands out the coasts as soon as the islands have a place, as one step before all others. The city is the same with it.
 */
export function* generate(settings: Settings, { rough = false } = {}): Generator<Step, void> {
  const widths: Widths = [
    0,
    numberOf(settings, "highway-width"),
    numberOf(settings, "boulevard-width"),
    numberOf(settings, "avenue-width"),
    numberOf(settings, "street-width"),
  ];
  const pavement = numberOf(settings, "pavement-width");
  const coastSeed = seedOf(settings, "islands");
  const seeds = {
    roads: seedOf(settings, "roads"),
    zones: seedOf(settings, "zones"),
    districts: seedOf(settings, "districts"),
    streets: seedOf(settings, "streets"),
    transit: seedOf(settings, "transit"),
  };
  const bent = makeWarp(settings, coastSeed);
  const placed = placeIslands(settings, coastSeed);
  if (rough) {
    const coasts = placed.plans.map((plan) => coastOf(plan, bent, widths));
    yield { type: "coast", coasts, bridges: [], terrain: FLAT, widths, pavement, rough };
  }
  const layout = layIslands(
    settings,
    { coast: coastSeed, roads: seeds.roads, hills: seedOf(settings, "hills") },
    bent,
    widths,
    placed,
  );
  const { plans, coasts, bridges, whole: terrain } = layout;
  const code = new Code();
  /** The same, as if there were no islands without a bridge. Those come last. */
  const own = coasts.filter((c) => !c.far);
  const root = own.length < coasts.length ? new Code() : null;
  for (const c of coasts) code.coast(c);
  for (const c of own) root?.coast(c);
  code.both(root, (c) => {
    for (const b of bridges) c.bridge(b);
  });
  code.terrain(terrain);
  root?.terrain(layout.terrain);
  yield { type: "coast", coasts, bridges, terrain, widths, pavement };
  const buildingSeed = seedOf(settings, "buildings");
  for (const plan of plans) {
    // Some islands without a bridge have a map maker of their own.
    if (plan.far?.parts.includes("nature")) {
      const coast = coasts[plan.index] as Coast;
      const ground = reserveGround(settings, plan, coast, layout.warp, buildingSeed);
      code.ground(ground);
      yield { type: "ground", ground };
      const built = layReserve(settings, plan, coasts, terrain, buildingSeed);
      code.built(built);
      yield { type: "built", built };
      continue;
    }
    if (plan.far?.parts.includes("prison")) {
      const coast = coasts[plan.index] as Coast;
      const ground = roughGround(settings, plan, coast, layout.warp);
      code.ground(ground);
      yield { type: "ground", ground };
      const built = layRough(settings, plan, coasts, buildingSeed);
      code.built(built);
      yield { type: "built", built };
      continue;
    }
    if (plan.far) {
      const coast = coasts[plan.index] as Coast;
      const { warp } = layout;
      const ground = richGround(settings, plan, coast, warp, widths, buildingSeed);
      code.ground(ground);
      yield { type: "ground", ground };
      const built = layRich(settings, plan, coasts, warp, widths, buildingSeed);
      code.built(built);
      yield { type: "built", built };
      continue;
    }
    const ground = layStreets(settings, plan, seeds, layout, widths);
    code.both(root, (c) => c.ground(ground));
    yield { type: "ground", ground };
    const built = buildLots(
      settings,
      plan,
      own,
      bridges,
      ground,
      layout.terrain,
      widths,
      buildingSeed,
      pavement,
    );
    code.both(root, (c) => c.built(built));
    yield { type: "built", built };
  }
  const city = {
    bridges,
    terrain,
    widths,
    pavement,
    parkedOver: Math.min(
      (numberOf(settings, "parked-on-pavement") / 100) * CAR_WIDTH,
      pavement * 0.5,
    ),
    trafficLights: numberOf(settings, "traffic-lights"),
    thingSeed: seedOf(settings, "things"),
    thingCounts: THINGS.map((t) => Math.round(numberOf(settings, t.setting))),
    code: code.text,
    ...(root && { root: root.text }),
  };
  yield { type: "done", city };
}

/** Puts the parts that `generate` hands out together again. */
export class Assembly {
  private coasts: Coast[] = [];
  private grounds: Ground[] = [];
  private readonly islands: Island[] = [];
  /** The city, once the last step is in. */
  add(step: Step): City | null {
    switch (step.type) {
      case "coast":
        this.coasts = step.coasts;
        this.islands.length = 0;
        return null;
      case "ground":
        this.grounds.push(step.ground);
        return null;
      case "built": {
        const ground = this.grounds.shift() as Ground;
        const coast = this.coasts[ground.index] as Coast;
        this.islands.push({ ...coast, ...ground, ...step.built });
        return null;
      }
      case "done":
        return { ...step.city, islands: this.islands };
    }
  }
}

/** A finished city in the parts that `generate` hands out, for whoever takes a map in part by part. */
export function* stepsOf({ islands, ...city }: City): Generator<Step, void> {
  const { bridges, terrain, widths, pavement } = city;
  yield { type: "coast", coasts: islands, bridges, terrain, widths, pavement };
  for (const island of islands) {
    yield { type: "ground", ground: island };
    yield { type: "built", built: island };
  }
  yield { type: "done", city };
}

/** The whole city at once, for the game and the tests. */
export function makeCity(settings: Settings): City {
  const parts = new Assembly();
  for (const step of generate(settings)) {
    const city = parts.add(step);
    if (city) return city;
  }
  throw new Error("The map maker stopped halfway");
}
