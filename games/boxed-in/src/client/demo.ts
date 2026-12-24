/**
 * A fake round for the renderer: 20 tokens walking in circles and shooting at each other on the test
 * map, with loot cards being taken, a knock-out, a drop-in landing and the lid closing. No relay,
 * no rules: positions and shots are plain functions of time, so a frame can be built for any `t`.
 *
 * `buildDemoFrame(t)` makes the `RealtimeFrame` the Board would get; `mountDemo(canvas)` runs the
 * whole client pipeline on it with an FPS counter, to mount on a dev route and record.
 */
import type { RealtimeFrame, RoundState } from "@games/realtime";
import { TICK_RATE } from "@games/realtime";
import { loadSprites } from "../art/sprites";
import { testMap } from "../rules/map";
import type { Event, LootEntry, Player, Snapshot, State } from "../rules/types";
import { createMinimap } from "./minimap";
import { createRenderer } from "./render";
import { createSceneBuilder } from "./scene";

export const DEMO_SEATS = 20;
/** The demo starts this far into the round so the lid is about to close. */
const TICK0 = 35 * TICK_RATE;
const KO_TICK = TICK0 + 12 * TICK_RATE;
const LAND_TICK = TICK0 + 3 * TICK_RATE;
const TURN = Math.PI * 2;
const SPEED = 3.2;

const CENTRES: readonly (readonly [number, number])[] = [
  [10, 10],
  [30, 10],
  [50, 6],
  [10, 31],
  [33, 32],
  [50, 36],
  [26, 52],
];

/** Whose view the demo shows; `?own=N` in the URL picks another seat (0 to 19). */
export let DEMO_OWN_SEAT = 0;
if (typeof location !== "undefined") {
  const n = Number(new URLSearchParams(location.search).get("own"));
  if (Number.isInteger(n) && n >= 0 && n < 20) DEMO_OWN_SEAT = n;
}

function orbit(seat: number): { cx: number; cy: number; r: number; w: number; p: number } {
  const c = CENTRES[seat % CENTRES.length] as readonly [number, number];
  const r = 3 + (seat % 3) * 1.4;
  const dir = seat % 2 === 0 ? 1 : -1;
  return {
    cx: c[0],
    cy: c[1],
    r,
    w: (dir * SPEED) / r,
    p: (seat / CENTRES.length) * TURN * 0.9 + seat,
  };
}

/** Where seat `seat` is at tick `tick` (fractional ticks allowed). */
export function demoPos(seat: number, tick: number): { x: number; y: number } {
  const o = orbit(seat);
  const a = o.p + (o.w * tick) / TICK_RATE;
  return { x: o.cx + Math.cos(a) * o.r, y: o.cy + Math.sin(a) * o.r };
}

function aimOf(seat: number, tick: number): number {
  const me = demoPos(seat, tick);
  const target = demoPos((seat + 3) % DEMO_SEATS, tick);
  return Math.atan2(target.y - me.y, target.x - me.x);
}

function gunOf(seat: number): number {
  return seat % 5;
}

function dead(seat: number, tick: number): boolean {
  return seat === DEMO_SEATS - 1 && tick >= KO_TICK;
}

function hpOf(seat: number, tick: number): number {
  if (dead(seat, tick)) return 0;
  const step = Math.floor((tick / TICK_RATE + seat * 1.3) / 4) % 8;
  return 100 - step * 10;
}

const code = (v: number): number => Math.round(v * 32);

