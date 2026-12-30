/**
 * Shows the races of a room on one page. It makes the race itself, out of the luck and the deeds in the view, and tells what the
 * others do. How a race looks and sounds is in `createTrack` of `@games/race`. A tick or two more is there than what is on the
 * screen, and nothing of that is told: not in `hud`, not in a price and not in a sound.
 */
import {
  courseOf,
  createTrack,
  KEYS,
  PITCH,
  type Played,
  type Pose,
  replay,
  type Spring,
  springsOf,
  startRace,
  strain,
  type Voice,
} from "@games/race";
import { copyOf, type Dot } from "@games/react";
import { type Action, scriptOf, TICK_MS, type View } from "./game";
import { LOOK } from "./look";
import { crook } from "./words";

/** What there is to see now, for everything around the picture. It changes with every tick, not with every picture. */
export interface Hud {
  /** What belongs to what is on the screen. The room may be further already. */
  view: View;
  stage: "bet" | "race" | "home";
  /** The tick that is on the screen. */
  tick: number;
  /** The chance of everybody to be first, as it is on the screen. Empty in a race with keys. */
  chances: readonly number[];
  poses: readonly Pose[];
  /** How long the way is, where the things on it lie, and how far the cop is: in cells. */
  length: number;
  traps: readonly number[];
  cop: number;
  /** Who is in front, from first to last. */
  order: readonly number[];
  /** Who got away, once you have seen it. -1: nobody. */
  first: number | null;
  /** Your spring in a race with keys: how many turns are in it, and how close it is to letting go. */
  spring: { turns: number; strain: number } | null;
  /** One line about what happened. The number is another one for every line. */
  said: { text: string; id: number } | null;
  /** The whole race was on the screen, with somebody who hops beside the car. */
  ended: boolean;
}
export interface Play {
  readonly hud: Hud | null;
  watch(listener: () => void): () => void;
  see(view: View): void;
  /** Who is yours, before the room has heard of it, and in a race with keys the turns that are in it already. */
  mine(who: number | null, wound?: number, broke?: boolean): void;
  /** At which tick something that is done now counts. */
  now(): number;
  /** One turn of the key. Before the race it is only seen and heard; in the race it counts, and is sent. */
  turn(hard: number): void;
  say(text: string, weight?: number): void;
  hit(what: Voice, who: number, loud: number, pitch?: number): void;
  laneUnder(x: number, y: number): number;
  /** The corners of a crook on the page, as it was drawn last. */
  around(who: number): readonly Dot[];
  /** The race stands still, or goes on. Only for a page that is alone. */
  hold(still: boolean): void;
  /** The size of the page, and how much of it lies under the bars. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  sound: { on: boolean; tap(): void };
  picture(): HTMLCanvasElement | null;
  dispose(): void;
}

/** Turns of the key are sent together when they come this quickly after each other, in milliseconds. */
const TOGETHER = 180;
const { floor, max, min } = Math;

export function createPlay(
  holder: HTMLElement,
  options: {
    seat: number;
    /** Less movement: the camera stays where it is. */
    calm: boolean;
    /** There is no room to keep up with, as in the tutorial: it goes at its own pace, and may stand still. */
    alone?: boolean;
    serverNow(): number;
    names(): readonly string[];
    send(action: Action): Promise<unknown>;
  },
): Play {
  const { seat, calm, alone = false, serverNow, names, send } = options;
  let hud: Hud | null = null;
  const listeners = new Set<() => void>();
  /** The newest of the room, and what is on the screen. They are another race when this page is behind. */
  let latest: View | null = null;
  let shown: View | null = null;
  let wound = { turns: 0, broke: false };
  /** Turns of the key that the room has not counted yet. `sent`: they are on their way. */
  let turns: { at: number; much: number; sent: boolean; since: number }[] = [];

  const isKey = () => shown?.config.mode === "key";
  const track = createTrack(holder, {
    ...{ look: LOOK, calm, volume: 0.75 },
    where: (clock) => (alone ? clock + 0.1 : (serverNow() - (shown?.at ?? 0)) / TICK_MS),
    ticked() {
      const further = latest && (latest.round !== shown?.round || latest.phase !== "race");
      if (latest && further && seenAll()) see(latest);
      else tell();
    },
    told: () => tell(),
    frame: () => sends(false),
    shakes: () => (isKey() ? (hud?.spring?.strain ?? 0) : 0),
  });
  const { hit, say } = track;
  /** Whether this page has shown the end of the race that is on the screen. */
  const seenAll = () => track.stage !== "race" || track.ended;

  /** The race of a view, with your own turns in it that the room has not counted yet. */
  function raceOf(view: View): Played {
    if (view.phase === "bet") return startRace(courseOf(view.course, view.config.long));
    const script = scriptOf(view);
    const { own } = track;
    if (turns.length === 0 || own === null) return replay(script);
    const mine = turns.map(({ at, much }) => [at, own, 2, much] as const);
    return replay({ ...script, deeds: [...script.deeds, ...mine] });
  }

  function tell() {
    const { race, stage, clock, chances, poses, order, cop, first, said } = track;
    if (!shown || !race) return;
    hud = {
      ...{ view: shown, stage, tick: floor(clock), chances, poses, said, order, cop, first },
      ...{ spring: springNow(), length: race.course.length },
      traps: race.course.traps.map((trap) => trap.cell),
      ended: stage === "race" && seenAll(),
    };
    for (const each of listeners) each();
  }

  /** What is in your spring, at the tick that is on the screen. */
  function springNow(): Hud["spring"] {
    const { own, stage, clock } = track;
    if (!shown || own === null || !isKey()) return null;
    if (stage === "bet") {
      const { limit } = springsOf(shown.springs)[own] as Spring;
      const { turns, broke } = wound;
      return broke ? { turns: 0, strain: 0 } : { turns, strain: strain({ turns, limit }) };
    }
    // As far as it is shown, and with everything that was turned since.
    const at = floor(clock);
    const script = scriptOf(shown);
    const mine = turns.map((t) => [t.at, own, 2, t.much] as const);
    const until = replay({ ...script, deeds: [...script.deeds, ...mine] }, at);
    const spring = until.springs?.[own];
    if (!spring) return null;
    const more = [...script.deeds, ...mine].reduce(
      (sum, [when, lane, , much]) => sum + (when >= at && lane === own ? much : 0),
      0,
    );
    const now = spring.turns + more;
    return { turns: now, strain: strain({ turns: now, limit: spring.limit }) };
  }

  function begins(view: View, stage: Hud["stage"]) {
    const [first, before] = [shown === null, shown];
    shown = view;
    const own = view.tickets[seat]?.who ?? null;
    if (stage === "bet") {
      turns = [];
      wound = { turns: view.wound[seat] ?? 0, broke: false };
    }
    track.own = own;
    track.begins(raceOf(view), {
      ...{ stage, own, keys: isKey(), later: isKey() ? KEYS.later : 0 },
      ...{ fresh: before?.round !== view.round, first },
      ...(alone && { clock: -2 }),
    });
    // Only for who saw the race: not after a reload.
    if (stage === "home" && !first) track.tune((view.gains[seat] ?? 0) > 0 ? "won" : "lost");
  }

  function see(view: View) {
    const before = latest;
    latest = view;
    const same = shown?.round === view.round;
    if (shown && track.stage === "race" && !(same && view.phase === "race")) {
      // The room is further. First the end of this one, with all the luck that is known now.
      if (same) {
        shown = view;
        track.goesOn(raceOf(view));
      }
      if (!seenAll()) return tell();
    }
    if (view.phase === "bet") {
      if (!same || track.stage !== "bet") begins(view, "bet");
      else {
        shown = view;
        track.own ??= view.tickets[seat]?.who ?? null;
      }
    } else if (view.phase === "race") {
      if (!same || track.stage !== "race") begins(view, "race");
      else {
        shown = view;
        goesOn(view, before);
      }
    } else if (track.stage !== "home" || !same) begins(view, "home");
    else shown = view;
    tell();
  }
  /** More of the race that is on the screen already, and what somebody did in it. */
  function goesOn(view: View, before: View | null) {
    // What the room counted of your turns is in `deeds` now.
    const counted = (view.turned[seat] ?? 0) - (before?.turned[seat] ?? 0);
    for (let left = counted; left > 0 && turns[0]; ) {
      const took = min(left, turns[0].much);
      turns[0].much -= took;
      left -= took;
      if (turns[0].much === 0) turns.shift();
    }
    track.goesOn(raceOf(view));
    for (const [at, lane, does, who] of view.deeds.slice(before?.deeds.length ?? 0)) {
      if (does === 2) continue;
      // Whoever winds one up says who they bet on. That is part of it.
      const name = who === seat ? "You" : (names()[who] ?? "Somebody");
      const verb = who === seat ? "wind" : "winds";
      const throws = who === seat ? "throw" : "throws";
      say(
        does === 1 ? `${name} ${verb} up ${crook(lane)}!` : `${name} ${throws} at ${crook(lane)}`,
        who === seat ? 3 : 2,
      );
      if (does === 0) hit("slip", lane, 0.3, 0.7);
      if (at < track.clock - 8) break;
    }
    // Only what the room really did is told: somebody can tap a moment too late.
    for (const [s, ticket] of view.tickets.entries()) {
      if (view.config.mode !== "jump" || !ticket || !before) continue;
      if (ticket.jumps === (before.tickets[s]?.jumps ?? 0)) continue;
      const [you, to] = [s === seat, ticket.who];
      const name = you ? "You" : (names()[s] ?? "Somebody");
      const verb = to === null ? (you ? "take" : "takes") : you ? "jump" : "jumps";
      say(`${name} ${verb} ${to === null ? "the money" : `to ${crook(to)}`}`, you ? 3 : 1);
      if (you) track.own = to;
      if (to !== null) hit("gate", to, you ? 0.5 : 0.2, 1.5);
    }
  }

  /** Sends your turns of the key. The first one goes at once, and those right after it together. */
  function sends(all: boolean) {
    if (!shown) return;
    for (const some of turns) {
      if (some.sent || (!all && performance.now() - some.since < TOGETHER)) continue;
      some.sent = true;
      const { at, much } = some;
      const done = () => {
        // Too late to count: then it did not happen.
        turns = turns.filter((t) => t !== some);
        if (latest?.phase === "race" && track.stage === "race") {
          track.goesOn(raceOf(latest));
          tell();
        }
      };
      void send({ type: "turn", round: shown.round, at, turns: much }).then(done, done);
    }
  }

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see,
    mine(who, turnsIn = 0, broke = false) {
      track.own = who;
      wound = { turns: turnsIn, broke };
      tell();
    },
    now: () => max(0, floor(track.clock)) + 1,
    turn(hard) {
      const { own } = track;
      if (own === null) return;
      track.turnsKey(own);
      hit("tooth", own, 0.65, (PITCH[own] ?? 1) * (1 + hard * 0.5));
      if (hard > 0) hit("creak", own, 0.25 + hard * 0.5, 0.9 + hard * 0.6);
      if (track.stage !== "race" || !latest) return;
      const at = max(0, floor(track.clock)) + 1;
      const same = turns.find((t) => t.at === at && !t.sent);
      const alone = !turns.some((t) => performance.now() - t.since < TOGETHER * 2);
      if (same) same.much++;
      else turns.push({ at, much: 1, sent: false, since: alone ? 0 : performance.now() });
      track.goesOn(raceOf(shown ?? latest));
      sends(false);
      tell();
    },
    say(text, weight) {
      say(text, weight);
      tell();
    },
    hit,
    laneUnder: track.laneUnder,
    around: track.around,
    hold: (still) => track.hold(still && alone),
    resize: track.resize,
    sound: track.sound,
    picture() {
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      const canvas = track.canvas();
      return canvas && copyOf(canvas);
    },
    dispose() {
      listeners.clear();
      track.dispose();
    },
  };
}
