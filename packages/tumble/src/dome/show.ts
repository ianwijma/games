/**
 * A dome with dice as you see it on one page: somebody shakes it, it comes down, and it goes up again die by die. It says
 * where everything is in every picture, and what there is to hear. It draws nothing, makes no sound, and knows no rules.
 *
 * A die has no eyes until it gets them (`light`). So a page does not need to know a number before it may be seen, and
 * nothing that it draws or plays can give one away.
 */
import { DIE, numbered } from "../dice/die";
import type { Engine } from "../engine";
import { about, type Quat, type Three, times } from "../turn";
import { OPEN, type Plan, planOf, RIM, turnedAt } from "./reveal";
import { type Body, createShaker, type Rattle } from "./shaker";

/** The table is so far below the floor of the dish. */
export const TABLE_TOP = -1.2;
/** Where a die lies that was taken out from under the dome. */
export const OUTSIDE: Three = [0, TABLE_TOP + DIE.size / 2, 8.6];
/** So many seconds a shake takes that nobody does by hand: three strokes, as in a casino. */
const STROKES = 0.85;
/** So many times a die that leans gets another tap. */
const TAPS = 9;

export interface DomeDie {
  at: Three;
  turn: Quat;
  /** 1: it has eyes. 0: only a dark shape. */
  known: number;
  /** How much mist is before it, from 0 to 1. */
  mist: number;
}
/** Something to hear besides the dice: the dish on the table, the dome on the dish, a die that slides, a stop. */
export type Bump = { what: "down" | "shut" | "slide" | "stop"; loud: number };
export interface DomeHeard {
  rattles: readonly Rattle[];
  bumps: readonly Bump[];
}
export interface DomeOptions {
  dice?: number;
  /** So many times slower than real. */
  pace?: number;
  /** Where the camera is that looks at the closed dome: it decides which die is seen first. */
  eye(): Three;
  random?(): number;
}
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const mixed = (a: Three, b: Three, part: number): Three => [
  mix(a[0], b[0], part),
  mix(a[1], b[1], part),
  mix(a[2], b[2], part),
];
const clamp = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));
const smooth = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
const SAME: Quat = [0, 0, 0, 1];