/** The snapshot the host would send at (even) tick `tick`: positions now, shots of the last 2 ticks. */
export function demoSnapshot(tick: number): Snapshot {
  const p: number[][] = [];
  const b: number[][] = [];
  for (let seat = 0; seat < DEMO_SEATS; seat++) {
    const pos = demoPos(seat, tick);
    const aim = aimOf(seat, tick);
    const isDead = dead(seat, tick);
    const gliding = seat === 17 && tick < LAND_TICK;
    const gun = gunOf(seat);
    const flags = (isDead ? 0 : 1) | (gliding ? 2 : 0) | ((gun + 1) * 8);
    p.push([
      code(pos.x),
      code(pos.y),
      Math.round((((aim + TURN) % TURN) / TURN) * 256) % 256,
      isDead ? 0 : Math.ceil(hpOf(seat, tick)),
      seat % 4,
      flags,
    ]);
    if (isDead || gliding) continue;
    for (let tk = tick - 1; tk <= tick; tk++) {
      const period = 8 + (seat % 5) * 3;
      if ((tk + seat * 5) % period !== 0 || (tk + seat * 11) % 90 >= 40) continue;
      const at = demoPos(seat, tk);
      const a = aimOf(seat, tk);
      const pellets = gun === 2 ? 8 : 1;
      for (let k = 0; k < pellets; k++) {
        const ang = a + (pellets > 1 ? ((k - 3.5) / 3.5) * 0.17 : 0);
        b.push([
          code(at.x + Math.cos(a) * 0.6),
          code(at.y + Math.sin(a) * 0.6),
          Math.round(ang * 1000),
          gun,
          seat,
          tk,
        ]);
      }
    }
  }
  return { p, b, m: [] };
}

const LOOT_PERIOD = 6000;
const LOOT_GONE_MS = 1500;

function lootPresent(i: number, ms: number): boolean {
  const off = i * 417;
  const phase = (((ms - off) % LOOT_PERIOD) + LOOT_PERIOD) % LOOT_PERIOD;
  return ms < off || phase >= LOOT_GONE_MS;
}

function player(seat: number, tick: number): Player {
  const pos = demoPos(seat, tick);
  const gun = gunOf(seat);
  return {
    x: pos.x,
    y: pos.y,
    aim: aimOf(seat, tick),
    hp: hpOf(seat, tick),
    armour: seat % 4,
    guns: [[gun, 12], null],
    slot: 0,
    melee: 5,
    bag: false,
    heals: seat % 3,
    ammo: 30,
    reloadAt: 0,
    healAt: 0,
    nextFire: 0,
    nextMelee: 0,
    dealt: 0,
    kos: 0,
    assists: 0,
    koAt: 0,
    hitBy: [],
    landedAt: 1,
    place: 0,
    alive: !dead(seat, tick),
    gliding: seat === 17 && tick < LAND_TICK,
  };
}

/** Closing lid rectangles, nested, for the test map. */
const LID_RECTS: number[][] = [
  [0, 0, 60, 60],
  [4, 6, 43, 45],
  [10, 12, 36, 37],
  [14, 16, 31, 33],
  [17, 19, 28, 29],
  [22, 23, 23, 24],
  [22.5, 23.5, 22.5, 23.5],
];

export interface DemoFrame {
  frame: RealtimeFrame<State, Snapshot, Event>;
  names: string[];
  ownSeat: number;
}

/**
 * The frame for demo time `t` (ms). Events are those between `prevT` and `t`: pass the previous
 * frame's time (default: one 60 fps frame earlier).
 */
