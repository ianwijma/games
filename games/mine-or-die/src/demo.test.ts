/**
 * The demo world (`demoRig` in `saves.fixtures.ts`), loaded the way an import loads it (the printed
 * text, parsed again, through `loadSave`) and run for 3 simulated minutes: 3 x 60 x 30 = 5,400 ticks.
 * Nobody builds or feeds anything by hand; the arms do it all.
 *
 * The money, worked out by hand (a kit sells for 12,000; an iron ore or a coal sold into the pit
 * brings 100):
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
 *  - 22 x 12,000 = 264,000 for the kits after the load, 24 kits = 288,000 in all.
 *  - The first minute: kits sell at 159, 399, 639, ... 1,599 ticks (5.3 s, 13.3 s, ... 53.3 s):
 *    7 kits, 84,000 more.
 *  - Ore and coal: the mixed belt's two last arms hand an item over every 30 ticks (15 ticks swing
 *    out, 15 back), 180 each in 5,400 ticks and 60 each in the first 1,800: 360 and 120 items.
 *    The iron smelter (a craft of ceil(3.2 x 30) = 96 ticks, 16 ticks into one at the load, so it
 *    completes at 80 + 96 j; it never stops) takes what it needs by its arm and the rest runs on to
 *    the pit:
 *      - ore: one per craft started, 56 crafts in 5,400 ticks (80 + 96 j <= 5,400 gives j = 0..55),
 *        and its slot goes from 19 to 20: 57 ore taken. Coal: it burns 1,332 ticks a coal (44.4 s),
 *        740 left at the load: a coal is taken at 740, 2,072, 3,404 and 4,736 ticks: 4 coal.
 *      - the pit buys 360 - 61 = 299, and one more that was on the belt at the load: 300 items,
 *        30,000, so after 3 minutes the money is 288,000 + 3,100 (the 31 the pit bought during the
 *        warm-up) + 30,000 = 321,100.
 *      - the first minute: 18 crafts started (80 + 96 j <= 1,800 gives j = 0..17) and the slot's
 *        1 more make 19 ore, and 1 coal (at 740): 120 - 20 = 100, and the one from the belt: 101,
 *        10,100, and the money is 24,000 + 3,100 + 84,000 + 10,100 = 121,200.
 *  - The extra Crafter III has the same craft and clock, and its arm puts the kit in a chest at once:
 *    the 2 kits of the save and 22 more make 24 in the chest.
 */
import { loadSave } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { H } from "./art/draw";
import { bodiesOf } from "./build";
import { toScreen, ZOOM_DEFAULT } from "./client/geometry";
import { cornerRects, overlaps } from "./client/layout";
import { dayTicks } from "./day";
import { game } from "./game";
import { GROUND } from "./gen";
import { KINDS, sideTile, tilesOf } from "./kinds";
import { labels } from "./labels";
import { machineStatus } from "./machine";
import { plantProblem } from "./plant";
import {
  buildDemo,
  DEMO_ARMS,
  DEMO_MACHINES,
  DEMO_ROUTE,
  DEMO_SPOTS,
  DEMO_SUPPLY,
  DEMO_TREES,
  saveGame,
} from "./saves.fixtures";
import { type Rig, rigFrom } from "./testing";
import { GROW_TICKS, TUNING } from "./tuning";
import type { Building, BuildingKind, Head } from "./types";
import { buildingAt, closedPocket, locate, tileAt } from "./world";
import { invOf } from "./worldstate";

/** Ticks of 3 simulated minutes. */
const TICKS = 5_400;
/** What a machine kit sells for (fixed prices). */
const KIT = 12_000;
/** What an iron ore or a coal sells for into the pit (fixed prices). */
const PIT_ITEM = 100;
/** Ticks from a kit being done to its sale: 0 for the arm's grab, 15 of swing, 16 on the belt tile. */
const SALE_DELAY = 31;
/** The kit crafter's craft, and how far into it the save is. */
const KIT_TICKS = 240;
const KIT_T = 112;
/** A window of 10 seconds, in ticks. */
const WINDOW = 300;
/** A belt tile with items that does not change for this long (20 s) is jammed. */
const JAM = 600;
/** The top bar's height at 844 x 390, px: the minimap sits just under it (`mine-or-die.css`). */
const TOP_BAR = 70;
/** The stretch of the mixed belt that must be mixed: 4 tiles. */
const WINDOW_TILES = 4;

const FOUR: BuildingKind[] = ["smelter", "crafter-1", "crafter-2", "crafter-3"];
/** All the two players carry in the demo world (3B). */
const TOOLS_AND_SAPLINGS: string[] = ["axe", "pickaxe", "sapling"];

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

/** The ore and coal the pit has bought (the belt's items, 100 each). */
const pitOf = (rig: Rig): number =>
  (rig.world.market.sold["iron-ore"] ?? 0) + (rig.world.market.sold.coal ?? 0);

