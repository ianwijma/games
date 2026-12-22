/// <reference types="node" />
/** The generator: determinism, the start area, random access, regional patches, any side. */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type ChunkTerrain,
  discReachesPit,
  GENERATOR_VERSION,
  GROUND,
  generateChunk,
  generateTile,
  inDisc,
  type Lookup,
  noiseGround,
  OVERLAY_TREE,
  observeLookups,
  pitCentre,
  type RegionPatch,
  regionPatches,
  startPatches,
  type WorldSettings,
} from "./gen";
import { WORLD } from "./tuning";

const SMALL: WorldSettings = { side: 128, orePlenty: "normal" };

/** FNV-1a over every byte of every chunk, in chunk order. */
function mapHash(seed: number, settings: WorldSettings): number {
  let h = 0x811c9dc5;
  const feed = (n: number) => {
    h = Math.imul(h ^ (n & 0xff), 0x01000193);
    h = Math.imul(h ^ ((n >>> 8) & 0xff), 0x01000193);
  };
  const chunks = settings.side / 16;
  for (let cy = 0; cy < chunks; cy++) {
    for (let cx = 0; cx < chunks; cx++) {
      const c = generateChunk(seed, cx, cy, settings);
      for (let i = 0; i < 256; i++) {
        feed(c.ground[i] as number);
        feed(c.overlay[i] as number);
        feed(c.amount[i] as number);
      }
    }
  }
  return h >>> 0;
}

/** A reader over the chunks of one seed, made on demand. */
function reader(seed: number, settings: WorldSettings) {
  const cache = new Map<string, ChunkTerrain>();
  return (x: number, y: number) => {
    const cx = Math.floor(x / 16);
    const cy = Math.floor(y / 16);
    const key = `${cx},${cy}`;
    let chunk = cache.get(key);
    if (!chunk) {
      chunk = generateChunk(seed, cx, cy, settings);
      cache.set(key, chunk);
    }
    const i = (y - cy * 16) * 16 + (x - cx * 16);
    return {
      ground: chunk.ground[i] as number,
      overlay: chunk.overlay[i] as number,
      amount: chunk.amount[i] as number,
    };
  };
}

/** The start-area rules for one seed (d39), written from the spec, not from the generator. */
function checkStartArea(seed: number, settings = SMALL): string[] {
  const problems: string[] = [];
  const at = reader(seed, settings);
  const c = settings.side / 2;
  let trees = 0;
  for (let y = c - 28; y <= c + 28; y++) {
    for (let x = c - 28; x <= c + 28; x++) {
      const d2 = (x - c) * (x - c) + (y - c) * (y - c);
      if (d2 > 28 * 28) continue;
      const t = at(x, y);
      if (d2 <= 144 && (t.ground !== GROUND || t.overlay !== 0)) {
        problems.push(`seed ${seed}: ${x},${y} is not bare ground inside 12`);
      }
      if (t.overlay === OVERLAY_TREE) trees++;
    }
  }
  if (trees < 20) problems.push(`seed ${seed}: only ${trees} trees within 28`);
  const start = startPatches(seed, settings);
  start.ore.forEach((p, kind) => {
    const dx = p.cx - c;
    const dy = p.cy - c;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (p.r < 3 || p.r > 4) problems.push(`seed ${seed}: kind ${kind} radius ${p.r}`);
    if (dist < 13 + p.r || dist > 28 - p.r) problems.push(`seed ${seed}: kind ${kind} at ${dist}`);
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const within = angle - kind * 90;
    if (within < 20 || within > 70) problems.push(`seed ${seed}: kind ${kind} at angle ${angle}`);
    let count = 0;
    for (let y = p.cy - p.r; y <= p.cy + p.r; y++) {
      for (let x = p.cx - p.r; x <= p.cx + p.r; x++) {
        if (!inDisc(p, x, y)) continue;
        const t = at(x, y);
        const d2 = (x - c) * (x - c) + (y - c) * (y - c);
        if (t.overlay !== kind + 1 || t.ground !== GROUND) {
          problems.push(`seed ${seed}: start patch ${kind} tile ${x},${y} is not its ore`);
        } else if (d2 <= 144 || d2 > 784) {
          problems.push(`seed ${seed}: start patch ${kind} tile ${x},${y} out of range`);
        } else {
          count++;
        }
      }
    }
    if (count < 29) problems.push(`seed ${seed}: kind ${kind} has ${count} ore tiles`);
  });
  return problems;
}

