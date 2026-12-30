/**
 * Dice as you see them on one page: they lie there, somebody shakes them in a hand, or they fly. It says where they
 * are in every picture, and what there is to hear. It draws nothing and makes no sound.
 *
 * The numbers may come later than the throw: with friends they are drawn on the device of the host. So the dice go
 * at once, and get their numbers while they tumble.
 */
import type { Engine } from "../engine";
import { about, back, mixed, type Quat, type Three, times, unit } from "../turn";
import { DIE, lying, numbered } from "./die";
import {
  type DiceTable,
  type Flight,
  fly,
  type Hit,
  inHand,
  reach,
  swing,
  TABLE,
  type Thrown,
} from "./throw";

export interface Lies {
  at: Three;
  turn: Quat;
}
/** What a thumb gives. The rest of a throw is up to the show. */
export type Swipe = Pick<Thrown, "aside" | "speed">;

export interface ShowOptions {
  dice?: number;
  table?: DiceTable;
  /** So many times slower than real: 1.5 looks like dice that are twice as big. */
  pace?: number;
  /** Slower while the last die is on its edge: does it go over or not? Default true. */
  slow?: boolean;
  /** Only for the shaking in a hand, which is another one on every page. */
  random?(): number;
}
export interface DiceShow {
  readonly dice: readonly Lies[];
  readonly state: "lies" | "hand" | "flies";
  /** Of the throw that flies, or that lies there now. */
  readonly flight: Flight | null;
  /** Seconds of `flight`, as the dice see it. */
  readonly time: number;
  /** They lie there with these eyes, at once: for who comes in later. */
  lay(eyes: readonly number[]): void;
  /** Somebody pushes them back to the front. */
  fetch(): void;
  /** Somebody has them in a hand. `at` null: a hand at the front that shakes by itself. */
  take(at: Three | null): void;
  /** What this hand would throw now. Among some that are as good, it is the one in which the dice lie as they do now. */
  offer(swipe: Swipe): Thrown;
  /** Lets go. `eyes` null: they are not drawn yet, then `tell` has to follow. Until then the dice never come to rest. */
  go(thrown: Thrown, eyes: readonly number[] | null): void;
  tell(eyes: readonly number[]): void;
  /** This throw does not count: the dice go back to the front, and no number was ever seen. */
  stop(): void;
  /** On to the next picture, `dt` seconds later. Gives what is hit in it. */
  step(dt: number): readonly Hit[];
  /** How long it takes on the screen, in seconds, from letting go until all lie still. */
  lasts(thrown: Thrown): number;
}

/** A hand is so high above the cloth. */
export const HAND = 6;
/** Seconds in which a die turns a bit more or less than it really does, so that its numbers get where they belong. */
const TURNS = 0.1;
/** As many throws are looked at before one goes. */
const TRIES = 6;
/** Without numbers the dice go slower from this part of their way on, and never further than the second one. */
const [WAITS, STOPS] = [0.3, 0.6];

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const mixAt = (a: Three, b: Three, part: number): Three => [
  mix(a[0], b[0], part),
  mix(a[1], b[1], part),
  mix(a[2], b[2], part),
];

