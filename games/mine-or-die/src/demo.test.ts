/**
 * The demo world (`demoRig` in `saves.fixtures.ts`), loaded the way an import loads it (the printed
 * text, parsed again, through `loadSave`) and run for 3 simulated minutes: 3 x 60 x 30 = 5,400 ticks.
 * Nobody builds or feeds anything by hand; the arms do it all.
 *
 * The money, worked out by hand (a kit sells for 12,000):
 *  - The kit crafter (Crafter III, speed 1.25) makes a kit in ceil(10 / 1.25 x 30) = 240 ticks.
 *  - At the save it is 112 ticks into its third kit (the first two are sold: 2 x 12,000 = 24,000),
 *    so that kit is done 240 - 112 = 128 ticks after the load, and one more every 240 ticks:
 *    128, 368, ..., 128 + 240 j.
 *  - A kit is sold 31 ticks after it is done: the arm grabs it in the same tick (a machine's craft
 *    ends before the arms move), swings 15 ticks and puts it on the belt tile, which takes 16 ticks
 *    to the pit.
 *  - Sold within 5,400 ticks: 128 + 240 j + 31 <= 5,400 gives j <= 21.9, so j = 0 .. 21: 22 kits
 *    (the 23rd is done at 128 + 240 x 22 = 5,408, after the end). The last one (j = 21) is done at
 *    5,168 and sold at 5,199.
 *  - 22 x 12,000 = 264,000, and 24,000 + 264,000 = 288,000 in all.
 *  - The first minute: kits sell at 159, 399, 639, ... 1,599 ticks (5.3 s, 13.3 s, ... 53.3 s):
 *    7 kits, 84,000 more, so 108,000 a minute after the load.
 *  - The extra Crafter III has the same craft and clock, and its arm puts the kit in a chest at once:
 *    the 2 kits of the save and 22 more make 24 in the chest.
 */
import { loadSave } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { toScreen, ZOOM_DEFAULT } from "./client/geometry";
import { dayTicks } from "./day";
import { game } from "./game";
import { GROUND } from "./gen";
import { KINDS, sideTile, tilesOf } from "./kinds";
import { labels } from "./labels";
import { machineStatus } from "./machine";
import { buildDemo, DEMO_ARMS, DEMO_MACHINES, DEMO_SPOTS, saveGame } from "./saves.fixtures";
import { type Rig, rigFrom } from "./testing";
import type { Building, BuildingKind, Head } from "./types";
import { buildingAt, tileAt } from "./world";
import { invOf } from "./worldstate";

/** Ticks of 3 simulated minutes. */
const TICKS = 5_400;
/** What a machine kit sells for (fixed prices). */
const KIT = 12_000;
/** Ticks from a kit being done to its sale: 0 for the arm's grab, 15 of swing, 16 on the belt tile. */
const SALE_DELAY = 31;
/** The kit crafter's craft, and how far into it the save is. */
const KIT_TICKS = 240;
const KIT_T = 112;
/** A window of 10 seconds, in ticks. */
const WINDOW = 300;
/** A belt tile with items that does not change for this long (20 s) is jammed. */
const JAM = 600;

const FOUR: BuildingKind[] = ["smelter", "crafter-1", "crafter-2", "crafter-3"];

/** The save as the designer's script reads it (printed text, parsed again), through `loadSave`. */
function load(): Rig {
  const loaded = loadSave(saveGame, JSON.parse(JSON.stringify(buildDemo())));
  if (!loaded.ok) throw new Error(`load failed: ${loaded.code}`);
  const state = loaded.state as WorldSave<Head>;
  const head = structuredClone(state.head);
  delete head.waiting;
  const world = game.world?.create({ config: {}, seed: 0, save: state.world });
  if (!world) throw new Error("no world");
  return rigFrom(head, world);
}

const buildingsOf = (rig: Rig): Building[] =>
  Object.values(rig.world.chunks).flatMap((c) => Object.values(c.b ?? {}));

const stateOf = (rig: Rig, m: { x: number; y: number }) => {
  const s = rig.machineAt(m.x, m.y);
  if (!s) throw new Error(`no machine at ${m.x}, ${m.y}`);
  return s;
};