/** FNV-1a hash of seed 1's whole small map. Moves only with a new GENERATOR_VERSION. */
const GOLDEN_SEED_1 = 3723857434;

const SEEDS_200 = Array.from({ length: 200 }, (_, i) => i + 1);

describe("generator: determinism and the golden hash", () => {
  it("gives the same chunks for the same seed, other chunks for another seed", () => {
    const a = generateChunk(7, 3, 4, SMALL);
    const b = generateChunk(7, 3, 4, SMALL);
    expect(a).toEqual(b);
    expect(generateChunk(8, 3, 4, SMALL)).not.toEqual(a);
  });

  it("matches the golden hash of seed 1 (a change here needs GENERATOR_VERSION + 1)", () => {
    expect(GENERATOR_VERSION).toBe(3);
    expect(mapHash(1, SMALL)).toBe(GOLDEN_SEED_1);
  });

  it("uses only 32-bit integer hashing and plain arithmetic in src/gen", () => {
    const dir = new URL("./gen/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(2);
    for (const f of files) {
      const source = readFileSync(new URL(f, dir), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      const maths = [...source.matchAll(/Math\.(\w+)/g)].map((m) => m[1]);
      for (const name of maths) {
        expect(["imul", "floor", "min", "max", "abs"], `${f} uses Math.${name}`).toContain(name);
      }
      expect(source, `${f} uses **`).not.toMatch(/\*\*/);
      expect(source, `${f} reads Date`).not.toMatch(/\bDate\b/);
    }
  });
});

describe("generator: the start area (d39)", () => {
  it("holds for 200 seeds", { timeout: 120_000 }, () => {
    const problems = SEEDS_200.flatMap((seed) => checkStartArea(seed));
    expect(problems.slice(0, 10)).toEqual([]);
  });
});

describe("generator: the world has some of everything", () => {
  it("makes water, mountains, trees and every ore in sensible shares on 20 seeds", () => {
    const shares = { water: 0, mountain: 0, tree: 0 };
    const ore = [0, 0, 0, 0];
    for (let seed = 1; seed <= 20; seed++) {
      for (let cy = 0; cy < 8; cy++) {
        for (let cx = 0; cx < 8; cx++) {
          const chunk = generateChunk(seed, cx, cy, SMALL);
          for (let i = 0; i < 256; i++) {
            if (chunk.ground[i] === 1) shares.water++;
            if (chunk.ground[i] === 2) shares.mountain++;
            const o = chunk.overlay[i] as number;
            if (o === OVERLAY_TREE) shares.tree++;
            if (o >= 1 && o <= 4) ore[o - 1] = (ore[o - 1] as number) + 1;
          }
        }
      }
    }
    const total = 20 * 128 * 128;
    expect(shares.water / total).toBeGreaterThan(0.03);
    expect(shares.water / total).toBeLessThan(0.3);
    expect(shares.mountain / total).toBeGreaterThan(0.02);
    expect(shares.mountain / total).toBeLessThan(0.25);
    expect(shares.tree / total).toBeGreaterThan(0.03);
    expect(shares.tree / total).toBeLessThan(0.3);
    for (const n of ore) expect(n / total).toBeGreaterThan(0.002);
  });

  it("scales the ore in a tile with the ore plenty", () => {
    const at = (orePlenty: "scarce" | "normal" | "rich") => {
      const settings = { side: 128, orePlenty };
      const p = startPatches(1, settings).ore[0] as { cx: number; cy: number };
      return generateTile(1, p.cx, p.cy, settings).amount;
    };
    expect([at("scarce"), at("normal"), at("rich")]).toEqual([300, 600, 1200]);
  });
});

describe("generator: random access", () => {
  it("makes a chunk the same first, last or alone", () => {
    const alone = generateChunk(5, 3, 4, SMALL);
    const order: [number, number][] = [];
    for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) order.push([cx, cy]);
    const first = order.map(([cx, cy]) => generateChunk(5, cx, cy, SMALL));
    const last = [...order].reverse().map(([cx, cy]) => generateChunk(5, cx, cy, SMALL));
    expect(first[4 * 8 + 3]).toEqual(alone);
    expect(last[63 - (4 * 8 + 3)]).toEqual(alone);
  });

  it("generateTile equals generateChunk for every tile of the small map, 10 seeds", {
    timeout: 120_000,
  }, () => {
    for (let seed = 1; seed <= 10; seed++) {
      for (let cy = 0; cy < 8; cy++) {
        for (let cx = 0; cx < 8; cx++) {
          const chunk = generateChunk(seed, cx, cy, SMALL);
          for (let ty = 0; ty < 16; ty++) {
            for (let tx = 0; tx < 16; tx++) {
              const i = ty * 16 + tx;
              const t = generateTile(seed, cx * 16 + tx, cy * 16 + ty, SMALL);
              if (
                t.ground !== chunk.ground[i] ||
                t.overlay !== chunk.overlay[i] ||
                t.amount !== chunk.amount[i]
              ) {
                throw new Error(`seed ${seed} tile ${cx * 16 + tx},${cy * 16 + ty} differs`);
              }
            }
          }
        }
      }
    }
  });

  it("reads only its own region's patches and the start patches", () => {
    for (const seed of [1, 2, 3]) {
      for (let cy = 0; cy < 8; cy++) {
        for (let cx = 0; cx < 8; cx++) {
          const seen: Lookup[] = [];
          observeLookups((l) => seen.push(l));
          generateChunk(seed, cx, cy, SMALL);
          observeLookups(null);
          const regions = seen.filter((l) => l.what === "region");
          expect(regions).toEqual([
            { what: "region", rx: Math.floor(cx / 4), ry: Math.floor(cy / 4) },
          ]);
          expect(seen.filter((l) => l.what === "start").length).toBe(1);
          expect(seen.length).toBe(2);
        }
      }
    }
  });
});

/** The first start-patch or survivor disc of the same kind that covers a tile, or null. */
function coveredBySurvivor(patches: RegionPatch[], x: number, y: number): RegionPatch | null {
  return patches.find((p) => p.fate === "kept" && inDisc(p, x, y)) ?? null;
}

function checkRegionalPatches(seed: number, settings = SMALL): string[] {
  const problems: string[] = [];
  const c = pitCentre(settings.side);
  const start = startPatches(seed, settings);
  const regions = settings.side / 64;
  const all: RegionPatch[] = [];
  for (let ry = 0; ry < regions; ry++) {
    for (let rx = 0; rx < regions; rx++) {
      const patches = regionPatches(seed, rx, ry, settings);
      all.push(...patches);
      for (let kind = 0; kind < 4; kind++) {
        const mine = patches.filter((p) => p.kind === kind);
        if (mine.length < 1 || mine.length > 2) problems.push(`${seed}: ${mine.length} candidates`);
        for (const p of mine) {
          if (p.r < 3 || p.r > 8) problems.push(`${seed}: radius ${p.r}`);
          if (p.fate === "no-ground" && noiseGround(seed, p.cx, p.cy, c) === GROUND) {
            problems.push(`${seed}: no-ground patch has ground`);
          }
          if (p.fate === "blocked" && noiseGround(seed, p.cx, p.cy, c) !== GROUND) {
            problems.push(`${seed}: blocked patch has no ground centre`);
          }
          if (p.fate !== "kept") continue;
          if (noiseGround(seed, p.cx, p.cy, c) !== GROUND) problems.push(`${seed}: kept on water`);
          if (
            p.cx - p.r < rx * 64 ||
            p.cx + p.r >= rx * 64 + 64 ||
            p.cy - p.r < ry * 64 ||
            p.cy + p.r >= ry * 64 + 64
          ) {
            problems.push(`${seed}: patch leaves region ${rx},${ry}`);
          }
          if (discReachesPit(p, c)) problems.push(`${seed}: kept patch reaches the pit`);
        }
      }
    }
  }
  // The ore tiles outside the start patches are exactly the survivors' ground tiles.
  const at = reader(seed, settings);
  for (let y = 0; y < settings.side; y++) {
    for (let x = 0; x < settings.side; x++) {
      const t = at(x, y);
      if (start.ore.some((p) => inDisc(p, x, y))) continue;
      const cover = noiseGround(seed, x, y, c) === GROUND ? coveredBySurvivor(all, x, y) : null;
      let expected = 0;
      if (cover) {
        for (const p of all) {
          if (p.fate === "kept" && inDisc(p, x, y) && (expected === 0 || p.kind + 1 < expected)) {
            expected = p.kind + 1;
          }
        }
      }
      const isOre = t.overlay >= 1 && t.overlay <= 4;
      if (expected !== 0 && t.overlay !== expected) {
        problems.push(`${seed}: ${x},${y} should be ore ${expected}, is ${t.overlay}`);
      } else if (expected === 0 && isOre) {
        problems.push(`${seed}: ${x},${y} has ore ${t.overlay} outside every patch`);
      }
      if (problems.length > 10) return problems;
    }
  }
  return problems;
}

describe("generator: regional patches", () => {
  it("hold for 200 seeds", { timeout: 300_000 }, () => {
    const problems = SEEDS_200.flatMap((seed) => checkRegionalPatches(seed));
    expect(problems.slice(0, 10)).toEqual([]);
  });
});

/**
 * 1C play test: no water or mountain within the start clear radius of the pit centre, and every kept ore patch
 * (and a margin of 3 tiles around it) on open ground. Written from the spec, read through chunks.
 */
function checkOpenLand(seed: number, settings = SMALL): string[] {
  const problems: string[] = [];
  const at = reader(seed, settings);
  const c = pitCentre(settings.side);
  const side = settings.side;
  const R = WORLD.startClearRadius;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const t = at(x, y);
      const d2 = (x - c) * (x - c) + (y - c) * (y - c);
      if (d2 <= R * R && t.ground !== GROUND) {
        problems.push(`${seed}: ${x},${y} is ${t.ground === 1 ? "water" : "mountain"} within ${R}`);
      }
      if (t.overlay >= 1 && t.overlay <= 4 && t.ground !== GROUND) {
        problems.push(`${seed}: ${x},${y} has ore on ${t.ground === 1 ? "water" : "mountain"}`);
      }
    }
  }
  const regions = side / 64;
  for (let ry = 0; ry < regions; ry++) {
    for (let rx = 0; rx < regions; rx++) {
      for (const p of regionPatches(seed, rx, ry, settings)) {
        if (p.fate !== "kept") continue;
        const reach = p.r + 3;
        for (let y = p.cy - reach; y <= p.cy + reach; y++) {
          for (let x = p.cx - reach; x <= p.cx + reach; x++) {
            if ((x - p.cx) ** 2 + (y - p.cy) ** 2 > reach * reach) continue;
            if (x < 0 || y < 0 || x >= side || y >= side) {
              problems.push(`${seed}: patch ${p.cx},${p.cy} margin leaves the map`);
            } else if (at(x, y).ground !== GROUND) {
              problems.push(`${seed}: patch ${p.cx},${p.cy} has water or rock at ${x},${y}`);
            }
          }
        }
      }
    }
  }
  return problems;
}