export function createDiceShow(engine: Engine, options: ShowOptions = {}): DiceShow {
  const { dice = 2, table = TABLE, pace = 1.5, slow = true, random = Math.random } = options;
  const every = Array.from({ length: dice }, (_, k) => k);
  const FRONT: Three = [0, HAND, table.deep - 5];
  /** Where they wait for who throws next. */
  const waits = every.map((k): Three => {
    const off = (k - (dice - 1) / 2) * DIE.size * 1.7;
    return [off, DIE.size / 2, table.deep - 4.4 + (k % 2) * 0.4];
  });
  let now: Lies[] = every.map((k) => lying(k + 1, waits[k] as Three, 0.4 - k));
  let slide: { from: Lies[]; t: number } | null = null;
  let hand: {
    at: Three;
    goal: Three | null;
    /** How each die turns in there, how wild it is, when they click again, and seconds since it began. */
    spins: Three[];
    wild: number;
    next: number;
    t: number;
  } | null = null;
  let flight: Flight | null = null;
  let flies: {
    flight: Flight;
    /** Which way the numbers sit on every die, and what is left of how it lay before that. */
    sits: Quat[];
    off: Lies[];
    since: number;
    lasts: number;
    told: boolean;
    t: number;
  } | null = null;

  /** Time goes slower while the last one is on its edge. */
  const paceAt = ({ settles }: Flight, t: number): number => {
    const [first, last] = [Math.min(...settles), Math.max(...settles)];
    if (!slow || last - first < 0.05) return pace;
    const on = smooth((t - last + 0.09) / 0.05) * (1 - smooth((t - last - 0.04) / 0.08));
    return pace * mix(1, 2.6, on);
  };

  /** Numbers the dice so that they fit how they look now, and end with these eyes. */
  function number(it: NonNullable<typeof flies>, eyes: readonly number[] | null): void {
    const { flight, t } = it;
    it.sits = every.map((k) =>
      numbered(
        flight.at(k, t).turn,
        flight.at(k, Infinity).turn,
        eyes?.[k] ?? null,
        (now[k] as Lies).turn,
      ),
    );
    it.off = every.map((k) => {
      const [is, was] = [flight.at(k, t), now[k] as Lies];
      return {
        at: [was.at[0] - is.at[0], was.at[1] - is.at[1], was.at[2] - is.at[2]],
        turn: times(was.turn, back(times(is.turn, it.sits[k] as Quat))),
      };
    });
    it.since = t;
    // In the air when there is time for that: before anything is touched.
    const touch = flight.hits.find((h) => h.at > t)?.at ?? flight.seconds;
    it.lasts = Math.max(0.05, Math.min(TURNS, touch - t - 0.01));
  }

  function slides(dt: number) {
    if (!slide) return;
    slide.t += dt / 0.32;
    const part = smooth(slide.t);
    const { from } = slide;
    now = now.map((die, k) => ({
      at: mixAt((from[k] as Lies).at, waits[k] as Three, part),
      turn: die.turn,
    }));
    if (slide.t >= 1) slide = null;
  }
  function shakes(dt: number): Hit[] {
    if (!hand) return [];
    hand.t += dt;
    const { t, at: was } = hand;
    const goal =
      hand.goal ??
      ([Math.sin(t * 17) * 2.2, HAND, FRONT[2] + Math.cos(t * 13) * 1.4] satisfies Three);
    hand.at = mixAt(was, goal, 1 - Math.exp(-dt * 26));
    const { at } = hand;
    const speed = Math.hypot(at[0] - was[0], at[2] - was[2]) / Math.max(dt, 0.001);
    const wild = Math.min(1, Math.max(0.25, 0.25 + speed / 60));
    hand.wild = mix(hand.wild, wild, 1 - Math.exp(-dt * 9));
    const w = hand.wild;
    const places = inHand(at, dice, 0);
    now = now.map((die, k) => {
      const a = t * (15 + w * 14) + k * 2.4;
      const [x, y, z] = places[k] as Three;
      const to: Three = [
        // Closer together than when they leave: they click against each other.
        mix(at[0], x, 0.74) + Math.sin(a) * 0.42 * w,
        y + Math.cos(a * 1.13 + k) * 0.55 * w + (k % 2) * 0.4,
        z + Math.cos(a * 0.91) * 0.5 * w,
      ];
      const spin = hand?.spins[k] as Three;
      return {
        at: mixAt(die.at, to, 1 - Math.exp(-dt * 30)),
        turn: unit(times(about(spin, dt * (3 + w * 19)), die.turn)),
      };
    });
    hand.next -= dt * (0.4 + w * 1.6);
    if (hand.next > 0 || dice < 2) return [];
    hand.next = 0.035 + random() * 0.1;
    hand.spins = hand.spins.map(
      (s): Three => [s[0] + random() - 0.5, s[1] + random() - 0.5, s[2] + random() - 0.5],
    );
    return [{ at: 0, hard: 14 + w * w * (50 + random() * 70), x: at[0], against: "die" }];
  }
  function flying(dt: number): Hit[] {
    if (!flies) return [];
    const { flight, told } = flies;
    const was = flies.t;
    let step = dt / paceAt(flight, was);
    if (!told) {
      const [from, to] = [flight.seconds * WAITS, flight.seconds * STOPS];
      step *= Math.min(1, Math.max(0, (to - was) / (to - from)));
    }
    flies.t += step;
    const { t, sits, off, since, lasts } = flies;
    const left = 1 - smooth((t - since) / lasts);
    now = every.map((k) => {
      const is = flight.at(k, t);
      const own = times(is.turn, sits[k] as Quat);
      if (left <= 0) return { at: is.at, turn: own };
      const o = off[k] as Lies;
      return {
        at: [is.at[0] + o.at[0] * left, is.at[1] + o.at[1] * left, is.at[2] + o.at[2] * left],
        turn: times(mixed([0, 0, 0, 1], o.turn, left), own),
      };
    });
    if (told && t >= flight.seconds) flies = null;
    return flight.hits.filter((h) => h.at > was && h.at <= t);
  }

  const show: DiceShow = {
    get dice() {
      return now;
    },
    get state() {
      return flies ? "flies" : hand ? "hand" : "lies";
    },
    get flight() {
      return flight;
    },
    get time() {
      return flies?.t ?? flight?.seconds ?? 0;
    },
    lay(eyes) {
      slide = hand = flies = flight = null;
      now = every.map((k) => {
        const [x, y] = waits[k] as Three;
        return lying(eyes[k] ?? 1, [x * 1.3, y, k % 2 === 0 ? -1 : 0.6], 0.4 - k * 0.9);
      });
    },
    fetch() {
      if (flies || hand) return;
      flight = null;
      slide = { from: now, t: 0 };
    },
    take(place) {
      const at = place && reach(place, table);
      if (flies) return;
      slide = null;
      flight = null;
      if (hand) {
        hand.goal = at;
        return;
      }
      const middle = every.reduce((sum, k) => sum + (now[k] as Lies).at[0], 0) / dice;
      const deep = every.reduce((sum, k) => sum + (now[k] as Lies).at[2], 0) / dice;
      hand = {
        ...{ at: [middle, DIE.size, deep], goal: at },
        spins: every.map(
          (k): Three => [Math.cos(k * 2), 0.4 + Math.sin(k), Math.sin(k * 2.3) - 0.3],
        ),
        ...{ wild: 0.3, next: 0, t: 0 },
      };
    },
    offer(swipe) {
      const { aside, speed } = swing(swipe);
      const [x, y, z] = hand?.at ?? FRONT;
      const from = reach([x, Math.max(4.5, y), z], table);
      const seed = Math.floor(random() * 2 ** 30);
      let [best, most] = [{ from, aside, speed, seed } satisfies Thrown, -1];
      for (let n = 0; n < TRIES; n++) {
        const one: Thrown = { from, aside, speed, seed: seed + n * 101 };
        const path = fly(engine, one, dice, table);
        const same = Math.min(
          ...every.map((k) => {
            const [body, looks] = [path.at(k, 0).turn, (now[k] as Lies).turn];
            const own = times(body, numbered(body, body, null, looks));
            return Math.abs(times(looks, back(own))[3]);
          }),
        );
        if (same > most) [best, most] = [one, same];
      }
      return best;
    },
    go(thrown, eyes) {
      slide = null;
      hand = null;
      flight = fly(engine, thrown, dice, table);
      flies = { flight, sits: [], off: [], since: 0, lasts: TURNS, told: eyes !== null, t: 0 };
      number(flies, eyes);
    },
    tell(eyes) {
      if (!flies || flies.told) return;
      number(flies, eyes);
      flies.told = true;
    },
    stop() {
      flies = hand = null;
      show.fetch();
    },
    step(dt) {
      slides(dt);
      return flies ? flying(dt) : shakes(dt);
    },
    lasts(thrown) {
      const path = fly(engine, thrown, dice, table);
      const step = 1 / 240;
      let seconds = 0;
      for (let t = 0; t < path.seconds; t += step) seconds += step * paceAt(path, t);
      return seconds;
    },
  };
  return show;
}
