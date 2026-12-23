import type { ActionOutcome } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { diffContent, emptyContent, fullPart } from "../../area/chunk";
import { type AreaCache, applyArea, cacheView, createAreaCache, resetArea } from "../../area/guest";
import type { ChunkContent } from "../../area/wire";
import { GROUND } from "../../gen";
import { SOUND, WORLD } from "../../tuning";
import type { Action, Event, Head, Snapshot } from "../../types";
import { terrainOf } from "../../world";
import {
  type Motion,
  newMotion,
  type ScenePlayer,
  STRIKE_FRAME,
  SWING_FRAME_MS,
  stepMotion,
  swingFrame,
} from "../render";
import { createDirector, type FrameFacts, type UiSound } from "./director";

const CHUNK = WORLD.chunk;
const SETTINGS = { side: 128, orePlenty: "normal" } as const;
const at = (x: number, y: number): string => String(y * CHUNK + x);

let nextId = 1;
const blank = (): ChunkContent => ({ ...emptyContent(), bl: "0".repeat(64) });
function content(f: (c: ChunkContent) => void, base: ChunkContent = blank()): ChunkContent {
  const c = structuredClone(base);
  f(c);
  return c;
}
const put = (cache: AreaCache, key: string, ver: number, c: ChunkContent) =>
  applyArea(cache, { k: "ch", key, ver, i: 0, n: 1, p: fullPart(c) });
const putDiff = (
  cache: AreaCache,
  key: string,
  ver: number,
  from: number,
  a: ChunkContent,
  b: ChunkContent,
) => applyArea(cache, { k: "ch", key, ver, from, i: 0, n: 1, p: diffContent(a, b) });

/** `from` with the tree on tile (x, y) of the chunk cut. */
const felled = (from: ChunkContent, x: number, y: number): ChunkContent =>
  content((c) => {
    c.tr[at(x, y)] = 0;
  }, from);

const player = (seat: number, x: number, y: number, more: Partial<ScenePlayer> = {}) =>
  ({
    seat,
    x,
    y,
    face: 0,
    working: false,
    job: 0,
    progress: 0,
    colour: "#fff",
    ...more,
  }) as ScenePlayer;

const NO_BELTS = { tile: () => undefined, runOf: () => undefined };

/** The heard names of a frame: a name, and "!" after it for your own. */
const label = (w: { name: string; own: boolean }): string => `${w.name}${w.own ? "!" : ""}`;

interface Rig {
  d: ReturnType<typeof createDirector>;
  f: FrameFacts;
  head: Head;
  cache: ReturnType<typeof createAreaCache>;
  /** Whether each frame brings a fresh snapshot. */
  fresh: boolean;
  /** The snapshot's whole seconds left. */
  left: number;
  /** What the last frame asked for. */
  last: {
    wishes: { name: string; own: boolean; distance: number; volume: number }[];
    loops: unknown[] | null;
  };
  /** One frame later; the names heard. */
  frame(dt?: number): string[];
  /** Frames for `ms`; all the names heard. */
  run(ms: number, dt?: number): string[];
  /** Past the quiet time and the listening time. */
  settle(): void;
}

function rig(where = { x: 20, y: 20 }): Rig {
  const cache = createAreaCache();
  const head = {
    seats: ["me", "you"],
    phase: "day",
    day: 1,
    settings: { ...SETTINGS, difficulty: "normal", priceMode: "fixed", dayMinutes: 10 },
  } as unknown as Head;
  const snap = (left: number): Snapshot =>
    ({ p: [], day: 1, phase: "day", left, money: 0, earned: 0, quota: 0 }) as unknown as Snapshot;
  const f: FrameFacts = {
    now: 1000,
    // Another scale than `now`, as the animation frame's is: a strike must follow this one.
    drawAt: 7013,
    restored: false,
    head,
    latest: { at: 1000, snapshot: snap(600) },
    events: [],
    scene: [player(0, where.x, where.y)],
    seat: 0,
    drawn: { x: where.x, y: where.y },
    predicted: null,
    camera: { x: where.x, y: where.y },
    push: { x: 0, y: 0 },
    cache,
    world: cacheView(cache, 7, SETTINGS),
    belts: NO_BELTS,
    rate: 1,
    open: 0,
    slip: false,
  };
  const d = createDirector();
  const r: Rig = {
    d,
    f,
    head,
    cache,
    fresh: true,
    left: 600,
    last: { wishes: [], loops: null },
    frame(dt = 16) {
      f.now += dt;
      f.drawAt += dt;
      if (r.fresh) f.latest = { at: f.now, snapshot: snap(r.left) };
      f.world = cacheView(f.cache, 7, SETTINGS);
      const out = r.d.frame(f);
      f.events = [];
      f.restored = false;
      r.last = {
        wishes: out.wishes.map((w) => ({
          name: w.name,
          own: w.own,
          distance: w.distance,
          volume: w.volume,
        })),
        loops: out.loops ? out.loops.map((l) => ({ ...l })) : null,
      };
      return r.last.wishes.map(label);
    },
    run(ms, dt = 16) {
      const heard: string[] = [];
      for (let t = 0; t < ms; t += dt) heard.push(...r.frame(dt));
      return heard;
    },
    settle() {
      r.run(4200, 100);
    },
  };
  return r;
}

const event = (e: Event): { event: Event } => ({ event: e });
const gain = (p: string, item: string): { event: Event } =>
  event({ t: "gain", p, items: [{ item, n: 1 }] } as Event);

describe("the game's state", () => {
  it("day passed, day failed, new day and game over, each once", () => {
    const r = rig();
    r.settle();
    r.head.phase = "shift";
    expect(r.frame()).toEqual(["dayPassed!"]);
    expect(r.run(500)).toEqual([]);
    r.head.phase = "day";
    expect(r.frame()).toEqual(["newDay!"]);
    r.head.phase = "over";
    expect(r.frame()).toEqual(["dayFailed!"]);
    expect(r.run(500)).toEqual([]);
  });

  it("the price slip sounds when it opens, 0.6 s later after a new day", () => {
    const r = rig();
    r.settle();
    r.f.slip = true;
    expect(r.frame()).toEqual(["prices!"]);
    expect(r.run(1000)).toEqual([]);
    r.f.slip = false;
    r.head.phase = "shift";
    r.run(100);
    r.head.phase = "day";
    r.f.slip = true;
    expect(r.frame()).toEqual(["newDay!"]);
    expect(r.run(500)).toEqual([]);
    expect(r.run(200)).toEqual(["prices!"]);
    expect(r.run(1000)).toEqual([]);
  });

  it("the first frame and a restored frame only set the memory", () => {
    const r = rig();
    r.head.phase = "shift";
    r.f.slip = true;
    r.f.open = 2;
    expect(r.frame()).toEqual([]);
    r.settle();
    expect(r.run(300)).toEqual([]);
    // A restored copy in another phase.
    r.head.phase = "day";
    r.f.restored = true;
    expect(r.frame()).toEqual([]);
    expect(r.run(500)).toEqual([]);
  });
});

