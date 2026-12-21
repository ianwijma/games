/**
 * Lag compensation (S4). Every case runs the rules with a shot timing and compares the outcome with
 * a reference replay written here: it starts the bullet at the reported muzzle and aim at the moment
 * shown, moves it continuously through the target's past path and the walls, and says hit or miss.
 * Tokens are teleported to scripted positions every tick, so the target's path is known exactly.
 */
import type { ShotTiming } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { game } from "./game";
import { testMap } from "./rules/map";
import { type Controls, NEUTRAL_CONTROLS } from "./rules/types";
import { GUNS, RULES } from "./rules/weapons";
import { segmentWallHit } from "./rules/world";
import { createRig, zeroSpreadRandom } from "./testing";

interface P {
  x: number;
  y: number;
}
/** A token's position at the end of a tick; fractional ticks interpolate. */
type Path = (t: number) => P;

const at =
  (f: (t: number) => P): Path =>
  (t) => {
    const lo = Math.floor(t);
    const a = f(lo);
    const b = f(lo + 1);
    const k = t - lo;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };
const still = (x: number, y: number): Path => at(() => ({ x, y }));
const line = (x: number, y: number, vx: number, vy: number): Path =>
  at((t) => ({ x: x + vx * t, y: y + vy * t }));
/** `a` up to and including tick `k`, `b` after. */
const jump = (a: P, b: P, k: number): Path => at((t) => (t <= k ? a : b));

describe("eligibility at the rewound time", () => {
  it("a swing judged before the target landed does not hit it; one judged after does", () => {
    const hitFor = (shown: number) => {
      const r = createRig(2);
      const [a, b] = [r.state.players[0], r.state.players[1]] as [
        (typeof r.state.players)[number],
        (typeof r.state.players)[number],
      ];
      r.state.glideTicks = 1_000_000;
      b.gliding = true;
      r.run(3);
      b.gliding = false; // landed after tick 3
      r.place(0, 30, 50, 0);
      r.place(1, 31, 50);
      r.run(3);
      r.place(0, 30, 50, 0);
      r.place(1, 31, 50);
      a.nextMelee = 0;
      const ids = r.state.ids;
      const t = timing({ x: 30, y: 50, aim: 0 }, shown, shown, 0);
      game.action(
        r.state,
        r.scratch,
        ids[0] as string,
        { type: "melee" },
        {
          tick: r.tick,
          random: zeroSpreadRandom,
          seats: ids,
          emit: () => {},
          owner: null,
          keep: () => {},
          timing: t,
        },
      );
      return b.hp < 100;
    };
    expect(hitFor(2)).toBe(false); // shown while the target still glided
    expect(hitFor(5)).toBe(true);
  });
});

function timing(m: { x: number; y: number; aim: number }, from: number, to: number, frac: number) {
  return { ...m, from, to, frac } satisfies ShotTiming;
}

// -- the reference replay ------------------------------------------------------------------------

/** Hit or miss, by walking the bullet's line in small steps through the target's past path. */
function replay(o: {
  muzzle: { x: number; y: number; aim: number };
  gun: number;
  now: number;
  from: number;
  to: number;
  frac: number;
  target: Path;
}): boolean {
  const spec = GUNS[o.gun] as (typeof GUNS)[number];
  const tau = Math.min(o.now, Math.max(o.now - 15, o.from + o.frac * (o.to - o.from)));
  for (let d = 0; d <= RULES.muzzle + spec.range; d += 0.005) {
    const age = Math.max(0, ((d - RULES.muzzle) * 30) / spec.speed);
    const bx = o.muzzle.x + Math.cos(o.muzzle.aim) * d;
    const by = o.muzzle.y + Math.sin(o.muzzle.aim) * d;
    if (testMap.walls.some((w) => bx >= w.x && bx <= w.x + w.w && by >= w.y && by <= w.y + w.h)) {
      return false;
    }
    const q = o.target(tau + age);
    if (Math.hypot(bx - q.x, by - q.y) <= RULES.tokenRadius) return true;
  }
  return false;
}

/** The aim that meets the target moving along `path`, as seen at `tau`. */
function lead(from: P, tau: number, path: Path, gun: number): number {
  const speed = (GUNS[gun] as (typeof GUNS)[number]).speed;
  let age = 0;
  for (let i = 0; i < 40; i++) {
    const q = path(tau + age);
    age = ((Math.hypot(q.x - from.x, q.y - from.y) - RULES.muzzle) * 30) / speed;
  }
  const q = path(tau + age);
  return Math.atan2(q.y - from.y, q.x - from.x);
}

// -- the rig -------------------------------------------------------------------------------------