const isOpen = (rig: Rig, x: number, y: number): boolean => {
  const t = tileAt(rig.world, x, y);
  return t.ground === GROUND && !t.tree && t.ore === null;
};

interface Run {
  rig: Rig;
  money0: number;
  sold0: number;
  /** The tick of each sale, counted from the load. */
  sales: number[];
  /** Ticks in which at least one machine of a kind worked, and the 10 s windows it worked in. */
  worked: Record<string, { ticks: number; windows: Set<number> }>;
  /** Anything that said "No recipe", "No coal" or "No valid output", with the tick. */
  said: string[];
  /** Belt tiles that held the same items for `JAM` ticks. */
  jams: string[];
}

function simulate(): Run {
  const rig = load();
  const run: Run = {
    rig,
    money0: rig.head.money,
    sold0: rig.world.market.sold["machine-kit"] ?? 0,
    sales: [],
    worked: Object.fromEntries(FOUR.map((k) => [k, { ticks: 0, windows: new Set<number>() }])),
    said: [],
    jams: [],
  };
  const belts = buildingsOf(rig).filter((b) => b.kind === "belt");
  const seen = new Map<string, { q: string; since: number }>();
  const bad = new Set(["No recipe", "No coal", "No valid output"]);
  const listen = (tick: number): void => {
    for (const b of buildingsOf(rig)) {
      for (const text of labels(rig.state, b)) {
        if (bad.has(text)) run.said.push(`${tick}: ${b.kind} ${b.x},${b.y} says ${text}`);
      }
    }
  };
  listen(0);
  let money = rig.head.money;
  for (let tick = 1; tick <= TICKS; tick++) {
    rig.step();
    if (rig.head.money > money) run.sales.push(tick);
    money = rig.head.money;
    for (const kind of FOUR) {
      const busy = DEMO_MACHINES.some(
        (m) => m.kind === kind && machineStatus(m, stateOf(rig, m)) === "working",
      );
      if (!busy) continue;
      const w = run.worked[kind];
      if (!w) continue;
      w.ticks += 1;
      w.windows.add(Math.floor((tick - 1) / WINDOW));
    }
    if (tick % 30 === 0) listen(tick);
    for (const b of belts) {
      const q = JSON.stringify(rig.beltAt(b.x, b.y)?.q ?? []);
      const last = seen.get(`${b.x},${b.y}`);
      if (!last || last.q !== q || q === "[]") seen.set(`${b.x},${b.y}`, { q, since: tick });
      else if (tick - last.since === JAM) run.jams.push(`${b.x},${b.y} at ${tick}`);
    }
  }
  return run;
}

let memo: Run | undefined;
const ran = (): Run => {
  memo ??= simulate();
  return memo;
};