describe("the interface", () => {
  it("open and close follow the number of open things", () => {
    const r = rig();
    r.settle();
    r.f.open = 1;
    expect(r.frame()).toEqual(["open!"]);
    r.f.open = 2;
    expect(r.frame()).toEqual(["open!"]);
    expect(r.run(300)).toEqual([]);
    r.f.open = 1;
    expect(r.frame()).toEqual(["close!"]);
    r.f.open = 0;
    expect(r.frame()).toEqual(["close!"]);
  });

  it("is silent when the day ends and the board closes its sheets", () => {
    const r = rig();
    r.settle();
    r.f.open = 1;
    r.frame();
    r.head.phase = "shift";
    r.f.open = 0;
    expect(r.frame()).toEqual(["dayPassed!"]);
    r.f.open = 1;
    expect(r.run(300)).toEqual([]);
    r.f.open = 0;
    expect(r.run(100)).toEqual([]);
    expect(r.run(600)).toEqual([]);
    r.f.open = 1;
    expect(r.frame()).toEqual(["open!"]);
  });

  it("is silent when the board opens its sheets for the new day, too", () => {
    const r = rig();
    r.settle();
    r.head.phase = "shift";
    r.frame();
    r.run(1000);
    r.f.open = 1;
    expect(r.frame()).toEqual(["open!"]);
    r.f.open = 0;
    expect(r.frame()).toEqual(["close!"]);
    r.f.open = 1;
    r.frame();
    r.head.phase = "day";
    r.f.open = 0;
    expect(r.frame()).toEqual(["newDay!"]);
    r.f.open = 1;
    expect(r.run(300)).toEqual([]);
    r.f.open = 0;
    expect(r.run(100)).toEqual([]);
    r.run(600);
    r.f.open = 1;
    expect(r.frame()).toEqual(["open!"]);
  });

  it("is silent when another cache empties a panel and brings it back", () => {
    const r = rig();
    r.settle();
    r.f.open = 1;
    r.frame();
    r.run(1000);
    r.f.cache = createAreaCache();
    r.f.open = 0;
    expect(r.frame()).toEqual([]);
    r.run(100);
    r.f.open = 1;
    expect(r.run(300)).toEqual([]);
    // Soon after, your own taps are heard again, well inside the quiet time.
    r.run(300);
    r.f.open = 0;
    expect(r.frame()).toEqual(["close!"]);
  });

  it("joined and left: other players' seats, not your own", () => {
    const r = rig();
    r.settle();
    r.head.seats = ["me", "you", "new"];
    expect(r.frame()).toEqual(["joined!"]);
    r.head.seats = ["me", "new"];
    expect(r.frame()).toEqual(["left!"]);
    r.head.seats = ["me", "new"].slice();
    expect(r.run(100)).toEqual([]);
    // One comes and one goes at once; yourself, never.
    r.head.seats = ["me", "newer"];
    expect(r.frame()).toEqual(["joined!", "left!"]);
  });

  it("chat: a new last line from someone else, after the board came up", () => {
    const r = rig();
    r.settle();
    r.d.chat([{ id: "a", from: "you", at: 500 }], "me", 1000);
    expect(r.frame()).toEqual([]);
    r.d.chat([{ id: "b", from: "me", at: 2000 }], "me", 1000);
    expect(r.frame()).toEqual([]);
    r.d.chat([{ id: "c", from: "you", at: 2000 }], "me", 1000);
    expect(r.frame()).toEqual(["chat!"]);
    r.d.chat([{ id: "c", from: "you", at: 2000 }], "me", 1000);
    expect(r.frame()).toEqual([]);
  });

  it("chat: your own sending line at the end does not hide the lines of others", () => {
    const r = rig();
    r.settle();
    const theirs = { id: "c", from: "you", at: 2000 };
    const mine = { id: "d", from: "me", at: 2100 };
    r.d.chat([theirs, mine], "me", 1000);
    expect(r.frame()).toEqual(["chat!"]);
    r.d.chat([theirs, mine], "me", 1000);
    expect(r.frame()).toEqual([]);
    r.d.chat([theirs, mine, { id: "e", from: "you", at: 2200 }], "me", 1000);
    expect(r.frame()).toEqual(["chat!"]);
    // Yours again at the end: nothing new from others.
    r.d.chat(
      [theirs, mine, { id: "e", from: "you", at: 2200 }, { id: "f", from: "me", at: 2300 }],
      "me",
      1000,
    );
    expect(r.frame()).toEqual([]);
  });

  it("a chat line that came while the page was hidden is silent on return", () => {
    const r = rig();
    r.settle();
    r.d.chat([{ id: "c", from: "you", at: 2000 }], "me", 1000);
    // No frames while hidden: the next one comes after a gap.
    expect(r.frame(5000)).toEqual([]);
    expect(r.run(500)).toEqual([]);
    // A line after the return sounds again.
    r.run(4000, 100);
    r.d.chat([{ id: "d", from: "you", at: 9000 }], "me", 1000);
    expect(r.frame()).toEqual(["chat!"]);
  });

  it("a chat line in quiet time is silent", () => {
    const r = rig();
    r.frame();
    r.d.chat([{ id: "c", from: "you", at: 2000 }], "me", 1000);
    expect(r.frame()).toEqual([]);
  });
});

describe("moving", () => {
  it("a step for every 3 tiles walked, yours at your feet, others at their place", () => {
    const r = rig();
    r.settle();
    let mine = 20;
    let theirs = 26;
    r.f.scene = [player(0, mine, 20), player(1, theirs, 20)];
    r.frame();
    const heard: { name: string; own: boolean; distance: number }[] = [];
    for (let i = 0; i < 100; i++) {
      mine += 0.1;
      if (i < 50) theirs += 0.1;
      r.f.scene = [player(0, mine, 20), player(1, theirs, 20)];
      r.f.drawn = { x: mine, y: 20 };
      r.frame();
      heard.push(...r.last.wishes);
    }
    const own = heard.filter((w) => w.own);
    const others = heard.filter((w) => !w.own);
    expect(own.map((w) => w.name)).toEqual(["step", "step", "step"]);
    expect(own.every((w) => w.distance === 0)).toBe(true);
    expect(others.map((w) => w.name)).toEqual(["step"]);
    expect(others[0]?.distance).toBeGreaterThan(0);
  });

  it("a move of more than 2 tiles in a frame only sets the memory", () => {
    const r = rig();
    r.settle();
    r.f.scene = [player(0, 20, 20), player(1, 24, 20)];
    r.frame();
    for (let i = 0; i < 20; i++) {
      r.f.scene = [player(0, 20, 20), player(1, i % 2 === 0 ? 28 : 24, 20)];
      expect(r.frame()).toEqual([]);
    }
  });

  it("is kept by player id: a seat number that moves on does not step", () => {
    const r = rig();
    r.settle();
    r.f.scene = [player(0, 20, 20), player(1, 25, 20)];
    r.frame();
    // "you" walks 2.9 tiles in 29 frames: nearly a step.
    for (let i = 1; i <= 29; i++) {
      r.f.scene = [player(0, 20, 20), player(1, 25 + i * 0.1, 20)];
      r.frame();
    }
    // They leave; another takes seat 1, 0.5 tiles on from where they stood.
    r.head.seats = ["me", "third"];
    r.f.scene = [player(0, 20, 20), player(1, 28.4, 20)];
    expect(r.frame()).toEqual(["joined!", "left!"]);
    r.f.scene = [player(0, 20, 20), player(1, 28.9, 20)];
    expect(r.frame()).toEqual([]);
  });

  it("a bump when you push against water, once, again after you moved", () => {
    const world = cacheView(createAreaCache(), 7, SETTINGS);
    // A water tile with ground to its west.
    let spot: { x: number; y: number } | null = null;
    for (let cy = 0; cy < 8 && !spot; cy++) {
      for (let cx = 0; cx < 8 && !spot; cx++) {
        const t = terrainOf(world, cx, cy);
        for (let i = 1; i < CHUNK * CHUNK && !spot; i++) {
          if (i % CHUNK > 0 && t.ground[i] !== GROUND && t.ground[i - 1] === GROUND) {
            spot = { x: cx * CHUNK + (i % CHUNK), y: cy * CHUNK + Math.floor(i / CHUNK) };
          }
        }
      }
    }
    if (!spot) throw new Error("the test map has no shore");
    const stand = { x: spot.x - 0.3, y: spot.y + 0.5 };
    const r = rig(stand);
    r.f.predicted = stand;
    r.settle();
    r.f.push = { x: 1, y: 0 };
    // Not at once: the position must stand still for 120 ms.
    expect(r.run(100)).toEqual([]);
    expect(r.run(100)).toEqual(["bump!"]);
    // Once, however long you push.
    expect(r.run(3000)).toEqual([]);
    // Let go, push again: not before you moved.
    r.f.push = { x: 0, y: 0 };
    r.run(200);
    r.f.push = { x: 1, y: 0 };
    expect(r.run(1500)).toEqual([]);
    // Moved, back to the wall: again, and no sooner than a second after the last.
    r.f.push = { x: 0, y: 0 };
    r.f.predicted = { x: stand.x - 0.5, y: stand.y };
    r.run(100);
    r.f.predicted = stand;
    r.f.push = { x: 1, y: 0 };
    expect(r.run(500)).toEqual(["bump!"]);
  });

  it("no bump pushing over open ground", () => {
    // Beside the pit, where the map is cleared.
    const stand = { x: 58.5, y: 64.5 };
    const r = rig(stand);
    r.f.predicted = stand;
    r.settle();
    r.f.push = { x: 1, y: 0 };
    expect(r.run(1000)).toEqual([]);
  });
});