interface Run {
  rig: Rig;
  money0: number;
  sold0: number;
  /** Ore and coal the pit had bought at the load. */
  pit0: number;
  /** The money and the ore and coal the pit had bought after 60 seconds. */
  minute: { money: number; pit: number };
  /** The tick of each sale, counted from the load. */
  sales: number[];
  /** Every 30 ticks (and at the load) where a stretch of 4 belt tiles of the mixed belt is not mixed. */
  mixed: string[];
  /** The items in the supply chests of each line at the end of minutes 0, 1, 2 and 3: [ore, coal]. */
  supply: [number, number][];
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
    pit0: pitOf(rig),
    minute: { money: 0, pit: 0 },
    sales: [],
    mixed: [],
    supply: [],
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
  // Every second, each stretch of 4 tiles along the mixed belt (the route, 18 tiles: 15 stretches)
  // holds ore and coal, and not more than 2 ore to 1 coal, plus one ore: when the smelter's arm takes
  // one of its 4 coals in the 3 minutes, a stretch of 4 tiles holds 3 ore and 1 coal for a moment
  // (the arm gives no coal back to the belt). Measured: 4 such stretches, at 26 s and 70 s.
  const mix = (tick: number): void => {
    for (let j = 0; j + WINDOW_TILES <= DEMO_ROUTE.length; j++) {
      let ore = 0;
      let coal = 0;
      for (const [x, y] of DEMO_ROUTE.slice(j, j + WINDOW_TILES)) {
        for (const [item] of rig.beltAt(x, y)?.q ?? []) {
          if (item === "iron-ore") ore += 1;
          else if (item === "coal") coal += 1;
          else run.mixed.push(`${tick}: ${item} on the mixed belt`);
        }
      }
      if (ore === 0 || coal === 0 || ore > 2 * coal + 1) {
        run.mixed.push(
          `${tick}: tiles ${j}..${j + WINDOW_TILES - 1} hold ${ore} ore, ${coal} coal`,
        );
      }
    }
  };
  const supplied = (): [number, number] => {
    const count = (item: string): number =>
      DEMO_SUPPLY.reduce(
        (n, c) =>
          n + (rig.chestAt(c.x, c.y) ?? []).reduce((m, s) => m + (s?.item === item ? s.n : 0), 0),
        0,
      );
    return [count("iron-ore"), count("coal")];
  };
  listen(0);
  mix(0);
  run.supply.push(supplied());
  let money = rig.head.money;
  for (let tick = 1; tick <= TICKS; tick++) {
    rig.step();
    if (rig.head.money - money >= KIT) run.sales.push(tick);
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
    if (tick % 30 === 0) {
      listen(tick);
      mix(tick);
    }
    if (tick % 1_800 === 0) run.supply.push(supplied());
    if (tick === 1_800) run.minute = { money: rig.head.money, pit: pitOf(rig) };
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
  it("is a 30 minute day, half over, fixed prices, with Ola and Gus near the pit carrying only tools and saplings", () => {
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
      // only tools and saplings in the inventory, so no building ghost shows
      expect(
        invOf(rig.world, id).every(
          (slot) => slot === null || TOOLS_AND_SAPLINGS.includes(slot.item),
        ),
      ).toBe(true);
      expect(p?.job).toBeNull();
      expect(p?.ghost).toBeUndefined();
    });
  });

  it("gives Ola an axe, a pickaxe and 5 saplings with free slots left, and Gus an axe and 3 saplings", () => {
    const rig = load();
    const carried = (seat: number): Record<string, number> => {
      const inv = invOf(rig.world, rig.ids[seat] as string);
      const items: Record<string, number> = {};
      for (const s of inv) if (s) items[s.item] = (items[s.item] ?? 0) + s.n;
      expect(inv.some((s) => s === null)).toBe(true);
      expect(
        inv.filter((s) => s?.item === "axe" || s?.item === "pickaxe").every((s) => s?.n === 1),
      ).toBe(true);
      return items;
    };
    expect(carried(0)).toEqual({ axe: 1, pickaxe: 1, sapling: 5 });
    expect(carried(1)).toEqual({ axe: 1, sapling: 3 });
  });

  it("has two young trees on open ground on the phone's screen: a leafy one early in stage one, a conifer early in stage two", () => {
    const rig = load();
    const [x, y] = DEMO_SPOTS[0] ?? [0, 0];
    const view = { x, y, zoom: ZOOM_DEFAULT, w: 844, h: 390 };
    const corners = cornerRects(view.w, view.h);
    const minimap = { x: view.w - 8 - 100, y: 70, w: 100, h: 100 };
    const [leafy, conifer] = DEMO_TREES;
    const stages = DEMO_TREES.map((t) => {
      const tile = tileAt(rig.world, t.x, t.y);
      const p = toScreen(view, t.x + 0.5, t.y + 0.5);
      // clear of the top bar, the minimap and the hotbar, with the tree's height above its foot
      const box = { x: p.x - 26, y: p.y - 60, w: 52, h: 73 };
      expect(box.x, `${t.x},${t.y}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(view.w);
      expect(box.y).toBeGreaterThanOrEqual(TOP_BAR);
      expect(box.y + box.h).toBeLessThanOrEqual(corners.hotbar.y);
      expect(overlaps(box, minimap)).toBe(false);
      expect(tile.tree).toBe(false);
      return { stage: tile.young, conifer: H(t.x, t.y, 10) > 0.35 };
    });
    expect(stages).toEqual([
      { stage: 1, conifer: false },
      { stage: 2, conifer: true },
    ]);
    // early in each stage: stage one has more than 95% of its time left, stage two more than 90% of half
    expect((leafy?.grow ?? 0) / GROW_TICKS).toBeGreaterThan(0.95);
    expect((conifer?.grow ?? 0) / (GROW_TICKS / 2)).toBeGreaterThan(0.9);
    for (const t of DEMO_TREES) {
      const { key, index } = locate(t.x, t.y);
      expect(rig.world.chunks[key]?.trees?.[index]).toBe(2);
      expect(rig.world.chunks[key]?.grow?.[index]).toBe(t.grow);
    }
  });

  it("leaves at least 4 free tiles in a row near Ola to plant on, and shuts nobody in", () => {
    const rig = load();
    const [x, y] = DEMO_SPOTS[0] ?? [0, 0];
    const bodies = bodiesOf(rig.head);
    const ola = rig.head.players[rig.ids[0] as string] as { x: number; y: number };
    // the first 4 tiles of row 67 that a sapling of Ola's can go on (the rules, not a guess)
    const row: number[] = [];
    for (let tx = 66; tx <= 75; tx++) {
      if (plantProblem(rig.world, ola, bodies, tx, 67) === null) row.push(tx);
    }
    expect(row.length).toBeGreaterThanOrEqual(4);
    expect(row.slice(0, 4).every((tx, i) => tx === (row[0] as number) + i)).toBe(true);
    expect(Math.hypot((row[0] as number) + 0.5 - x, 67.5 - y)).toBeLessThan(TUNING.buildReachTiles);
    // nobody stands in a closed pocket
    for (const id of rig.ids) {
      const p = rig.head.players[id] as { x: number; y: number };
      expect(closedPocket(rig.world, Math.floor(p.x), Math.floor(p.y))).toBeNull();
    }
  });

  it("stands on open ground: no tree, ore or water under or around the chain and the walk", () => {
    const rig = load();
    const blocked: string[] = [];
    // The supply lines: the ground north east of the smelter has trees from (73, 55), (74, 56) and
    // at (77, 57), so the coal line runs along y 56 to the west of x 74.
    for (let y = 56; y <= 73; y++) {
      for (let x = 60; x <= (y < 58 ? 73 : 79); x++) {
        if (!isOpen(rig, x, y)) blocked.push(`${x}, ${y}`);
      }
    }
    expect(blocked).toEqual([]);
    for (let y = 67; y <= 75; y++) {
      for (let x = 61; x <= 69; x++) expect(isOpen(rig, x, y), `${x}, ${y}`).toBe(true);
    }
    // the part of the world the view shows is the whole thing: nothing but the pit is built on
    for (const b of buildingsOf(rig)) {
      expect(b.x).toBeGreaterThanOrEqual(61);
      expect(b.x).toBeLessThanOrEqual(78);
      expect(b.y).toBeGreaterThanOrEqual(56);
      expect(b.y).toBeLessThanOrEqual(72);
    }
  });

  it("is already running: every machine has its recipe, and all four kinds are mid-craft", () => {
    const rig = load();
    // two kits are sold already: the chain has worked; so are the ore and coal that went by the arm
    // into the pit during the warm-up, at 100 each
    const sold = rig.world.market.sold;
    expect(sold["machine-kit"]).toBe(2);
    expect(rig.head.money).toBe(2 * KIT + PIT_ITEM * ((sold["iron-ore"] ?? 0) + (sold.coal ?? 0)));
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
    // (68.5, 63.5) is the middle of the chain: every building has its middle on the screen (the
    // coal chests along y 56 under the top bar, the wire crafter at the bottom behind the hotbar),
    // and so does the pit.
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

  it("shows at least 6 tiles of the mixed belt from Ola's spot, clear of the top bar, the minimap and the hotbar", () => {
    // Ola's spot (68.5, 63.5): the belt along y 58 from (71, 58) to (65, 58) and beyond is 7 to 13
    // tiles up the screen from her, between the top bar (70 px, where the minimap starts) and the
    // hotbar (the screen's last 64 px). The corner pieces (inventory and chat buttons) are not on it.
    const [x, y] = DEMO_SPOTS[0] ?? [0, 0];
    const view = { x, y, zoom: ZOOM_DEFAULT, w: 844, h: 390 };
    const corners = cornerRects(view.w, view.h);
    const minimap = { x: view.w - 8 - 100, y: 70, w: 100, h: 100 };
    const clear = (tx: number, ty: number): boolean => {
      const p = toScreen(view, tx, ty);
      // a tile is 52 x 26 px: its whole diamond is clear when its middle is 13 px from the edges
      const box = { x: p.x - 26, y: p.y - 13, w: 52, h: 26 };
      return (
        box.x >= 0 &&
        box.x + box.w <= view.w &&
        box.y >= TOP_BAR &&
        box.y + box.h <= corners.hotbar.y &&
        ![minimap, corners.inventory, corners.chat].some((r) => overlaps(box, r))
      );
    };
    const seen = DEMO_ROUTE.filter(([tx, ty]) => clear(tx + 0.5, ty + 0.5));
    expect(seen.length).toBeGreaterThanOrEqual(6);
    // the front of the belt is in it: the tiles next to the splitter
    expect(seen.some(([tx, ty]) => tx === 71 && ty === 58)).toBe(true);
  });
});

describe("the demo world, 3 simulated minutes after the load", () => {
  it("sells 22 kits by belt and earns 264,000 for them, and 321,100 with ore and coal (worked out by hand at the top of the file)", () => {
    const { rig, money0, sold0, pit0, sales } = ran();
    // the kit sales are the ones that add 12,000: the pit's ore and coal add 100 at a time
    expect(sales.length).toBe(22);
    // exactly the hand count: the j-th kit is done at 128 + 240 j and sold 31 ticks later
    expect(sales).toEqual(
      Array.from({ length: 22 }, (_, j) => KIT_TICKS - KIT_T + KIT_TICKS * j + SALE_DELAY),
    );
    expect(sales.filter((t) => t <= 1_800)).toEqual([159, 399, 639, 879, 1119, 1359, 1599]);
    expect((rig.world.market.sold["machine-kit"] ?? 0) - sold0).toBe(22);
    // nothing but kits, ore and coal was sold, and nobody sold anything by hand
    expect(Object.keys(rig.world.market.sold).sort()).toEqual(["coal", "iron-ore", "machine-kit"]);
    expect(rig.world.market.sold["machine-kit"]).toBe(24);
    const pit = (rig.world.market.sold["iron-ore"] ?? 0) + (rig.world.market.sold.coal ?? 0);
    expect(rig.head.money).toBe(24 * KIT + PIT_ITEM * pit);
    expect(rig.head.money - money0).toBe(22 * KIT + PIT_ITEM * (pit - pit0));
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

  it("keeps ore and coal mixed on the belt, in every stretch of 4 tiles, every second for 3 minutes", () => {
    // every stretch of 4 tiles, every second from the load on, 3 minutes: ore and coal both there
    expect(ran().mixed).toEqual([]);
  });

  it("has supply for 5 minutes: each line hands out 60 items a minute out of 300, the pit buys what the smelter leaves", () => {
    const { supply, rig, pit0, minute, money0 } = ran();
    // 5 chests of 60 on each line, an item every 30 ticks from the last arm: 60 a minute
    expect(supply).toEqual([
      [300, 300],
      [240, 240],
      [180, 180],
      [120, 120],
    ]);
    // the smelter took 57 ore and 4 coal, so the pit bought 360 - 61 = 299, and 1 more that was
    // on the belt at the load (see the top of the file): 300 in 3 minutes, 101 in the first
    expect(pitOf(rig) - pit0).toBe(300);
    expect(minute.pit - pit0).toBe(101);
    expect(minute.money - money0).toBe(7 * KIT + PIT_ITEM * 101);
    expect(rig.head.money - money0).toBe(22 * KIT + PIT_ITEM * 300);
    // the belt ends the 3 minutes still carrying both
    const left = DEMO_ROUTE.flatMap(([x, y]) => (rig.beltAt(x, y)?.q ?? []).map(([item]) => item));
    expect(left).toContain("iron-ore");
    expect(left).toContain("coal");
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

  it("grows both young trees up while the chain runs: 5,400 ticks is more than either had left", () => {
    const { rig } = ran();
    for (const t of DEMO_TREES) {
      expect(t.grow).toBeLessThan(TICKS);
      const tile = tileAt(rig.world, t.x, t.y);
      expect(tile.tree, `${t.x},${t.y}`).toBe(true);
      expect(tile.young).toBe(0);
    }
  });
});