interface Scene {
  shooter?: Path;
  target: Path;
  /** The tick of the shot or swing. */
  now: number;
  gun?: number;
  /** A new host takes over after this tick: its history holds the positions of that tick. */
  restoreAt?: number;
  melee?: boolean;
}

function play(s: Scene, t: ShotTiming) {
  const shooter = s.shooter ?? still(20, 50);
  const r = createRig(2, { zeroSpread: true });
  const ids = r.state.ids;
  const put = (tick: number) => {
    r.place(0, shooter(tick).x, shooter(tick).y);
    r.place(1, s.target(tick).x, s.target(tick).y);
  };
  const fresh = () => game.createScratch(r.state, { tick: r.tick, seats: ids });
  put(0);
  r.scratch = fresh();
  const me = r.state.players[0];
  if (!me) throw new Error("no seat");
  me.guns[0] = [s.gun ?? 0, 30];
  me.melee = 5;
  const ctx = () => ({
    tick: r.tick,
    random: zeroSpreadRandom,
    seats: ids,
    emit: r.events.push.bind(r.events),
    owner: null,
    keep: () => {},
  });
  const last = s.melee ? s.now : s.now + 25;
  for (let tick = 1; tick <= last; tick++) {
    if (tick - 1 === s.restoreAt) r.scratch = fresh();
    put(tick);
    r.tick = tick;
    const shots = !s.melee && tick === s.now ? [t] : [];
    const inputs = ids.map((player, seat) => ({
      player,
      seat,
      controls: NEUTRAL_CONTROLS as Controls,
      shots: seat === 0 ? shots : [],
      connected: true,
    }));
    game.tick(r.state, r.scratch, inputs, ctx());
  }
  if (s.melee)
    game.action(r.state, r.scratch, ids[0] as string, { type: "melee" }, { ...ctx(), timing: t });
  return {
    hit: (r.state.players[1]?.hp ?? 100) < 100,
    origin: r.scratch.shots[0]?.slice(0, 2).map((v) => (v as number) / 32),
  };
}

/** Rules and reference agree; returns the answer. */
function check(s: Scene, t: ShotTiming, target: Path = s.target): boolean {
  const got = play(s, t).hit;
  const want = replay({ muzzle: t, gun: s.gun ?? 0, now: s.now, ...t, target });
  expect(got).toBe(want);
  return got;
}

// -- the cases -----------------------------------------------------------------------------------