describe("generator: open land (1C play test)", () => {
  it("has no water or mountain within the clear radius of the pit and ore only on land, 200 seeds", {
    timeout: 300_000,
  }, () => {
    const problems = SEEDS_200.flatMap((seed) => checkOpenLand(seed));
    expect(problems.slice(0, 10)).toEqual([]);
  });

  it("still has water and mountains farther out", () => {
    let water = 0;
    let mountain = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const at = reader(seed, SMALL);
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          const t = at(x, y);
          if (t.ground === 1) water++;
          if (t.ground === 2) mountain++;
        }
      }
    }
    expect(water).toBeGreaterThan(0);
    expect(mountain).toBeGreaterThan(0);
  });

  // Before the change a small-map region kept 5.73 of its 5.92 candidates on average (200 seeds,
  // 4 regions each). Rejecting wet or rocky candidates costs a few, but probing on to the next
  // centre and the lakes gone from the middle of the map win some back: 5.76 now. The bound
  // keeps a region from losing patches in some later change.
  // With the clear radius at 30 (GENERATOR_VERSION 3) lakes and rock reach closer to the pit, so
  // more candidates are blocked: 200 seeds, 800 regions, kept 3700 (4.625 per region), blocked
  // 862, near-pit 149, no-ground 28.
  it("keeps about as many patches per region as before", { timeout: 120_000 }, () => {
    let kept = 0;
    let regionsSeen = 0;
    for (const seed of SEEDS_200) {
      for (let ry = 0; ry < 2; ry++) {
        for (let rx = 0; rx < 2; rx++) {
          regionsSeen++;
          kept += regionPatches(seed, rx, ry, SMALL).filter((p) => p.fate === "kept").length;
        }
      }
    }
    expect(kept / regionsSeen).toBeGreaterThan(4.3);
  });
});