describe("digging", () => {
  const strikes = (t0: number, t1: number): number => {
    let n = 0;
    for (let t = Math.floor(t0 / SWING_FRAME_MS) + 1; t <= Math.floor(t1 / SWING_FRAME_MS); t++) {
      if (t % 4 === 2) n++;
    }
    return n;
  };

  it("a hit when the drawn swing enters its strike frame: mine for job 1, chop for job 2", () => {
    const r = rig();
    r.settle();
    r.f.scene = [
      player(0, 20, 20, { working: true, job: 1 }),
      player(1, 24, 20, { working: true, job: 2 }),
      player(2, 22, 24, { working: false, job: 1 }),
    ];
    // A player seen for the first time only sets the memory.
    r.frame();
    const t0 = r.f.drawAt;
    const heard = r.run(2000);
    const want = strikes(t0, r.f.drawAt);
    expect(want).toBeGreaterThanOrEqual(4);
    expect(heard.filter((n) => n === "mineHit!")).toHaveLength(want);
    expect(heard.filter((n) => n === "chopHit")).toHaveLength(want);
    expect(heard.filter((n) => n.startsWith("mineHit") || n.startsWith("chopHit"))).toHaveLength(
      2 * want,
    );
  });

  it("holds when frames are slow: a strike that fell between two frames still sounds", () => {
    const r = rig();
    r.settle();
    r.f.scene = [player(0, 20, 20, { working: true, job: 1 })];
    const t0 = r.f.drawAt;
    const heard = r.run(2000, 300);
    expect(heard.filter((n) => n === "mineHit!")).toHaveLength(strikes(t0, r.f.drawAt));
  });

  it("follows the drawn clock, not the session's: a frame's `now` that jumps does not strike", () => {
    const r = rig();
    r.settle();
    r.f.scene = [player(0, 20, 20, { working: true, job: 1 })];
    r.frame();
    // The animation clock stands where it is (one frame of the swing); the session clock moves on.
    const heard: string[] = [];
    for (let i = 0; i < 50; i++) {
      r.f.now += 16;
      r.f.latest = { at: r.f.now, snapshot: r.f.latest?.snapshot as Snapshot };
      heard.push(...r.d.frame(r.f).wishes.map(label));
    }
    expect(heard.filter((n) => n.includes("Hit"))).toEqual([]);
  });

  it("with a tool the strikes come twice as often and a little softer, per player", () => {
    const r = rig();
    r.settle();
    r.f.scene = [
      player(0, 20, 20, { working: true, job: 1, tool: true }),
      player(1, 24, 20, { working: true, job: 1 }),
    ];
    r.frame();
    const mine: number[] = [];
    const theirs: number[] = [];
    for (let t = 0; t < 4000; t += 16) {
      r.frame(16);
      for (const w of r.last.wishes) {
        if (w.name !== "mineHit") continue;
        (w.own ? mine : theirs).push(w.volume);
      }
    }
    // 4 s of swings of 440 ms: 9 whole ones; with a tool twice that.
    expect(theirs.length).toBeGreaterThanOrEqual(8);
    expect(mine.length).toBeGreaterThanOrEqual(2 * theirs.length - 1);
    expect(mine.length).toBeLessThanOrEqual(2 * theirs.length + 1);
    expect(Math.max(...mine)).toBeCloseTo(0.8, 5);
    // The other player is heard from 4 tiles away: the same volume without a tool for either.
    expect(Math.max(...theirs)).toBeLessThan(1);
    const away = theirs[0] as number;
    expect(theirs.every((v) => v === away)).toBe(true);
  });

  it("another player's tool doubles their strikes too, and not yours", () => {
    const r = rig();
    r.settle();
    r.f.scene = [
      player(0, 20, 20, { working: true, job: 2 }),
      player(1, 24, 20, { working: true, job: 2, tool: true }),
    ];
    r.frame();
    const heard = r.run(2000);
    const own = heard.filter((n) => n === "chopHit!").length;
    const other = heard.filter((n) => n === "chopHit").length;
    // 2 s is 4.5 swings.
    expect(own).toBeGreaterThanOrEqual(4);
    expect(other).toBeGreaterThanOrEqual(2 * own - 1);
    expect(other).toBeLessThanOrEqual(2 * own + 1);
  });

  it("a tool turned on does not make a burst: the clock gains time, a frame strikes once", () => {
    const r = rig();
    r.settle();
    r.f.scene = [player(0, 20, 20, { working: true, job: 1 })];
    r.run(1000);
    r.f.scene = [player(0, 20, 20, { working: true, job: 1, tool: true })];
    for (let i = 0; i < 100; i++) {
      r.frame();
      expect(r.last.wishes.filter((w) => w.name === "mineHit").length).toBeLessThanOrEqual(1);
    }
  });

  it("no strike once the day is over or the factory stands, though the row still says working", () => {
    const r = rig();
    r.settle();
    r.f.scene = [
      player(0, 20, 20, { working: true, job: 1 }),
      player(1, 24, 20, { working: true, job: 2 }),
    ];
    expect(r.run(1000).filter((n) => n.includes("Hit"))).not.toEqual([]);
    // The report screen: the head is "shift" or "over".
    for (const phase of ["shift", "over"] as const) {
      r.head.phase = phase;
      r.run(300);
      expect(r.run(2000).filter((n) => n.includes("Hit"))).toEqual([]);
      r.head.phase = "day";
      r.run(300);
    }
    // Waiting for a let-in or paused: the rate is 0.
    r.f.rate = 0;
    expect(r.run(2000).filter((n) => n.includes("Hit"))).toEqual([]);
    r.f.rate = 1;
    expect(r.run(1000).filter((n) => n.includes("Hit"))).not.toEqual([]);
  });

  it("keeps the swing clock by seat, as the renderer does: after a seat shifts the strikes stay on the drawn swing", () => {
    const r = rig();
    r.head.seats = ["me", "gone", "third"];
    r.settle();
    // What the renderer keeps: one clock for each seat, never cleared.
    const drawn = [newMotion(), newMotion(), newMotion()];
    const want: number[] = [];
    const heard: number[] = [];
    let n = 0;
    const frame = (): void => {
      n++;
      const names = r.frame();
      for (const p of r.f.scene) {
        const m = drawn[p.seat] as Motion;
        const was = swingFrame(m.at + m.extra);
        stepMotion(m, p.x, p.y, r.f.drawAt, p.tool === true);
        const is = swingFrame(r.f.drawAt + m.extra);
        if (p.job === 2 && was !== STRIKE_FRAME && is === STRIKE_FRAME) want.push(n);
      }
      if (names.includes("chopHit")) heard.push(n);
    };
    const me = player(0, 20, 20);
    r.f.scene = [
      me,
      player(1, 24, 20, { working: true, job: 1, tool: true }),
      player(2, 28, 20, { working: true, job: 2 }),
    ];
    for (let t = 0; t < 5000; t += 16) frame();
    // The one at seat 1 leaves: the third moves down.
    r.head.seats = ["me", "third"];
    r.f.scene = [me, player(1, 28, 20, { working: true, job: 2 })];
    want.length = 0;
    heard.length = 0;
    for (let t = 0; t < 2000; t += 16) frame();
    expect(want.length).toBeGreaterThanOrEqual(4);
    expect(heard).toEqual(want);
  });

  it("a pause (the owner away, a connection slip) holds the strikes and brings them back without a burst", () => {
    const r = rig();
    r.settle();
    r.f.scene = [
      player(0, 20, 20, { working: true, job: 1 }),
      player(1, 24, 20, { working: true, job: 2, tool: true }),
    ];
    r.run(1000);
    r.f.rate = 0;
    // The animation clock runs on while the factory stands: the picture's swing does.
    expect(r.run(5000, 100).filter((n) => n.includes("Hit"))).toEqual([]);
    r.f.rate = 1;
    const t0 = r.f.drawAt;
    const heard = r.run(2000);
    const want = strikes(t0, r.f.drawAt);
    expect(heard.filter((n) => n === "mineHit!")).toHaveLength(want);
    const chops = heard.filter((n) => n === "chopHit").length;
    expect(chops).toBeGreaterThanOrEqual(2 * want - 1);
    expect(chops).toBeLessThanOrEqual(2 * want + 1);
  });
});

