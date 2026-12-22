import type { ActionOutcome } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { diffContent, emptyContent, fullPart } from "../../area/chunk";
import { type AreaCache, applyArea, cacheView, createAreaCache, resetArea } from "../../area/guest";
import type { ChunkContent } from "../../area/wire";
import { GROUND } from "../../gen";
import { SOUND, WORLD } from "../../tuning";
import type { Action, Event, Head, Snapshot } from "../../types";
import { terrainOf } from "../../world";
import { type ScenePlayer, SWING_FRAME_MS } from "../render";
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
  last: { wishes: { name: string; own: boolean; distance: number }[]; loops: unknown[] | null };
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
      if (r.fresh) f.latest = { at: f.now, snapshot: snap(r.left) };
      f.world = cacheView(f.cache, 7, SETTINGS);
      const out = d.frame(f);
      f.events = [];
      f.restored = false;
      r.last = {
        wishes: out.wishes.map((w) => ({ name: w.name, own: w.own, distance: w.distance })),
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
    const t0 = r.f.now;
    const heard = r.run(2000);
    const want = strikes(t0, r.f.now);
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
    const t0 = r.f.now;
    const heard = r.run(2000, 300);
    expect(heard.filter((n) => n === "mineHit!")).toHaveLength(strikes(t0, r.f.now));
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

  it("reset forgets the memory: the next frame is a first one", () => {
    const r = rig();
    r.settle();
    r.d.reset();
    r.head.phase = "shift";
    expect(r.frame()).toEqual([]);
  });
});