describe("the demo world, as loaded", () => {
  it("is a 30 minute day, half over, fixed prices, with Ola and Gus near the pit and empty hands", () => {
    const rig = load();
    const head = rig.head;
    expect(head.phase).toBe("day");
    expect(head.settings.dayMinutes).toBe(30);
    expect(head.settings.priceMode).toBe("fixed");
    expect(head.prices["machine-kit"]).toBe(KIT);
    expect(head.dayTick).toBeGreaterThan(dayTicks(30) * 0.4);
    expect(head.dayTick).toBeLessThan(dayTicks(30) * 0.6);
    expect(head.seats.map((id) => head.names[id])).toEqual(["Ola", "Gus"]);
    expect(head.seats.map((id) => head.plays[id]?.name)).toEqual(["Ola", "Gus"]);
    head.seats.forEach((id, i) => {
      const p = head.players[id];
      expect(p?.x).toBe(DEMO_SPOTS[i]?.[0]);
      expect(p?.y).toBe(DEMO_SPOTS[i]?.[1]);
      // near the pit (its middle is 64.5, 64.5), and not inside a building
      expect(Math.hypot((p?.x ?? 0) - 64.5, (p?.y ?? 0) - 64.5)).toBeLessThan(8);
      expect(buildingAt(rig.world, Math.floor(p?.x ?? 0), Math.floor(p?.y ?? 0))).toBeUndefined();
      // empty hands: nothing in the inventory, so no building ghost shows
      expect(invOf(rig.world, id).every((slot) => slot === null)).toBe(true);
      expect(p?.job).toBeNull();
      expect(p?.ghost).toBeUndefined();
    });
  });

  it("stands on open ground: no tree, ore or water under or around the chain and the walk", () => {
    const rig = load();
    for (let y = 58; y <= 73; y++) {
      for (let x = 61; x <= 78; x++) expect(isOpen(rig, x, y), `${x}, ${y}`).toBe(true);
    }
    for (let y = 67; y <= 75; y++) {
      for (let x = 61; x <= 69; x++) expect(isOpen(rig, x, y), `${x}, ${y}`).toBe(true);
    }
    // the part of the world the view shows is the whole thing: nothing but the pit is built on
    for (const b of buildingsOf(rig)) {
      expect(b.x).toBeGreaterThanOrEqual(62);
      expect(b.x).toBeLessThanOrEqual(77);
      expect(b.y).toBeGreaterThanOrEqual(58);
      expect(b.y).toBeLessThanOrEqual(72);
    }
  });

  it("is already running: every machine has its recipe, and all four kinds are mid-craft", () => {
    const rig = load();
    expect(rig.head.money).toBe(2 * KIT); // two kits are sold already: the chain has worked
    for (const m of DEMO_MACHINES) {
      const s = stateOf(rig, m);
      expect(s.r, m.name).toBe(m.recipe);
      expect(machineStatus(m, s), m.name).not.toBe("norecipe");
    }
    for (const kind of FOUR) {
      const mid = DEMO_MACHINES.filter((m) => m.kind === kind && stateOf(rig, m).w === 1);
      expect(mid.length, kind).toBeGreaterThan(0);
    }
    expect(stateOf(rig, { x: 68, y: 64 })).toMatchObject({ w: 1, t: KIT_T });
    // slots are partly filled: every smelter has coal, and nothing is full or empty everywhere
    for (const m of DEMO_MACHINES.filter((d) => d.kind === "smelter")) {
      const s = stateOf(rig, m);
      expect((s.f ?? 0) + (s.b ?? 0)).toBeGreaterThan(0);
    }
  });

  it("every machine is fed by at least one arm and emptied by at least one arm", () => {
    const rig = load();
    const arms = buildingsOf(rig).filter((b) => b.kind === "arm");
    expect(arms.length).toBe(DEMO_ARMS.length);
    for (const m of DEMO_MACHINES) {
      const tiles = tilesOf(m.kind, m.x, m.y, 0);
      const on = (t: { x: number; y: number }) => tiles.some((u) => u.x === t.x && u.y === t.y);
      const feeders = arms.filter((a) => on(sideTile(a, "front")));
      const emptiers = arms.filter((a) => on(sideTile(a, "back")));
      expect(feeders.length, `${m.name} fed`).toBeGreaterThan(0);
      expect(emptiers.length, `${m.name} emptied`).toBeGreaterThan(0);
    }
  });

  it("the extra Crafter III has 3 free tiles on its north, east and south; chests and arms on the west only", () => {
    const rig = load();
    // The crafter stands at 64..66 x 70..72. Its 9 x 9 square (61..69 x 67..75) holds nothing else
    // but the arms (x 63) and chests (x 62) of its west side.
    const west: string[] = [];
    for (let y = 67; y <= 75; y++) {
      for (let x = 61; x <= 69; x++) {
        const b = buildingAt(rig.world, x, y);
        if (!b || (b.kind === "crafter-3" && b.x === 64 && b.y === 70)) continue;
        west.push(`${b.kind} ${x},${y}`);
        expect(x, `${b.kind} at ${x}, ${y}`).toBeLessThanOrEqual(63);
        expect(y).toBeGreaterThanOrEqual(70);
        expect(y).toBeLessThanOrEqual(72);
      }
    }
    expect(west.sort()).toEqual(
      ["arm 63,70", "arm 63,71", "arm 63,72", "chest 62,70", "chest 62,71", "chest 62,72"].sort(),
    );
  });

  it("shows the whole chain on a phone (844 x 390, zoom 1) from Ola's spot", () => {
    // A tile is 52 x 26 px at zoom 1, so the view reaches 422 / 26 = 16.2 tiles along x - y and
    // 195 / 13 = 15 along x + y: a slanted rectangle of about 16.2 x 15 x 2 = 486 tiles. Ola's spot
    // (71.5, 66.5) is the middle of the chain: every building has its middle on the screen (the ore
    // chest in the top left corner sits on its very edge), and so does the pit.
    const rig = load();
    const [x, y] = DEMO_SPOTS[0] ?? [0, 0];
    const view = { x, y, zoom: ZOOM_DEFAULT, w: 844, h: 390 };
    const inView = (tx: number, ty: number) => {
      const p = toScreen(view, tx, ty);
      return p.x >= 0 && p.x <= view.w && p.y >= 0 && p.y <= view.h;
    };
    expect(inView(64.5, 64.5)).toBe(true);
    for (const b of buildingsOf(rig)) {
      const size = KINDS[b.kind].size;
      expect(inView(b.x + size / 2, b.y + size / 2), `${b.kind} ${b.x},${b.y}`).toBe(true);
    }
  });
});