describe("chunk changes", () => {
  const base = blank();

  /** A rig with chunk 1,1 installed and listened to. */
  function listening(): Rig {
    const r = rig();
    put(r.cache, "1,1", 1, base);
    r.settle();
    return r;
  }

  it("a tree fell: once, at its place, not yours", () => {
    const r = listening();
    putDiff(r.cache, "1,1", 2, 1, base, felled(base, 3, 3));
    expect(r.frame()).toEqual(["treeFall"]);
    expect(r.last.wishes[0]?.distance).toBeGreaterThan(0);
    expect(r.run(500)).toEqual([]);
  });

  /** `from` with the tree on tile (x, y) of the chunk in this state: 0 cut, 1 full, 2 and 3 young. */
  const treeIs = (from: ChunkContent, x: number, y: number, v: 0 | 1 | 2 | 3): ChunkContent =>
    content((c) => {
      c.tr[at(x, y)] = v;
    }, from);

  it("a tree fell: only a full tree makes the sound, a young one that goes is silent", () => {
    const r = listening();
    let cur = base;
    let ver = 1;
    const go = (x: number, y: number, v: 0 | 1 | 2 | 3): void => {
      const next = treeIs(cur, x, y, v);
      putDiff(r.cache, "1,1", ver + 1, ver, cur, next);
      ver++;
      cur = next;
    };
    // The map's own tree has no entry before; the cut is a 0.
    go(3, 3, 0);
    expect(r.frame()).toEqual(["treeFall"]);
    // A grown tree: a 1 that is cut.
    go(6, 6, 1);
    expect(r.run(200)).toEqual([]);
    go(6, 6, 0);
    expect(r.frame()).toEqual(["treeFall"]);
    // A young tree, in either stage, that goes.
    go(8, 8, 2);
    expect(r.frame()).toEqual(["plant"]);
    go(8, 8, 0);
    expect(r.run(300)).toEqual([]);
    go(9, 9, 2);
    expect(r.frame()).toEqual(["plant"]);
    go(9, 9, 3);
    expect(r.run(100)).toEqual([]);
    go(9, 9, 0);
    expect(r.run(300)).toEqual([]);
  });

  it("a sapling planted by someone else, and a tree that grew up", () => {
    const r = listening();
    const one = treeIs(base, 4, 4, 2);
    putDiff(r.cache, "1,1", 2, 1, base, one);
    expect(r.frame()).toEqual(["plant"]);
    expect(r.last.wishes[0]?.distance).toBeGreaterThan(0);
    // The second stage is silent.
    const two = treeIs(base, 4, 4, 3);
    putDiff(r.cache, "1,1", 3, 2, one, two);
    expect(r.run(300)).toEqual([]);
    // Full size.
    const full = treeIs(base, 4, 4, 1);
    putDiff(r.cache, "1,1", 4, 3, two, full);
    expect(r.frame()).toEqual(["treeGrown"]);
    expect(r.run(300)).toEqual([]);
    // Planted on a tile where a tree was cut.
    const cut = treeIs(full, 4, 4, 0);
    putDiff(r.cache, "1,1", 5, 4, full, cut);
    expect(r.frame()).toEqual(["treeFall"]);
    putDiff(r.cache, "1,1", 6, 5, cut, treeIs(cut, 4, 4, 2));
    expect(r.frame()).toEqual(["plant"]);
  });

  it("a full chunk with young trees, and a young tree out of hearing, are silent", () => {
    const r = listening();
    put(r.cache, "1,1", 5, treeIs(base, 4, 4, 2));
    expect(r.run(300)).toEqual([]);
    const far = rig();
    put(far.cache, "7,7", 1, base);
    put(far.cache, "1,1", 1, base);
    far.settle();
    putDiff(far.cache, "7,7", 2, 1, base, treeIs(base, 4, 4, 2));
    expect(far.run(300)).toEqual([]);
  });

  describe("a jammed smelter", () => {
    const MUCH = { coal: 5, ore: 6, stone: 7 } as const;
    const smelter = (status: number): ChunkContent =>
      content((c) => {
        c.b[at(4, 4)] = ["smelter", 0, 77, "p"];
        c.mc[at(4, 4)] = [-1, status];
      });
    const next = (r: Rig, ver: number, a: ChunkContent, b: ChunkContent): void => {
      putDiff(r.cache, "1,1", ver, ver - 1, a, b);
    };

    it("sounds once when the label appears, for each of the three", () => {
      for (const much of [MUCH.coal, MUCH.ore, MUCH.stone]) {
        const r = rig();
        put(r.cache, "1,1", 1, smelter(1));
        r.settle();
        next(r, 2, smelter(1), smelter(much));
        expect(r.frame()).toEqual(["jam"]);
        expect(r.last.wishes[0]?.distance).toBeGreaterThan(0);
        expect(r.run(500)).toEqual([]);
      }
    });

    it("is silent for the other statuses and for one jam turning into another", () => {
      const r = rig();
      put(r.cache, "1,1", 1, smelter(0));
      r.settle();
      let ver = 1;
      let was = smelter(0);
      for (const st of [1, 2, 3, 4, 0]) {
        next(r, ++ver, was, smelter(st));
        was = smelter(st);
        expect(r.run(100)).toEqual([]);
      }
      next(r, ++ver, was, smelter(MUCH.coal));
      expect(r.frame()).toEqual(["jam"]);
      was = smelter(MUCH.coal);
      next(r, ++ver, was, smelter(MUCH.ore));
      expect(r.run(100)).toEqual([]);
      next(r, ++ver, smelter(MUCH.ore), smelter(MUCH.stone));
      expect(r.run(100)).toEqual([]);
    });

    it("a smelter that flickers is heard once per 30 s, each smelter by itself", () => {
      const r = rig();
      const two = (a: number, b: number): ChunkContent =>
        content((c) => {
          c.b[at(4, 4)] = ["smelter", 0, 77, "p"];
          c.mc[at(4, 4)] = [-1, a];
          c.b[at(10, 4)] = ["smelter", 0, 78, "p"];
          c.mc[at(10, 4)] = [-1, b];
        });
      put(r.cache, "1,1", 1, two(1, 1));
      r.settle();
      next(r, 2, two(1, 1), two(MUCH.coal, 1));
      expect(r.frame()).toEqual(["jam"]);
      // Off and on again within 30 s: silent. Another smelter has its own time.
      next(r, 3, two(MUCH.coal, 1), two(1, 1));
      r.run(1000);
      next(r, 4, two(1, 1), two(MUCH.coal, 1));
      expect(r.run(1000)).toEqual([]);
      next(r, 5, two(MUCH.coal, 1), two(MUCH.coal, MUCH.ore));
      expect(r.frame()).toEqual(["jam"]);
      // After 30 s it is news again.
      next(r, 6, two(MUCH.coal, MUCH.ore), two(1, MUCH.ore));
      r.run(30000, 100);
      next(r, 7, two(1, MUCH.ore), two(MUCH.coal, MUCH.ore));
      expect(r.frame()).toEqual(["jam"]);
    });

    it("a jam out of hearing is no wish and does not start the 30 s", () => {
      const r = rig();
      // Tile (42, 20): its chunk is within hearing of the listener at x 20, the smelter is not.
      const there = (status: number): ChunkContent =>
        content((c) => {
          c.b[at(10, 4)] = ["smelter", 0, 79, "p"];
          c.mc[at(10, 4)] = [-1, status];
        });
      put(r.cache, "2,1", 1, there(1));
      r.settle();
      putDiff(r.cache, "2,1", 2, 1, there(1), there(MUCH.coal));
      expect(r.frame()).toEqual([]);
      // Walk up to it, in steps too short to count as a jump.
      for (const x of [25, 30, 35]) {
        r.f.drawn = { x, y: 20 };
        r.f.camera = r.f.drawn;
        r.f.scene = [player(0, x, 20)];
        r.run(100);
      }
      putDiff(r.cache, "2,1", 3, 2, there(MUCH.coal), there(1));
      r.run(100);
      putDiff(r.cache, "2,1", 4, 3, there(1), there(MUCH.coal));
      expect(r.frame()).toEqual(["jam"]);
    });

    it("quiet time and a full chunk are silent, and a jam heard in quiet time does not start the 30 s", () => {
      const r = rig();
      put(r.cache, "1,1", 1, smelter(1));
      r.settle();
      put(r.cache, "1,1", 2, smelter(MUCH.coal));
      expect(r.run(300)).toEqual([]);
      resetArea(r.cache);
      put(r.cache, "1,1", 3, smelter(1));
      r.frame();
      next(r, 4, smelter(1), smelter(MUCH.coal));
      expect(r.run(300)).toEqual([]);
      r.settle();
      next(r, 5, smelter(MUCH.coal), smelter(1));
      r.run(100);
      next(r, 6, smelter(1), smelter(MUCH.coal));
      expect(r.frame()).toEqual(["jam"]);
    });
  });

  it("ore dug out by hand (a `tk` diff), with no mine on the tile", () => {
    // A tile of the map (seed 7) with ore in it, and the listener in its chunk.
    const terrain = cacheView(createAreaCache(), 7, SETTINGS);
    let found: { cx: number; cy: number; index: number; amount: number } | null = null;
    for (let cy = 0; cy < SETTINGS.side / CHUNK && !found; cy++) {
      for (let cx = 0; cx < SETTINGS.side / CHUNK && !found; cx++) {
        const t = terrainOf(terrain, cx, cy);
        for (let i = 0; i < CHUNK * CHUNK && !found; i++) {
          const o = t.overlay[i] as number;
          const amount = t.amount[i] as number;
          if (o >= 1 && o <= 4 && amount >= 3) found = { cx, cy, index: i, amount };
        }
      }
    }
    if (!found) throw new Error("the test map has no ore");
    const { cx, cy, index, amount } = found;
    const key = `${cx},${cy}`;
    const r = rig({ x: cx * CHUNK + 8, y: cy * CHUNK + 8 });
    const taken = (n: number): ChunkContent =>
      content((c) => {
        c.tk[String(index)] = n;
      });
    put(r.cache, key, 1, taken(amount - 2));
    r.settle();
    // Some left: silent. Nothing left: heard, once.
    putDiff(r.cache, key, 2, 1, taken(amount - 2), taken(amount - 1));
    expect(r.run(300)).toEqual([]);
    putDiff(r.cache, key, 3, 2, taken(amount - 1), taken(amount));
    expect(r.frame()).toEqual(["oreOut"]);
    expect(r.run(300)).toEqual([]);
  });

  it("a mine ran empty", () => {
    const r = rig();
    const mined = content((c) => {
      c.b[at(4, 4)] = ["mine", 0, nextId++, "p"];
      c.mn[at(4, 4)] = [0, 0, 5];
    });
    put(r.cache, "1,1", 1, mined);
    r.settle();
    const empty = content((c) => {
      c.mn[at(4, 4)] = [0, 2, 0];
    }, mined);
    putDiff(r.cache, "1,1", 2, 1, mined, empty);
    expect(r.frame()).toEqual(["oreOut"]);
  });

  it("a building placed, turned and removed by someone else", () => {
    const r = listening();
    const placed = content((c) => (c.b[at(5, 5)] = ["belt", 0, nextId++, "p"]), base);
    putDiff(r.cache, "1,1", 2, 1, base, placed);
    expect(r.frame()).toEqual(["place"]);
    const turned = content((c) => {
      const b = placed.b[at(5, 5)] as [string, number, number, string];
      c.b[at(5, 5)] = [b[0], 1, b[2], b[3]];
    }, placed);
    putDiff(r.cache, "1,1", 3, 2, placed, turned);
    expect(r.frame()).toEqual(["turn"]);
    putDiff(r.cache, "1,1", 4, 3, turned, base);
    expect(r.frame()).toEqual(["remove"]);
  });

  it("a full chunk, even of a new version, is silent", () => {
    const r = listening();
    const one = felled(base, 3, 3);
    put(r.cache, "1,1", 5, one);
    expect(r.run(300)).toEqual([]);
    // And it is the base of the next diff.
    putDiff(r.cache, "1,1", 6, 5, one, felled(one, 4, 4));
    expect(r.frame()).toEqual(["treeFall"]);
  });

  it("a chunk out of hearing, or within hearing for less than 2 s, is silent", () => {
    const r = rig();
    put(r.cache, "7,7", 1, base);
    put(r.cache, "1,1", 1, base);
    r.settle();
    putDiff(r.cache, "7,7", 2, 1, base, felled(base, 3, 3));
    expect(r.run(300)).toEqual([]);
  });

  it("a chunk that just came within hearing is heard only after 2 s, with no jump and no quiet time", () => {
    const r = rig();
    // Chunk 4,1 starts 44 tiles east of the listener; hearing is 14 tiles from its near edge.
    const edge = 4 * CHUNK;
    put(r.cache, "4,1", 1, base);
    r.settle();
    const go = (x: number): void => {
      r.f.drawn = { x, y: 20 };
      r.f.camera = r.f.drawn;
      r.f.scene = [player(0, x, 20)];
    };
    const trees = (names: string[]): string[] => names.filter((n) => n === "treeFall");
    // Approach in steps of 5 tiles (a jump is more than 8, a stride more than 2): the quiet time
    // never starts. The last stop is just out of hearing.
    const stop = edge - SOUND.hearingTiles - 1;
    for (let x = 20; x < stop; x += 5) {
      go(x);
      r.run(100);
    }
    go(stop);
    r.run(100);
    const one = felled(base, 3, 3);
    putDiff(r.cache, "4,1", 2, 1, base, one);
    expect(trees(r.run(300))).toEqual([]);
    // Two tiles on: the chunk is within hearing now. A diff in the first 2 s is not heard...
    go(stop + 2);
    r.run(100);
    const two = felled(one, 4, 4);
    putDiff(r.cache, "4,1", 3, 2, one, two);
    expect(trees(r.run(1000))).toEqual([]);
    // ...one after it is.
    r.run(1000);
    putDiff(r.cache, "4,1", 4, 3, two, felled(two, 5, 5));
    expect(trees(r.run(100))).toEqual(["treeFall"]);
  });

  it("another cache, a new stream or a quiet time makes the changes silent", () => {
    const r = listening();
    resetArea(r.cache);
    putDiff(r.cache, "1,1", 2, 1, base, felled(base, 3, 3));
    expect(r.run(500)).toEqual([]);
  });

  it("the changes of one diff: the nearest of each name is the mixer's job, each is a wish", () => {
    const r = listening();
    const many = content((c) => {
      for (let x = 0; x < 6; x++) c.b[at(x, 8)] = ["belt", 0, nextId++, "p"];
    }, base);
    putDiff(r.cache, "1,1", 2, 1, base, many);
    expect(r.frame()).toEqual(["place", "place", "place", "place", "place", "place"]);
  });
});