export type DomeShow = ReturnType<typeof createDomeShow>;
export function createDomeShow(engine: Engine, options: DomeOptions) {
  const { dice = 3, pace = 1.35, eye, random = Math.random } = options;
  const every = Array.from({ length: dice }, (_, k) => k);
  const shaker = createShaker(engine, random);

  let bodies: Body[] = every.map((k) => ({
    at: turnedAt([2.1, DIE.size / 2, 0], (k * Math.PI * 2) / dice + 0.3),
    turn: about([0, 1, 0], k * 0.8),
  }));
  const sits: Quat[] = every.map(() => SAME);
  let known = every.map(() => 0);
  /** Those that come to light now: they get their eyes as the dome goes up, and not before. */
  let coming: number[] = [];
  let outside: { die: number; from: Three; t: number } | null = null;
  /** Which dice are in the shaker, in its order. */
  let inside = [...every];

  let at: Three = [0, 0, 0];
  let goal: Three = [0, 0, 0];
  let spin = 0;
  let phase: "lies" | "held" | "strokes" | "lands" | "calms" | "turns" = "lies";
  let since = 0;
  let taps = 0;
  let turning = { to: 0, t: 1 };
  const lid = { angle: 0, goal: 0, fast: 16, back: 0, backGoal: 0, hop: 0, hopGoal: 0 };
  let plan: Plan = { turn: 0, order: [...every], stops: every.map(() => OPEN) };
  let opened = 0;
  /** `auto`: null while a thumb does it. */
  let lifting: { from: number; stop: number; many: number; auto: number | null } | null = null;
  let closing = false;
  let bumps: Bump[] = [];
  const bump = (what: Bump["what"], loud: number) => bumps.push({ what, loud });

  const placeOf = (k: number): { at: Three; turn: Quat } => {
    const { at: own, turn } = bodies[k] as Body;
    const [x, y, z] = turnedAt(own, spin);
    const place = {
      at: [x + at[0], y + at[1], z + at[2]] as Three,
      turn: times(times(about([0, 1, 0], spin), turn), sits[k] as Quat),
    };
    if (outside?.die !== k) return place;
    return { ...place, at: mixed(outside.from, OUTSIDE, smooth(outside.t)) };
  };

  function begin(how: "held" | "strokes") {
    shaker.open(inside.map((k) => bodies[k] as Body));
    phase = how;
    since = taps = 0;
  }
  /** Moves the dish, and gives how fast it goes for the dice. */
  function moves(dt: number): Three {
    const was = at;
    since += dt;
    if (phase === "strokes") {
      const soft = smooth(since / 0.1) * smooth((STROKES - since) / 0.12);
      goal = [
        Math.sin(since * 21) * 2.1 * soft,
        (2.6 + Math.sin(since * 26) * 2.3) * soft,
        Math.cos(since * 17) * 0.9 * soft,
      ];
      if (since > STROKES) phase = "lands";
    }
    if (phase === "lands") goal = [0, 0, 0];
    at = mixed(was, goal, 1 - Math.exp(-dt * (phase === "lands" ? 17 : 30)));
    if (at[1] < 0) at = [at[0], 0, at[2]];
    if (phase === "lands" && Math.hypot(...at) < 0.06) {
      at = [0, 0, 0];
      phase = "calms";
      bump("down", taps > 0 ? 0.45 : 1);
    }
    // The dice live in slower time, so for them the dome goes faster.
    const k = pace / Math.max(dt, 0.001);
    return [(at[0] - was[0]) * k, (at[1] - was[1]) * k, (at[2] - was[2]) * k];
  }
  function shakes(dt: number): Rattle[] {
    const v = moves(dt);
    const heard = shaker.step(dt / pace, v);
    for (const [n, b] of shaker.read().entries()) bodies[inside[n] as number] = b;
    if (phase !== "calms" || !shaker.still) return heard;
    if (!shaker.counts && taps < TAPS) {
      taps++;
      shaker.nudge();
      at = [0, 0.18, 0];
      phase = "lands";
      return heard;
    }
    const own = planOf(
      inside.map((n) => (bodies[n] as Body).at),
      eye(),
    );
    plan = { ...own, order: own.order.map((n) => inside[n] as number) };
    turning = { to: plan.turn, t: 0 };
    phase = "turns";
    bump("slide", 0.4);
    return heard;
  }
  function turns(dt: number) {
    turning.t += dt / (0.22 + Math.abs(turning.to) * 0.14);
    spin = turning.to * smooth(turning.t);
    if (turning.t < 1) return;
    // From now on this is how they lie.
    const turn = about([0, 1, 0], turning.to);
    for (const k of inside) {
      const b = bodies[k] as Body;
      bodies[k] = { at: turnedAt(b.at, turning.to), turn: times(turn, b.turn) };
    }
    spin = 0;
    phase = "lies";
    opened = 0;
  }
  function moveLid(dt: number) {
    const to = (is: number, want: number, fast: number) => mix(is, want, 1 - Math.exp(-dt * fast));
    if (lifting && lifting.auto !== null && coming.length > 0) {
      // For the last one it takes its time. It is always the same time, so it says nothing.
      lifting.auto += dt / (lifting.stop >= OPEN ? 0.95 : 0.62);
      lid.angle = lid.goal = mix(lifting.from, lifting.stop, smooth(lifting.auto));
    } else lid.angle = to(lid.angle, lid.goal, lid.fast);
    lid.back = to(lid.back, lid.backGoal, 12);
    lid.hop = to(lid.hop, lid.hopGoal, 17);
    if (lifting && coming.length > 0) {
      const part = (lid.angle - lifting.from) / (lifting.stop - lifting.from || 1);
      for (const k of coming) known[k] = Math.max(known[k] as number, smooth(part / 0.55));
      if (lid.angle >= lifting.stop - 0.012) {
        for (const k of coming) known[k] = 1;
        opened += lifting.many;
        coming = [];
        lid.goal = lid.angle;
        lifting = null;
        bump("stop", 0.3);
      }
    }
    if (closing && lid.angle < 0.02 && lid.back < 0.02 && lid.hop < 0.05) {
      closing = false;
      Object.assign(lid, { angle: 0, back: 0, hop: 0 });
      opened = 0;
      known = known.map((x, k) => (outside?.die === k ? x : 0));
      bump("shut", 0.6);
    }
  }
  /** Which dice come to light with the next `many`. */
  const next = (many: number) => plan.order.slice(opened, opened + many);

  const show = {
    get dice(): DomeDie[] {
      // Mist is what lies between you and the dice. It goes away as the dome opens.
      const mist = 0.42 * (1 - smooth(Math.max(lid.angle, lid.hop / 3) / 0.3));
      return every.map((k) => ({
        ...placeOf(k),
        known: known[k] as number,
        mist: outside?.die === k ? 0 : mist,
      }));
    },
    /** Where the dish is, and how far it is turned. */
    get dish() {
      return { at, turn: spin };
    },
    /** Where the dome is, how far it leans, and to which side: 1 is open at the front, -1 at the back. */
    get dome(): { at: Three; lean: number; side: 1 | -1 } {
      const side = lid.back > lid.angle ? -1 : 1;
      const lean = Math.max(lid.angle, lid.back);
      const [s, c] = [Math.sin(lean), Math.cos(lean)];
      // Around its edge: that point stays where it is.
      const own: Three = [at[0], at[1] + lid.hop + RIM * s, at[2] - side * RIM * (1 - c)];
      return { at: own, lean, side };
    },
    /** It moves, or something in it does: nothing new can begin. */
    get busy() {
      return phase !== "lies" || closing || lifting?.auto != null || (outside?.t ?? 1) < 1;
    },
    get held() {
      return phase === "held";
    },
    /** A thumb can open it further now. */
    get lifts() {
      return lifting !== null && lifting.auto === null;
    },
    /** So many are open under the dome, and whether all are. */
    get opened() {
      return opened;
    },
    get allOpen() {
      return opened > 0 && opened === plan.order.length;
    },
    get outside() {
      return outside !== null;
    },
    /** How far it is open, from 0 to 1. */
    get openness() {
      return lid.angle / OPEN;
    },
    /** How far it is with what comes to light now, from 0 to 1. */
    get reached() {
      if (!lifting) return 0;
      return (lid.angle - lifting.from) / (lifting.stop - lifting.from || 1);
    },

    /** Somebody shakes. `hand`: with a thumb, then `move` and `letGo` follow. `leave`: what lies outside stays there. */
    shake(hand: boolean, leave = false) {
      if (phase !== "lies" || closing) return;
      lifting = null;
      if (outside && !leave) {
        // It goes back in: on top of the others, so they never begin in each other.
        const { turn } = bodies[outside.die] as Body;
        bodies[outside.die] = { at: [0, 4.6, 0], turn };
        known[outside.die] = 0;
        outside = null;
      }
      inside = every.filter((k) => k !== outside?.die);
      begin(hand ? "held" : "strokes");
      if (hand) goal = [0, 1.6, 0];
    },
    /** Where a thumb wants the dish, in centimetres from where it stood: to the right, and up. */
    move(right: number, up: number) {
      if (phase !== "held") return;
      goal = [clamp(right, -6.5, 6.5), clamp(1.6 + up, 0.15, 9), clamp(-up * 0.35, -3, 3)];
    },
    /** `strokes`: it was only a tap, so it shakes by itself now. */
    letGo(strokes = false) {
      if (phase !== "held") return;
      if (strokes) begin("strokes");
      else phase = "lands";
    },

    /** The next `many` can come to light. A thumb does it (`lift`), or it goes by itself. It waits until they have eyes. */
    opens(many: number, hand: boolean) {
      const from = lid.angle;
      const stop = plan.stops[opened + many - 1] ?? OPEN;
      closing = false;
      lifting = { from, stop, many, auto: hand ? null : 0 };
    },
    /** These are the eyes of the next ones. Only from now on this page knows them. */
    light(eyes: readonly number[]) {
      if (!lifting || coming.length > 0) return;
      coming = next(lifting.many);
      for (const [n, k] of coming.entries()) {
        const { turn } = bodies[k] as Body;
        // A cube is the same on all sides, so nothing moves.
        sits[k] = numbered(turn, turn, eyes[n] ?? 1, turn);
      }
    },
    /** How far a thumb has it open, from where this began (0) to where it stops (1). Without eyes it only gives a bit. */
    lift(part: number) {
      if (!lifting || lifting.auto !== null) return;
      lid.fast = 26;
      const most = coming.length > 0 ? 1 : 0.12;
      lid.goal = mix(lifting.from, lifting.stop, clamp(part, 0, most));
    },
    /** The thumb is gone: it falls back, or goes on by itself. */
    drop(goesOn: boolean) {
      if (!lifting || lifting.auto !== null) return;
      lid.fast = 16;
      if (goesOn) Object.assign(lifting, { from: lid.angle, auto: 0 });
      else lid.goal = lifting.from;
    },
    close() {
      lifting = null;
      coming = [];
      lid.fast = 15;
      lid.goal = lid.backGoal = lid.hopGoal = 0;
      closing = true;
    },
    /** Somebody on the other side looks under it. */
    peeks(on: boolean) {
      lid.backGoal = on ? 0.5 : 0;
    },
    /** The dome hops up, and a die slides out to where everybody sees it. `nth`: of those that were opened, or any. */
    slidesOut(nth: number, eyes: number) {
      const k = plan.order[nth];
      if (k === undefined || outside) return;
      const { at: from } = placeOf(k);
      const { turn } = bodies[k] as Body;
      sits[k] = numbered(turn, turn, eyes, turn);
      known[k] = 1;
      outside = { die: k, from, t: 0 };
      if (lid.angle < 0.1) lid.hopGoal = 2.4;
      bump("slide", 0.6);
    },
    /** At once: a page that comes in later. `eyes`: what is open under the dome. `out`: the die outside. */
    lay(eyes: readonly number[], out: number | null) {
      phase = "lies";
      lifting = null;
      closing = false;
      coming = [];
      at = goal = [0, 0, 0];
      spin = 0;
      Object.assign(lid, { angle: 0, goal: 0, back: 0, backGoal: 0, hop: 0, hopGoal: 0 });
      bodies = every.map((k) => ({
        at: turnedAt([2.3, DIE.size / 2, 0], (k * Math.PI * 2) / dice + 0.9),
        turn: about([0, 1, 0], k * 0.8),
      }));
      known = every.map(() => 0);
      outside = null;
      inside = [...every];
      if (out !== null) {
        const k = dice - 1;
        const { turn } = bodies[k] as Body;
        sits[k] = numbered(turn, turn, out, turn);
        known[k] = 1;
        outside = { die: k, from: OUTSIDE, t: 1 };
        inside = every.filter((one) => one !== k);
      }
      replan();
      for (const [n, k] of plan.order.slice(0, eyes.length).entries()) {
        const { turn } = bodies[k] as Body;
        sits[k] = numbered(turn, turn, eyes[n] ?? 1, turn);
        known[k] = 1;
      }
      opened = eyes.length;
      if (opened > 0) lid.angle = lid.goal = plan.stops[opened - 1] ?? OPEN;
    },
    /** On to the next picture, `dt` seconds later. */
    step(dt: number): DomeHeard {
      bumps = [];
      let rattles: Rattle[] = [];
      if (phase === "turns") turns(dt);
      else if (phase !== "lies") rattles = shakes(dt);
      moveLid(dt);
      if (outside && outside.t < 1) {
        outside.t = Math.min(1, outside.t + dt / 0.36);
        if (outside.t === 1) {
          bodies[outside.die] = { ...(bodies[outside.die] as Body), at: OUTSIDE };
          outside.from = OUTSIDE;
          inside = every.filter((k) => k !== outside?.die);
          replan();
          show.close();
        }
      }
      return { rattles, bumps };
    },
  };
  /** The order of those that are left under the dome, as they lie there. */
  function replan() {
    const own = planOf(
      inside.map((k) => (bodies[k] as Body).at),
      eye(),
      true,
    );
    plan = { ...own, order: own.order.map((n) => inside[n] as number) };
  }
  return show;
}