describe("the demo world, 3 simulated minutes after the load", () => {
  it("sells 22 kits by belt and earns 264,000 (worked out by hand at the top of the file)", () => {
    const { rig, money0, sold0, sales } = ran();
    expect(money0).toBe(2 * KIT);
    expect(sales.length).toBe(22);
    // exactly the hand count: the j-th kit is done at 128 + 240 j and sold 31 ticks later
    expect(sales).toEqual(
      Array.from({ length: 22 }, (_, j) => KIT_TICKS - KIT_T + KIT_TICKS * j + SALE_DELAY),
    );
    expect(sales.filter((t) => t <= 1_800)).toEqual([159, 399, 639, 879, 1119, 1359, 1599]);
    expect((rig.world.market.sold["machine-kit"] ?? 0) - sold0).toBe(22);
    expect(rig.head.money - money0).toBe(22 * KIT);
    expect(rig.head.money).toBe(288_000);
    // nothing but kits was sold, and nobody sold anything by hand
    expect(rig.world.market.sold).toEqual({ "machine-kit": 24 });
    // the extra crafter made its 22 kits too: 24 with the 2 of the save
    const stacks = rig.chestAt(62, 72) ?? [];
    expect(stacks.reduce((n, s) => n + (s?.item === "machine-kit" ? s.n : 0), 0)).toBe(24);
  });

  it("keeps all four kinds of machine working, in every 10 seconds and most of the time", () => {
    const { worked } = ran();
    const windows = TICKS / WINDOW;
    for (const kind of FOUR) {
      expect(worked[kind]?.windows.size, kind).toBe(windows);
    }
    // A machine works for the time of its crafts; what the chain asks of it is all it does. The
    // smelter for iron and the kit crafter never stop. Crafter II (crates, motors) works two thirds
    // of the time; Crafter I (planks, gears, wire) a bit over a third: one kit asks 2.5 s of it.
    const share = (kind: string) => (worked[kind]?.ticks ?? 0) / TICKS;
    expect(share("smelter")).toBeGreaterThan(0.99);
    expect(share("crafter-3")).toBeGreaterThan(0.99);
    expect(share("crafter-2")).toBeGreaterThan(0.6);
    expect(share("crafter-1")).toBeGreaterThan(0.35);
  });

  it("never says No recipe, No coal or No valid output, and no belt jams", () => {
    const { said, jams, rig } = ran();
    expect(said).toEqual([]);
    expect(jams).toEqual([]);
    // the belts still move at the end: the kit crafter is mid-craft and holds motors, the iron
    // smelter has ore and coal
    expect(stateOf(rig, { x: 68, y: 64 }).w).toBe(1);
    const iron = stateOf(rig, { x: 72, y: 60 });
    expect(iron.in[0]).toBeGreaterThan(0);
    expect((iron.f ?? 0) + (iron.b ?? 0)).toBeGreaterThan(0);
  });
});