describe("your own builds and their chunk change", () => {
  const base = blank();
  const place = (x: number, y: number): Action => ({
    type: "place",
    slot: 0,
    item: "belt",
    x,
    y,
    rot: 0,
  });
  const remove = (x: number, y: number): Action => ({ type: "remove", x, y });
  const withBelt = content((c) => (c.b[at(5, 5)] = ["belt", 0, nextId++, "p"]), base);
  const T = { x: CHUNK + 5, y: CHUNK + 5 };

  function listening(from: ChunkContent = base): Rig {
    const r = rig();
    put(r.cache, "1,1", 1, from);
    r.settle();
    return r;
  }

  it("the chunk change comes before the answer: the answer plays, the change does not", () => {
    const r = listening();
    const a = place(T.x, T.y);
    r.d.sent(a);
    putDiff(r.cache, "1,1", 2, 1, base, withBelt);
    expect(r.frame()).toEqual([]);
    r.d.answered(a, "accepted");
    expect(r.frame()).toEqual(["place!"]);
    expect(r.run(500)).toEqual([]);
  });

  it("the chunk change comes after the answer", () => {
    const r = listening();
    const a = place(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "accepted");
    expect(r.frame()).toEqual(["place!"]);
    r.run(200);
    putDiff(r.cache, "1,1", 2, 1, base, withBelt);
    expect(r.frame()).toEqual([]);
  });

  it("is silent in quiet time too, and takes the note", () => {
    const r = rig();
    put(r.cache, "1,1", 1, base);
    r.run(500, 100);
    const a = place(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "accepted");
    putDiff(r.cache, "1,1", 2, 1, base, withBelt);
    // Still quiet: the answer sounds, the change does not.
    expect(r.frame()).toEqual(["place!"]);
    r.settle();
    // Someone else turns the same tile later: that is news again.
    const turned = content((c) => {
      const b = withBelt.b[at(5, 5)] as [string, number, number, string];
      c.b[at(5, 5)] = [b[0], 2, b[2], b[3]];
    }, withBelt);
    putDiff(r.cache, "1,1", 3, 2, withBelt, turned);
    expect(r.frame()).toEqual(["turn"]);
  });

  it("a refused or cancelled action takes its note away", () => {
    for (const outcome of ["refused", "cancelled"] as ActionOutcome[]) {
      const r = listening();
      const a = place(T.x, T.y);
      r.d.sent(a);
      r.d.answered(a, outcome);
      expect(r.frame()).toEqual(outcome === "refused" ? ["refused!"] : []);
      // Another player builds there: it is heard.
      putDiff(r.cache, "1,1", 2, 1, base, withBelt);
      expect(r.frame()).toEqual(["place"]);
    }
  });

  it("a note nobody took goes 5 s after the answer", () => {
    const r = listening();
    const a = place(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "accepted");
    r.frame();
    r.run(5500);
    putDiff(r.cache, "1,1", 2, 1, base, withBelt);
    expect(r.frame()).toEqual(["place"]);
  });

  it("place, remove, place on one tile: three answers and no chunk change", () => {
    const r = listening();
    const heard: string[] = [];
    const a1 = place(T.x, T.y);
    r.d.sent(a1);
    putDiff(r.cache, "1,1", 2, 1, base, withBelt);
    heard.push(...r.frame());
    r.d.answered(a1, "accepted");
    heard.push(...r.run(100));
    const a2 = remove(T.x, T.y);
    r.d.sent(a2);
    r.d.answered(a2, "accepted");
    heard.push(...r.frame());
    putDiff(r.cache, "1,1", 3, 2, withBelt, base);
    heard.push(...r.run(100));
    const again = content((c) => (c.b[at(5, 5)] = ["belt", 0, nextId++, "p"]), base);
    const a3 = place(T.x, T.y);
    r.d.sent(a3);
    putDiff(r.cache, "1,1", 4, 3, base, again);
    heard.push(...r.frame());
    r.d.answered(a3, "accepted");
    heard.push(...r.run(100));
    expect(heard).toEqual(["place!", "remove!", "place!"]);
  });

  it("removing a big building by any of its tiles is noted by where it starts", () => {
    const smelter = content((c) => {
      c.b[at(2, 2)] = ["smelter", 0, nextId++, "p"];
      c.mc[at(2, 2)] = [-1, 1];
    }, base);
    const r = listening(smelter);
    const a = remove(CHUNK + 3, CHUNK + 3);
    r.d.sent(a);
    putDiff(r.cache, "1,1", 2, 1, smelter, base);
    expect(r.frame()).toEqual([]);
    r.d.answered(a, "accepted");
    expect(r.frame()).toEqual(["remove!"]);
  });

  it("a place that turned a belt plays turn", () => {
    const r = listening();
    const a = place(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "accepted", { turned: true });
    expect(r.frame()).toEqual(["turn!"]);
  });
});