// The first seeds with a rejected candidate. Written here so a generator change that moves them
// fails with the new seeds in the message (and then needs GENERATOR_VERSION + 1).
const FIRST_NO_GROUND_SEED = 17;
const FIRST_NEAR_PIT_SEED = 2;
const FIRST_BLOCKED_SEED = 1;

describe("generator: rejected patches, pinned seeds", () => {
  const scan = () => {
    const found: { noGround: number | null; nearPit: number | null; blocked: number | null } = {
      noGround: null,
      nearPit: null,
      blocked: null,
    };
    const started = Date.now();
    for (
      let seed = 1;
      seed <= 10_000 &&
      (found.noGround === null || found.nearPit === null || found.blocked === null);
      seed++
    ) {
      for (let ry = 0; ry < 2; ry++) {
        for (let rx = 0; rx < 2; rx++) {
          for (const p of regionPatches(seed, rx, ry, SMALL)) {
            if (p.fate === "no-ground" && found.noGround === null) found.noGround = seed;
            if (p.fate === "near-pit" && found.nearPit === null) found.nearPit = seed;
            if (p.fate === "blocked" && found.blocked === null) found.blocked = seed;
          }
        }
      }
    }
    return { ...found, ms: Date.now() - started };
  };

  it("finds every kind of rejection and the pinned seeds are still the first", () => {
    const found = scan();
    expect(found.noGround, "no candidate rejected for no ground in seeds 1..10000").not.toBeNull();
    expect(found.nearPit, "no candidate rejected near the pit in seeds 1..10000").not.toBeNull();
    expect(found.blocked, "no candidate blocked by water in seeds 1..10000").not.toBeNull();
    expect(found.ms).toBeLessThan(5000);
    expect({ noGround: found.noGround, nearPit: found.nearPit, blocked: found.blocked }).toEqual({
      noGround: FIRST_NO_GROUND_SEED,
      nearPit: FIRST_NEAR_PIT_SEED,
      blocked: FIRST_BLOCKED_SEED,
    });
  });

  for (const [name, seed, fate] of [
    ["no ground centre", FIRST_NO_GROUND_SEED, "no-ground"],
    ["near the pit", FIRST_NEAR_PIT_SEED, "near-pit"],
    ["water or mountain in its margin", FIRST_BLOCKED_SEED, "blocked"],
  ] as const) {
    it(`leaves no ore where a candidate rejected for ${name} would have been`, () => {
      const start = startPatches(seed, SMALL);
      const at = reader(seed, SMALL);
      let checked = 0;
      for (let ry = 0; ry < 2; ry++) {
        for (let rx = 0; rx < 2; rx++) {
          const patches = regionPatches(seed, rx, ry, SMALL);
          for (const p of patches.filter((q) => q.fate === fate)) {
            const sameKind = patches.filter((q) => q.kind === p.kind);
            const survivors = sameKind.filter((q) => q.fate === "kept");
            expect(survivors.length).toBeLessThan(sameKind.length);
            checked++;
            for (let y = p.cy - p.r; y <= p.cy + p.r; y++) {
              for (let x = p.cx - p.r; x <= p.cx + p.r; x++) {
                if (!inDisc(p, x, y)) continue;
                if (start.ore.some((o) => inDisc(o, x, y))) continue;
                if (
                  survivors.some(
                    (q) =>
                      inDisc(q, x, y) && noiseGround(seed, x, y, pitCentre(SMALL.side)) === GROUND,
                  )
                ) {
                  continue;
                }
                // Another kind's patch may sit here, but never this kind's ore.
                expect(at(x, y).overlay, `${seed}: ${x},${y}`).not.toBe(p.kind + 1);
              }
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(0);
      expect(checkStartArea(seed)).toEqual([]);
    });
  }
});

describe("generator: sides that are a multiple of 16 but not of 64 (d255)", () => {
  for (const side of [64, 80, 144, 2_064, 65_520]) {
    const settings: WorldSettings = { side, orePlenty: "normal" };
    it(`side ${side}: pit centre, start rules, chunk equals point query, edge chunks`, () => {
      expect(pitCentre(side)).toBe(side / 2);
      for (const seed of [1, 2, 3, 4, 5]) expect(checkStartArea(seed, settings)).toEqual([]);
      const last = side / 16 - 1;
      for (const [cx, cy] of [
        [0, 0],
        [last, last],
        [last, 0],
        [Math.floor(last / 2), Math.floor(last / 2)],
      ] as [number, number][]) {
        const chunk = generateChunk(7, cx, cy, settings);
        for (const i of [0, 17, 255]) {
          const x = cx * 16 + (i % 16);
          const y = cy * 16 + Math.floor(i / 16);
          const tile = generateTile(7, x, y, settings);
          expect([chunk.ground[i], chunk.overlay[i], chunk.amount[i]]).toEqual([
            tile.ground,
            tile.overlay,
            tile.amount,
          ]);
        }
      }
    });
  }

  it("side 80 has a partial region (16 tiles of the second one) and still makes ore", () => {
    const settings: WorldSettings = { side: 80, orePlenty: "rich" };
    let ore = 0;
    for (let cy = 0; cy < 5; cy++) {
      for (let cx = 0; cx < 5; cx++) {
        const chunk = generateChunk(11, cx, cy, settings);
        for (let i = 0; i < 256; i++) {
          const o = chunk.overlay[i] as number;
          if (o >= 1 && o <= 4) ore++;
        }
      }
    }
    expect(ore).toBeGreaterThan(0);
  });
});

describe("generator: any side", () => {
  const HUGE: WorldSettings = { side: 65_536, orePlenty: "normal" };

  it("makes the far corner chunk and the pit chunks from their own region only", () => {
    const pit = HUGE.side / 2 / 16;
    const chunks: [number, number][] = [
      [4095, 4095],
      [0, 0],
      [pit - 1, pit - 1],
      [pit, pit],
      [pit - 1, pit],
      [pit, pit - 1],
    ];
    for (const [cx, cy] of chunks) {
      const seen: Lookup[] = [];
      observeLookups((l) => seen.push(l));
      const chunk = generateChunk(3, cx, cy, HUGE);
      observeLookups(null);
      expect(seen.filter((l) => l.what === "region")).toEqual([
        { what: "region", rx: Math.floor(cx / 4), ry: Math.floor(cy / 4) },
      ]);
      expect(seen.length).toBe(2);
      expect(chunk.ground.length).toBe(256);
    }
  });

  it("keeps the start rules around the pit of a 65,536 map", () => {
    expect(checkStartArea(3, HUGE)).toEqual([]);
    const chunk = generateChunk(3, 4095, 4095, HUGE);
    const tile = generateTile(3, 65_535, 65_535, HUGE);
    expect([chunk.ground[255], chunk.overlay[255], chunk.amount[255]]).toEqual([
      tile.ground,
      tile.overlay,
      tile.amount,
    ]);
  });
});