describe("lag compensation (S4)", () => {
  it("hits and misses a moving target as the shooter saw it 10 ticks ago", () => {
    const target = line(30, 42, 0, 0.4); // fast, so that the shown moment matters a lot
    const s: Scene = { target, now: 21 };
    const tau = 11;
    const o = { x: 20, y: 50 };
    const aim = lead(o, tau, target, 0);
    expect(check(s, timing({ ...o, aim }, 10, 12, 0.5))).toBe(true);
    expect(check(s, timing({ ...o, aim: aim + 0.15 }, 10, 12, 0.5))).toBe(false);
    // Aiming at where the target is NOW (not as shown) misses: the bullet meets it as shown.
    const cur = target(21);
    const naive = Math.atan2(cur.y - o.y, cur.x - o.x);
    expect(check(s, timing({ ...o, aim: naive }, 10, 12, 0.5))).toBe(false);
  });

  it("flies through past positions and walls: behind cover now still hits, cover as shown blocks", () => {
    // Wall x 40..42, y 10..30. The shooter looks along y = 40; the target stands in the open at
    // (44, 40) until tick 19, then steps behind the wall at (44, 20), or the other way round.
    const open = { x: 44, y: 40 };
    const cover = { x: 44, y: 20 };
    const o = { x: 30, y: 40 };
    expect(segmentWallHit(testMap, o.x, o.y, cover.x, cover.y)).not.toBeNull();
    const t = timing({ ...o, aim: 0 }, 10, 10, 0);
    const base = { shooter: still(o.x, o.y), now: 21, gun: 3 };
    expect(check({ ...base, target: jump(open, cover, 19) }, t)).toBe(true);
    expect(check({ ...base, target: jump(cover, open, 19) }, t)).toBe(false);
    // And a wall in the way blocks a shot at a target that stood still behind it.
    const blocked = { ...base, target: still(46, 22) };
    const aim = Math.atan2(22 - 40, 46 - 30);
    expect(check(blocked, timing({ ...o, aim }, 18, 20, 0.5))).toBe(false);
  });

  it("starts the bullet at the reported muzzle of a moving shooter, and distrusts a far one", () => {
    const shooter = line(20, 50, 0.2, 0); // 6 units a second
    const target = still(35, 47);
    const s: Scene = { shooter, target, now: 21 };
    const muzzle = shooter(16); // the shooter's screen was 5 ticks behind the host
    const aim = Math.atan2(47 - muzzle.y, 35 - muzzle.x);
    expect(check(s, timing({ ...muzzle, aim }, 12, 14, 0.5))).toBe(true);
    expect(play(s, timing({ ...muzzle, aim }, 12, 14, 0.5)).origin).toEqual([
      Math.round(muzzle.x * 32) / 32,
      muzzle.y,
    ]);
    // 3 units off the track the host saw: the host's own current position is used instead.
    const far = { x: shooter(21).x, y: 53 };
    const used = play(s, timing({ ...far, aim: 0 }, 12, 14, 0.5)).origin;
    expect(used).toEqual([Math.round(shooter(21).x * 32) / 32, 50]);
  });

  it("uses the fraction between the two shown ticks", () => {
    // Point blank: the target stands next to the muzzle at tick 10 and 1.5 units to the side at
    // tick 11. A shot at +x meets it a fifth of the way across, not four fifths.
    const s: Scene = {
      shooter: still(30, 50),
      target: jump({ x: 30.9, y: 50 }, { x: 30.9, y: 51.5 }, 10),
      now: 21,
    };
    const o = { x: 30, y: 50, aim: 0 };
    expect(check(s, timing(o, 10, 11, 0.2))).toBe(true);
    expect(check(s, timing(o, 10, 11, 0.8))).toBe(false);
    expect(check(s, timing(o, 11, 10, 0.8))).toBe(true); // the two ticks given the other way round
  });

  it("judges an input older than the window at the oldest kept position", () => {
    const target = line(30, 40, 0, 1);
    const s: Scene = { target, now: 21 };
    const o = { x: 20, y: 50 };
    // Shown tick 2 is 19 ticks old; the oldest kept tick is 6.
    const atOldest = lead(o, 6, target, 0);
    expect(check(s, timing({ ...o, aim: atOldest }, 2, 2, 0))).toBe(true);
    const atTwo = lead(o, 2, target, 0);
    expect(check(s, timing({ ...o, aim: atTwo }, 2, 2, 0))).toBe(false);
  });

  it("right after createScratch the history holds the restored positions", () => {
    // The target walks on; a new host takes over after tick 15 and knows only where it stood then.
    const target = line(30, 40, 0, 0.5);
    const s: Scene = { target, now: 18, restoreAt: 15 };
    const o = { x: 20, y: 50 };
    const seen: Path = (t) => target(Math.max(t, 15));
    const aim = lead(o, 7, seen, 0);
    expect(check(s, timing({ ...o, aim }, 6, 8, 0.5), seen)).toBe(true);
    // Aimed straight at where it really was at tick 7, which only the old host knew: a miss.
    const was = target(7);
    const old = Math.atan2(was.y - o.y, was.x - o.x);
    expect(check(s, timing({ ...o, aim: old }, 6, 8, 0.5), seen)).toBe(false);
  });

  it("judges a swing at the moment the swinger was shown", () => {
    // Flick: reach 1.2 + 0.5, arc 1.75. The target stands in front until tick 14, then steps away.
    const front = { x: 31.2, y: 50 };
    const away = { x: 31.2, y: 55 };
    const o = { x: 30, y: 50, aim: 0 };
    const t = timing(o, 10, 12, 0.5);
    const hit = play(
      { target: jump(front, away, 14), now: 21, shooter: still(30, 50), melee: true },
      t,
    );
    expect(hit.hit).toBe(true); // in reach as shown, gone now
    const miss = play(
      { target: jump(away, front, 14), now: 21, shooter: still(30, 50), melee: true },
      t,
    );
    expect(miss.hit).toBe(false); // in reach now, away as shown
    // Reference: distance and angle of the shown position.
    const inArc = (p: P) =>
      Math.hypot(p.x - o.x, p.y - o.y) <= 1.7 &&
      Math.abs(Math.atan2(p.y - o.y, p.x - o.x)) <= 0.875;
    expect([inArc(front), inArc(away)]).toEqual([true, false]);
  });

  it("without any timing a held trigger fires from current positions", () => {
    const r = createRig(2, { zeroSpread: true });
    r.place(0, 30, 50, 0);
    r.place(1, 35, 50);
    const me = r.state.players[0];
    if (me) me.guns[0] = [0, 30];
    r.step([{ x: 0, y: 0, aim: 0, fire: true }]);
    r.run(5);
    expect(r.state.players[1]?.hp).toBe(82);
  });
});