describe("your own planting and its chunk change", () => {
  const base = blank();
  const plant = (x: number, y: number): Action => ({ type: "plant", slot: 0, x, y });
  const T = { x: CHUNK + 5, y: CHUNK + 5 };
  const sapling = content((c) => (c.tr[at(5, 5)] = 2), base);
  const belt = content((c) => (c.b[at(5, 5)] = ["belt", 0, nextId++, "p"]), base);

  function listening(): Rig {
    const r = rig();
    put(r.cache, "1,1", 1, base);
    r.settle();
    return r;
  }

  it("the change before the answer: the answer plays, the change does not", () => {
    const r = listening();
    const a = plant(T.x, T.y);
    r.d.sent(a);
    putDiff(r.cache, "1,1", 2, 1, base, sapling);
    expect(r.frame()).toEqual([]);
    r.d.answered(a, "accepted");
    expect(r.frame()).toEqual(["plant!"]);
    expect(r.run(500)).toEqual([]);
  });

  it("the change after the answer", () => {
    const r = listening();
    const a = plant(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "accepted");
    expect(r.frame()).toEqual(["plant!"]);
    r.run(200);
    putDiff(r.cache, "1,1", 2, 1, base, sapling);
    expect(r.frame()).toEqual([]);
    // The tree growing up is news again.
    putDiff(
      r.cache,
      "1,1",
      3,
      2,
      sapling,
      content((c) => (c.tr[at(5, 5)] = 1), base),
    );
    expect(r.frame()).toEqual(["treeGrown"]);
  });

  it("a refused or cancelled plant takes its note away", () => {
    const r = listening();
    const a = plant(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "refused");
    expect(r.frame()).toEqual(["refused!"]);
    putDiff(r.cache, "1,1", 2, 1, base, sapling);
    expect(r.frame()).toEqual(["plant"]);
  });

  it("a plant's note takes no building change on its tile, and a building's note no planting", () => {
    const r = listening();
    const a = plant(T.x, T.y);
    r.d.sent(a);
    putDiff(r.cache, "1,1", 2, 1, base, belt);
    expect(r.frame()).toEqual(["place"]);
    putDiff(r.cache, "1,1", 3, 2, belt, base);
    expect(r.frame()).toEqual(["remove"]);
    r.d.answered(a, "accepted");
    expect(r.frame()).toEqual(["plant!"]);
    // The note is still there: the plant's own change is silent.
    putDiff(r.cache, "1,1", 4, 3, base, sapling);
    expect(r.frame()).toEqual([]);

    const r2 = listening();
    const b: Action = { type: "place", slot: 0, item: "belt", x: T.x, y: T.y, rot: 0 };
    r2.d.sent(b);
    putDiff(r2.cache, "1,1", 2, 1, base, sapling);
    expect(r2.frame()).toEqual(["plant"]);
    r2.d.answered(b, "accepted");
    expect(r2.frame()).toEqual(["place!"]);
    putDiff(
      r2.cache,
      "1,1",
      3,
      2,
      sapling,
      content((c) => (c.b[at(5, 5)] = ["belt", 0, 9, "p"])),
    );
    expect(r2.frame()).toEqual([]);
  });

  it("a plant in quiet time sounds as an answer and takes its note", () => {
    const r = rig();
    put(r.cache, "1,1", 1, base);
    r.run(500, 100);
    const a = plant(T.x, T.y);
    r.d.sent(a);
    r.d.answered(a, "accepted");
    putDiff(r.cache, "1,1", 2, 1, base, sapling);
    expect(r.frame()).toEqual(["plant!"]);
    r.settle();
    putDiff(r.cache, "1,1", 3, 2, sapling, base);
    expect(r.frame()).toEqual([]);
  });
});