export function buildDemoFrame(t: number, prevT: number = t - 16): DemoFrame {
  const tickF = TICK0 + (t / 1000) * TICK_RATE;
  const latestTick = Math.floor(tickF / 2) * 2;
  const shownF = TICK0 + ((t - 100) / 1000) * TICK_RATE;
  const fromTick = Math.floor(shownF / 2) * 2;
  const toTick = fromTick + 2;
  const mk = (tick: number) => ({
    tick,
    at: t,
    acks: [] as number[],
    snapshot: demoSnapshot(tick),
  });
  const latest = mk(latestTick);
  const from = fromTick === latestTick ? latest : mk(fromTick);
  const to = toTick === latestTick ? latest : mk(toTick);

  const tick = Math.floor(tickF);
  const loot: LootEntry[] = [];
  testMap.lootSpots.forEach((s, i) => {
    if (lootPresent(i, t)) loot.push([i + 1, i % 13, s.x, s.y]);
  });

  const events: { tick: number; event: Event }[] = [];
  testMap.lootSpots.forEach((_, i) => {
    const off = i * 417;
    const cyc = (ms: number) => Math.floor((ms - off) / LOOT_PERIOD);
    if (prevT >= off && cyc(t) !== cyc(prevT)) {
      events.push({ tick, event: { t: "take", id: i + 1, by: (i * 7) % DEMO_SEATS } });
    }
  });
  const tickAt = (ms: number) => TICK0 + (ms / 1000) * TICK_RATE;
  if (tickAt(prevT) < KO_TICK && tickAt(t) >= KO_TICK) {
    events.push({ tick, event: { t: "ko", seat: DEMO_SEATS - 1, place: DEMO_SEATS } });
  }
  if (tickAt(prevT) < LAND_TICK && tickAt(t) >= LAND_TICK) {
    const p = demoPos(17, LAND_TICK);
    events.push({ tick, event: { t: "land", seat: 17, x: p.x, y: p.y } });
  }

  const ids = Array.from({ length: DEMO_SEATS }, (_, i) => `p${i}`);
  const state: State = {
    map: "test",
    ids,
    players: Array.from({ length: DEMO_SEATS }, (_, s) => player(s, tick)),
    loot,
    nextLoot: 100,
    firstDrop: 100,
    bullets: [],
    lid: { n: 0, r: LID_RECTS, k: 1, at: 0 },
    path: [0, 0, 0, 0],
    glideTicks: 0,
    over: false,
  };
  const game: RoundState<State> = {
    f: 1,
    round: 1,
    tick,
    rng: 0,
    seats: ids,
    game: state,
    batch: 0,
    acts: {},
  };
  const me = demoPos(DEMO_OWN_SEAT, tickF);
  const frame: RealtimeFrame<State, Snapshot, Event> = {
    now: t,
    latest,
    shown: { from, to, frac: Math.min(1, Math.max(0, (shownF - fromTick) / 2)) },
    predicted: me,
    events,
    near: [],
    restored: false,
    game,
  };
  return { frame, names: ids.map((_, i) => `Player ${i + 1}`), ownSeat: DEMO_OWN_SEAT };
}

export interface DemoHandle {
  stop(): void;
  /** Frames per second, averaged over the last 30 frames. */
  fps(): number;
}

/**
 * Runs the whole client pipeline (scene builder, animation, renderer, optional minimap) on the demo
 * round with an FPS counter drawn in the corner. Size the canvas with CSS; it fills the element.
 */
export function mountDemo(
  canvas: HTMLCanvasElement,
  options: { minimap?: HTMLCanvasElement } = {},
): DemoHandle {
  let stopped = false;
  let fps = 0;
  let raf = 0;
  let cleanup = () => {};

  void loadSprites(4).then((sprites) => {
    if (stopped) return;
    const renderer = createRenderer(canvas, testMap, sprites);
    const builder = createSceneBuilder();
    const mini = options.minimap ? createMinimap(options.minimap, testMap) : null;
    const ro = new ResizeObserver(() => {
      renderer.resize();
      mini?.resize();
    });
    ro.observe(canvas);
    const ctx = canvas.getContext("2d");
    const start = performance.now();
    let prev = 0;
    const times: number[] = [];
    const work: number[] = [];
    let last = performance.now();

    const loop = () => {
      if (stopped) return;
      const now = performance.now();
      times.push(now - last);
      last = now;
      if (times.length > 30) times.shift();
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      fps = avg > 0 ? 1000 / avg : 0;

      const t = now - start;
      const demo = buildDemoFrame(t, prev);
      prev = t;
      const scene = builder.build(demo.frame, {
        ownSeat: demo.ownSeat,
        viewSeat: demo.ownSeat,
        names: demo.names,
        seeAll: true,
      });
      renderer.draw(scene, t);
      mini?.draw(scene);
      work.push(performance.now() - now);
      if (work.length > 60) work.shift();
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = "700 14px ui-monospace, monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "rgba(28,23,21,0.75)";
        ctx.fillRect(8, 8, 190, 24);
        ctx.fillStyle = "#fffaf0";
        const ms = work.reduce((a, b) => a + b, 0) / Math.max(1, work.length);
        ctx.fillText(
          `${fps.toFixed(0)} fps ${ms.toFixed(1)}ms ${scene.tokens.length}/${DEMO_SEATS}`,
          14,
          13,
        );
        (window as unknown as { __bxDemo?: unknown }).__bxDemo = { fps, ms };
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    cleanup = () => {
      ro.disconnect();
      renderer.destroy();
      mini?.destroy();
    };
  });

  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      cleanup();
    },
    fps: () => fps,
  };
}