describe("what you do", () => {
  it("pickUp for what work gives, craftDone for the rest, only yours", () => {
    const r = rig();
    r.settle();
    r.f.events = [gain("me", "coal"), gain("me", "wood"), gain("me", "sapling")];
    expect(r.frame()).toEqual(["pickUp!", "pickUp!", "pickUp!"]);
    r.f.events = [gain("me", "gear"), gain("me", "plank"), gain("me", "iron-plate")];
    expect(r.frame()).toEqual(["craftDone!", "craftDone!", "craftDone!"]);
    r.f.events = [gain("you", "coal"), gain("you", "gear")];
    expect(r.frame()).toEqual([]);
  });

  it("a note for you is a refusal, a note for someone else is not", () => {
    const r = rig();
    r.settle();
    r.f.events = [
      event({ t: "note", p: "me", text: "No." }),
      event({ t: "note", p: "you", text: "No." }),
    ];
    expect(r.frame()).toEqual(["refused!"]);
  });

  it("the answers: what each accepted action says", () => {
    const r = rig();
    r.settle();
    const accepted: [Action, string][] = [
      [{ type: "move", from: 0, to: 1 }, "moveItem!"],
      [{ type: "machinePut", x: 0, y: 0, from: 0, item: "coal", slot: 3 }, "moveItem!"],
      [{ type: "machineTake", x: 0, y: 0, slot: 4 }, "moveItem!"],
      [{ type: "grab", x: 0, y: 0 }, "moveItem!"],
      [{ type: "sell", slot: 0 }, "sell!"],
      [{ type: "remove", x: 3, y: 3 }, "remove!"],
      [{ type: "craft", recipe: "gear", n: 1 }, "select!"],
      [{ type: "cancelCraft" }, "select!"],
      [{ type: "voteEndDay", on: true }, "select!"],
      [{ type: "setMineOre", x: 0, y: 0, ore: "coal" }, "select!"],
      [{ type: "machineRecipe", x: 0, y: 0, recipe: "gear" }, "select!"],
    ];
    for (const [action, name] of accepted) {
      r.d.sent(action);
      r.d.answered(action, "accepted");
      expect(r.frame(100)).toEqual([name]);
    }
    for (const action of [
      { type: "work", x: 1, y: 1 },
      { type: "openInv", player: "you" },
      { type: "closeInv" },
      { type: "goOn" },
    ] as Action[]) {
      r.d.sent(action);
      r.d.answered(action, "accepted");
      expect(r.frame(100)).toEqual([]);
    }
    const refused: Action = { type: "sell", slot: 0 };
    r.d.answered(refused, "refused");
    expect(r.frame()).toEqual(["refused!"]);
    r.d.answered(refused, "cancelled");
    expect(r.frame()).toEqual([]);
  });

  it("the sounds of the page", () => {
    const r = rig();
    for (const name of ["select", "open", "close", "turn", "refused"] as UiSound[]) {
      r.d.ui(name);
      expect(r.frame(100)).toEqual([`${name}!`]);
    }
    // In quiet time too: your own taps always sound.
    r.d.ui("select");
    expect(r.frame(100)).toEqual(["select!"]);
    // Several in one go come out in order.
    r.d.ui("open");
    r.d.ui("select");
    expect(r.frame(100)).toEqual(["open!", "select!"]);
  });
});

describe("quiet time", () => {
  it("the board coming up: nothing the news says plays for 3 s", () => {
    const r = rig();
    r.frame();
    r.f.events = [gain("me", "coal")];
    expect(r.frame(100)).toEqual([]);
    r.run(3000, 100);
    r.f.events = [gain("me", "coal")];
    expect(r.frame(100)).toEqual(["pickUp!"]);
  });

  const quietAfter = (cause: (r: Rig) => void, ms = 100): void => {
    const r = rig();
    r.settle();
    r.f.events = [gain("me", "coal")];
    expect(r.frame()).toEqual(["pickUp!"]);
    cause(r);
    r.f.events = [gain("me", "coal")];
    expect(r.frame(ms)).toEqual([]);
    r.run(2500, 100);
    r.f.events = [gain("me", "coal")];
    expect(r.frame(100)).toEqual([]);
    r.run(800, 100);
    r.f.events = [gain("me", "coal")];
    expect(r.frame(100)).toEqual(["pickUp!"]);
  };

  it("a restored copy", () => quietAfter((r) => (r.f.restored = true)));
  it("another cache", () => quietAfter((r) => (r.f.cache = createAreaCache())));
  it("a new stream", () => quietAfter((r) => resetArea(r.cache)));
  it("a page that was away (a gap of more than a second)", () => quietAfter(() => {}, 1500));
  it("the first snapshot after 2 s without one", () => {
    quietAfter((r) => {
      r.fresh = false;
      r.run(2600, 100);
      r.fresh = true;
    });
  });
  it("'Go on'", () => {
    const r = rig();
    r.head.waiting = true;
    r.settle();
    r.f.events = [gain("me", "coal")];
    r.head.waiting = undefined;
    expect(r.frame()).toEqual([]);
    r.run(2500, 100);
    r.f.events = [gain("me", "coal")];
    expect(r.frame(100)).toEqual([]);
    r.run(800, 100);
    r.f.events = [gain("me", "coal")];
    expect(r.frame(100)).toEqual(["pickUp!"]);
  });
  it("a jump of your own position by more than 8 tiles", () =>
    quietAfter((r) => {
      r.f.drawn = { x: 40, y: 20 };
      r.f.scene = [player(0, 40, 20)];
    }));

  it("the day's end and start still sound after 'Go on' and a jump", () => {
    const r = rig();
    r.head.waiting = true;
    r.settle();
    r.head.waiting = undefined;
    r.head.phase = "shift";
    expect(r.frame()).toEqual(["dayPassed!"]);
    r.f.drawn = { x: 50, y: 20 };
    r.f.scene = [player(0, 50, 20)];
    r.head.phase = "day";
    expect(r.frame()).toEqual(["newDay!"]);
  });

  it("the day's end does not sound in the other quiet times", () => {
    const r = rig();
    r.settle();
    r.f.restored = true;
    r.head.phase = "shift";
    expect(r.frame()).toEqual([]);
    r.head.phase = "day";
    expect(r.run(1000, 100)).toEqual([]);
    r.run(3000, 100);
    r.f.cache = createAreaCache();
    r.head.phase = "over";
    expect(r.frame()).toEqual([]);
  });

  it("steps and hits are memory too", () => {
    const r = rig();
    r.settle();
    r.f.scene = [player(0, 20, 20, { working: true, job: 1 })];
    r.frame();
    r.f.restored = true;
    const heard: string[] = [];
    for (let i = 0; i < 100; i++) {
      r.f.scene = [player(0, 20 + i * 0.05, 20, { working: true, job: 1 })];
      r.f.drawn = { x: 20 + i * 0.05, y: 20 };
      heard.push(...r.frame(16));
      // 100 frames of 16 ms: 1.6 s, the whole of it quiet from the restored frame on.
    }
    expect(heard).toEqual([]);
  });
});

describe("machines and music", () => {
  const mined = (status: number): ChunkContent =>
    content((c) => {
      c.b[at(4, 4)] = ["mine", 0, 7, "p"];
      c.mn[at(4, 4)] = [0, status, 5];
    });

  it("loops are looked up 4 times a second, and null in between", () => {
    const r = rig();
    put(r.cache, "1,1", 1, mined(0));
    r.settle();
    let looked = 0;
    let voices = 0;
    for (let i = 0; i < 100; i++) {
      r.frame(10);
      if (r.last.loops) {
        looked++;
        voices += r.last.loops.length;
      }
    }
    // One second: 4 looks, one voice each.
    expect(looked).toBeGreaterThanOrEqual(3);
    expect(looked).toBeLessThanOrEqual(5);
    expect(voices).toBe(looked);
  });

  it("a voice for a working mine, with its place; a waiting one is silent", () => {
    const r = rig();
    put(r.cache, "1,1", 1, mined(0));
    r.settle();
    r.run(300, 50);
    const look = (): unknown[] => {
      for (let i = 0; i < 40; i++) {
        r.frame(10);
        if (r.last.loops) return r.last.loops;
      }
      throw new Error("no look");
    };
    const first = look() as { id: string; loop: string; volume: number; pan: number }[];
    expect(first).toHaveLength(1);
    expect(first[0]?.loop).toBe("mine");
    expect(first[0]?.volume).toBeGreaterThan(0);
    expect(first[0]?.volume).toBeLessThanOrEqual(1);
    const waiting = mined(1);
    putDiff(r.cache, "1,1", 2, 1, mined(0), waiting);
    expect(look()).toHaveLength(0);
  });

  it("no loops and no music while the factory stands, or when no snapshot came for 2 s", () => {
    const r = rig();
    put(r.cache, "1,1", 1, mined(0));
    r.settle();
    const look = (): { loops: unknown[] | null; music: boolean } => {
      for (let i = 0; i < 40; i++) {
        r.frame(10);
        if (r.last.loops) return { loops: r.last.loops, music: true };
      }
      throw new Error("no look");
    };
    expect(look().loops).toHaveLength(1);
    r.f.rate = 0;
    expect(look().loops).toHaveLength(0);
    r.f.rate = 1;
    expect(look().loops).toHaveLength(1);
    r.fresh = false;
    r.run(2500, 100);
    expect(look().loops).toHaveLength(0);
  });

  it("the music follows the day clock, a part of a second between two snapshots' whole seconds", () => {
    const r = rig();
    r.left = 540;
    r.settle();
    const out = r.d.frame(r.f);
    expect(out.music).toMatchObject({ day: 1, dayMinutes: 10, rate: 1 });
    const a = out.music?.seconds as number;
    expect(a).toBeGreaterThanOrEqual(60);
    expect(a).toBeLessThanOrEqual(61);
    r.left = 539;
    r.frame(16);
    const b = r.d.frame(r.f).music?.seconds as number;
    expect(b).toBeGreaterThanOrEqual(61);
    expect(b).toBeLessThan(62);
  });

  it("the music goes with the rate, and stops when the factory stands or the owner is away", () => {
    const r = rig();
    r.settle();
    r.f.rate = 3;
    r.frame();
    expect(r.d.frame(r.f).music?.rate).toBe(3);
    r.f.rate = 0;
    expect(r.d.frame(r.f).music).toBeNull();
    r.f.rate = 1;
    expect(r.d.frame(r.f).music).not.toBeNull();
    r.fresh = false;
    r.run(2500, 100);
    expect(r.d.frame(r.f).music).toBeNull();
  });
});

describe("the whole", () => {
  it("allocates nothing a frame that has nothing to say: the same arrays every time", () => {
    const r = rig();
    r.settle();
    const a = r.d.frame(r.f);
    const wishes = a.wishes;
    const b = r.d.frame(r.f);
    expect(b).toBe(a);
    expect(b.wishes).toBe(wishes);
    expect(b.wishes).toHaveLength(0);
  });

  it("hearing is the shared number", () => {
    // The listener's reach is what the tuning says; a build far from it is silent.
    const r = rig();
    const far = SOUND.hearingTiles + 2 * CHUNK;
    r.f.drawn = { x: 20 + far, y: 20 };
    r.f.camera = r.f.drawn;
    r.f.scene = [player(0, 20 + far, 20)];
    put(r.cache, "1,1", 1, blank());
    r.settle();
    putDiff(r.cache, "1,1", 2, 1, blank(), felled(blank(), 3, 3));
    expect(r.run(300)).toEqual([]);
  });

  it("a new director has no memory: its first frame only sets it", () => {
    const r = rig();
    r.settle();
    r.d = createDirector();
    r.head.phase = "shift";
    expect(r.frame()).toEqual([]);
  });
});
