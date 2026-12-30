/**
 * Shows the races on one page: the clock, the camera, and every sound at the moment that something happens. It makes the race
 * itself, out of the luck and the deeds in the view. A tick or two more is there than what is on the screen, and nothing of
 * that is told: not in `hud`, not in a price and not in a sound.
 */
import {
  chancesNow,
  copPose,
  courseOf,
  createRaceDrawer,
  everybody,
  feetAt,
  focusAt,
  type Happening,
  KEYS,
  MANY,
  order,
  PITCH,
  type Played,
  type Pose,
  poseAt,
  type RaceDrawer,
  type RaceScene,
  replay,
  type Side,
  type Spring,
  type Standing,
  springsOf,
  startRace,
  strain,
  TUNES,
  VOICES,
  type Voice,
} from "@games/race";
import { copyOf, type Dot } from "@games/react";
import { createDesk } from "@games/stage";
import { type Action, scriptOf, TICK_MS, type View } from "./game";
import { LOOK } from "./look";
import { crook, happened } from "./words";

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

/** So long somebody hops at the car before the page shows what it brought, in ticks. */
const HOPS = 3.4;
/** Turns of the key are sent together when they come this quickly after each other, in milliseconds. */
const TOGETHER = 180;
/** Seconds that a line stays. */
const READ = 2.2;
const { abs, exp, floor, max, min, PI, random } = Math;
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const laneX = (who: number) => (who - (MANY - 1) / 2) * 9;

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
  let still = false;
  const desk = createDesk<Voice>({ voices: VOICES, volume: 0.75, wide: 34 });
  let canvas: HTMLCanvasElement | null = null;
  let drawer: RaceDrawer | null = null;
  let frame = 0;
  let gone = false;

  let hud: Hud | null = null;
  const listeners = new Set<() => void>();
  /** The newest of the room, and what is on the screen. They are another race when this page is behind. */
  let latest: View | null = null;
  let shown: View | null = null;
  let stage: Hud["stage"] = "bet";
  let race: Played | null = null;
  /** The moment of the race that is on the screen, in ticks. */
  let clock = 0;
  let time = 0;
  let near = false;
  let chances: readonly number[] = [];
  let leader = -1;
  let said: Hud["said"] = null;
  let [saidUntil, saidWeight, saidId] = [0, 0, 0];
  let own: number | null = null;
  let wound = { turns: 0, broke: false };

  /** Turns of the key that the room has not counted yet. `sent`: they are on their way. */
  let turns: { at: number; much: number; sent: boolean; since: number }[] = [];

  const keys = everybody.map((who) => who * 1.1);
  const feet = everybody.map(() => 0);
  /** Who lies there, as it is shown: somebody who is wound up jumps up, and does not blink. */
  const down = everybody.map(() => 0);
  /** A turn of a key by hand that is still to be seen, in radians. */
  const byHand = everybody.map(() => 0);
  const eye = { focus: -14, zoom: 1, to: 0 };
  let picture: RaceScene | null = null;

  const isKey = () => shown?.config.mode === "key";
  const later = () => (isKey() ? KEYS.later : 0);
  const length = () => race?.course.length ?? 1;
  const hit = (what: Voice, who: number, loud: number, pitch = 1) =>
    desk.hits(() => [{ what, loud, x: laneX(who), pitch }]);

  function say(text: string, weight = 1) {
    // Something more important stays until it was read.
    if (time < saidUntil && weight < saidWeight) return;
    said = { text, id: ++saidId };
    [saidUntil, saidWeight] = [time + READ, weight];
  }

  /** The race of a view, with your own turns in it that the room has not counted yet. */
  function raceOf(view: View): Played {
    if (view.phase === "bet") return startRace(courseOf(view.course, view.config.long));
    const script = scriptOf(view);
    if (turns.length === 0 || own === null) return replay(script);
    const mine = turns.map(({ at, much }) => [at, own as number, 2, much] as const);
    return replay({ ...script, deeds: [...script.deeds, ...mine] });
  }

  function tell() {
    if (!shown || !race) return;
    const poses = everybody.map((who) => poseAt(race as Played, who, clock));
    const spring = own !== null && isKey() ? springNow() : null;
    const over = race.first && clock >= race.first.at && stage !== "bet";
    hud = {
      ...{ view: shown, stage, tick: floor(clock), chances, poses, said },
      ...{ order: order(poses), cop: copPose(race, clock, later()), spring },
      ...{ length: length(), traps: race.course.traps.map((trap) => trap.cell) },
      first: over ? (race.first?.who ?? null) : null,
      ended: stage === "race" && seenAll(),
    };
    for (const each of listeners) each();
  }

  /** What is in your spring, at the tick that is on the screen. */
  function springNow(): Hud["spring"] {
    if (!shown || own === null) return null;
    if (stage === "bet") {
      const { limit } = springsOf(shown.springs)[own] as Spring;
      const { turns, broke } = wound;
      return broke ? { turns: 0, strain: 0 } : { turns, strain: strain({ turns, limit }) };
    }
    // As far as it is shown, and with everything that was turned since.
    const at = floor(clock);
    const script = scriptOf(shown);
    const mine = turns.map((t) => [t.at, own as number, 2, t.much] as const);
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

  /** The chances at a tick. The ticks after it are there already, and may not be looked at. */
  function chancesAt(tick: number) {
    if (!race || !shown || isKey()) {
      chances = [];
      return;
    }
    if (race.first && race.first.at <= tick) return;
    chances = chancesNow({ ...race, ticks: race.ticks.slice(0, tick + 1), first: null });
  }

  function begins(view: View, next: Hud["stage"]) {
    const [first, before] = [shown === null, shown];
    shown = view;
    stage = next;
    if (next === "bet") {
      race = raceOf(view);
      clock = 0;
      down.fill(0);
      turns = [];
      own = view.tickets[seat]?.who ?? null;
      wound = { turns: view.wound[seat] ?? 0, broke: false };
      chancesAt(0);
      if (before?.round !== view.round) Object.assign(eye, { focus: -14, zoom: 1 });
      said = null;
      saidUntil = 0;
    } else {
      own = view.tickets[seat]?.who ?? null;
      race = raceOf(view);
      if (next === "home") {
        clock = max(clock, race.ticks.length - 1);
        // Only for who saw the race: not after a reload.
        if (!first) desk.notes(TUNES[(view.gains[seat] ?? 0) > 0 ? "won" : "lost"]);
      } else if (alone) clock = -2;
      else clock = min(shouldBe(view), race.ticks.length - 1.01);
      leader = -1;
      near = false;
      chancesAt(max(0, floor(clock)));
      if (first)
        eye.focus = focusAt(
          everybody.map((w) => poseAt(race as Played, w, clock)),
          length(),
        );
    }
  }
  /** Where the race is on the clock of the server, in ticks. Under 0 the gate is still shut. */
  const shouldBe = (view: View) => (alone ? clock + 0.1 : (serverNow() - (view.at ?? 0)) / TICK_MS);
  /** Whether this page has shown the end of the race that is on the screen. */
  const seenAll = () => stage !== "race" || (race?.first ? clock >= race.first.at + HOPS : false);

  function see(view: View) {
    const before = latest;
    latest = view;
    const same = shown?.round === view.round;
    if (shown && stage === "race" && !(same && view.phase === "race")) {
      // The room is further. First the end of this one, with all the luck that is known now.
      if (same) {
        shown = view;
        race = raceOf(view);
      }
      if (!seenAll()) return tell();
    }
    if (view.phase === "bet") {
      if (!same || stage !== "bet") begins(view, "bet");
      else {
        shown = view;
        const mine = view.tickets[seat]?.who ?? null;
        if (own === null) own = mine;
      }
    } else if (view.phase === "race") {
      if (!same || stage !== "race") begins(view, "race");
      else {
        // What the room counted of your turns is in `deeds` now.
        shown = view;
        const counted = (view.turned[seat] ?? 0) - (before?.turned[seat] ?? 0);
        for (let left = counted; left > 0 && turns[0]; ) {
          const took = min(left, turns[0].much);
          turns[0].much -= took;
          left -= took;
          if (turns[0].much === 0) turns.shift();
        }
        race = raceOf(view);
        for (const [at, lane, does, who] of view.deeds.slice(before?.deeds.length ?? 0)) {
          if (does === 2) continue;
          // Whoever winds one up says who they bet on. That is part of it.
          const name = who === seat ? "You" : (names()[who] ?? "Somebody");
          const verb = who === seat ? "wind" : "winds";
          const throws = who === seat ? "throw" : "throws";
          say(
            does === 1
              ? `${name} ${verb} up ${crook(lane)}!`
              : `${name} ${throws} at ${crook(lane)}`,
            who === seat ? 3 : 2,
          );
          if (does === 0) hit("slip", lane, 0.3, 0.7);
          if (at < clock - 8) break;
        }
        // Only what the room really did is told: somebody can tap a moment too late.
        for (const [s, ticket] of view.tickets.entries()) {
          if (view.config.mode !== "jump" || !ticket || !before) continue;
          if (ticket.jumps === (before.tickets[s]?.jumps ?? 0)) continue;
          const [you, to] = [s === seat, ticket.who];
          const name = you ? "You" : (names()[s] ?? "Somebody");
          const verb = to === null ? (you ? "take" : "takes") : you ? "jump" : "jumps";
          say(`${name} ${verb} ${to === null ? "the money" : `to ${crook(to)}`}`, you ? 3 : 1);
          if (you) own = to;
          if (to !== null) hit("gate", to, you ? 0.5 : 0.2, 1.5);
        }
      }
    } else if (stage !== "home" || !same) begins(view, "home");
    else shown = view;
    tell();
  }

  function sounds(h: Happening) {
    const pitch = PITCH[h.who] ?? 1;
    if (h.what === "falls") {
      hit("fall", h.who, 0.75, pitch);
      for (let k = 0; h.on === "marbles" && k < 4; k++) {
        setTimeout(() => hit("marble", h.who, 0.28, 0.85 + k * 0.12), k * 55);
      }
      if (h.on === "puddle") hit("splash", h.who, 0.6);
    }
    if (h.what === "over" && h.on === "puddle") hit("splash", h.who, 0.22, 1.3);
    if (h.what === "breaks") {
      hit("twang", h.who, 0.7, pitch);
      hit("fall", h.who, 0.5, pitch);
    }
    if (h.what === "caught") hit("whistle", h.who, 0.6);
    if (h.what === "wound") {
      for (let k = 0; k < 6; k++) setTimeout(() => hit("tooth", h.who, 0.5, pitch), k * 38);
    }
    if (h.what === "home" && race?.first?.who === h.who) {
      hit("bell", 2.5, 0.8);
      setTimeout(() => hit("horn", 2.5, 0.5), 260);
    }
  }

  /** The race goes on, and everything that happens on the way is heard and told. */
  function runs(dt: number) {
    if (!race || !shown) return;
    const before = clock;
    const target = shouldBe(shown);
    const { first } = race;
    const poses = everybody.map((who) => poseAt(race as Played, who, max(0, clock)));
    const [a = 0, b = 0] = poses
      .filter((p) => !p.caught)
      .map((p) => p.cell)
      .sort((x, y) => y - x);
    // The last steps go slower when it is close, so you can see it. After that nobody has to hurry.
    const close = !calm && a > length() - 8 && a - b < 5 && (!first || clock < first.at);
    const behind = target - clock;
    const ends = a > length() - 14 || (first !== null && clock > first.at - 6);
    // A page that is a bit off slides to where it should be. Far off, such as after a while away, it is there at once.
    if (abs(behind) > 9 && !ends) clock = target - 0.5;
    const pace = close ? 0.38 : ends ? 1 : 1 + max(-0.3, min(0.6, (behind - 0.1) * 0.5));
    clock = min(clock + (dt * 1000 * pace) / TICK_MS, first ? Infinity : race.ticks.length - 1.001);
    if (before < 0 && clock >= 0) {
      hit("bell", 2.5, 0.6);
      hit("gate", 2.5, 0.9);
      say("They are off!");
    }
    if (clock < 0) return;
    for (const h of race.happened) {
      const slips = h.at - 0.42;
      if (h.what === "falls" && slips > before && slips <= clock)
        hit("slip", h.who, 0.22, PITCH[h.who]);
      if (h.at <= before || h.at > clock) continue;
      sounds(h);
      const text = happened(h);
      const mine = h.who === own;
      if (text)
        say(text, h.what === "caught" ? (mine ? 4 : 2) : mine ? 3 : h.who === leader ? 2 : 1);
      if (h.what === "home" && first?.who === h.who) {
        say(`${crook(h.who)} gets away!`, 9);
        saidUntil = time + 6;
      }
    }
    const cop = copPose(race, clock, later());
    const last = min(...poses.filter((p) => !p.caught && p.home < 0).map((p) => p.cell));
    if (!near && !first && cop > last - 8 && cop > 0) {
      near = true;
      hit("whistle", 2.5, 0.35);
    }
    if (cop < last - 14) near = false;
    sends(false);
    if (floor(clock) === floor(before)) return;
    const tick = floor(clock);
    chancesAt(tick);
    const now = order(everybody.map((who) => poseAt(race as Played, who, tick)))[0] as number;
    const tells = tick > 14 && (!first || tick < first.at);
    if (leader >= 0 && now !== leader && tells) say(`${crook(now)} takes the lead!`);
    leader = now;
    const further = latest && (latest.round !== shown.round || latest.phase !== "race");
    if (latest && further && seenAll()) see(latest);
    else tell();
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
        if (latest?.phase === "race" && stage === "race") {
          race = raceOf(latest);
          tell();
        }
      };
      void send({ type: "turn", round: shown.round, at, turns: much }).then(done, done);
    }
  }

  /** The toys themselves: feet, keys, and who lies there. Every foot that comes down is a tick. */
  function moves(dt: number) {
    if (!race || !shown) return;
    let speed = 0;
    const at = max(0, clock);
    for (const who of everybody) {
      const p = poseAt(race, who, at);
      const was = down[who] as number;
      down[who] = p.down > was ? p.down : max(p.down, was - dt * 5);
      const lies = (down[who] as number) > 0.9;
      const goes = stage === "race" && clock > 0 && !p.caught && p.home < 2.5;
      const stopped = race.first && clock > race.ticks.length - 1;
      const spins = goes && !stopped ? (lies ? 7 : p.pace > 0 ? 2 + p.pace * 1.7 : 0) : 0;
      const hand = min(byHand[who] as number, dt * 26);
      byHand[who] = (byHand[who] as number) - hand;
      keys[who] = (keys[who] as number) + spins * dt - hand;
      if (!goes || stopped) continue;
      speed += p.pace;
      const foot = lies ? time * 3.4 + who : feetAt(p.cell, who);
      if (floor(foot) !== floor(feet[who] as number)) {
        const loud = (who === own ? 0.8 : 0.42) * (lies ? 0.7 : 1);
        hit("step", who, loud, (PITCH[who] ?? 1) * (lies ? 1.25 : 1) * (0.96 + 0.08 * random()));
      }
      feet[who] = foot;
    }
    if (speed > 0) {
      const loud = min(0.12, speed * 0.0045);
      desk.goes("whirr", { loud, pitch: 0.7 + (speed / 24) * 0.45, brightest: 5200 });
    }
  }

  function paint(dt: number) {
    if (!race || !shown || !drawer) return;
    const at = max(0, clock);
    const poses = everybody.map((who) => poseAt(race as Played, who, at));
    eye.focus = mix(eye.focus, focusAt(poses, length()), 1 - exp(-dt * 3.2));
    const won = race.first && stage !== "bet" && clock >= race.first.at ? race.first.who : -1;
    if (won >= 0) eye.to = won;
    eye.zoom = mix(eye.zoom, won >= 0 && !calm ? 1.5 : 1, 1 - exp(-dt * 2.4));
    const shakes = own !== null && isKey() ? (hud?.spring?.strain ?? 0) : 0;
    const toys: Standing[] = poses.map((p, who) => ({
      ...p,
      ...{ down: down[who] as number, key: keys[who] as number },
      shakes: who === own ? shakes : 0,
    }));
    picture = {
      ...{ course: race.course, thrown: race.thrown, toys, mine: own, time },
      ...{ cop: copPose(race, at, later()), focus: eye.focus, zoom: eye.zoom, to: eye.to },
    };
    drawer.draw(picture);
  }

  let last = performance.now();
  const loop = (now: number) => {
    if (gone) return;
    frame = requestAnimationFrame(loop);
    const dt = min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (stage === "race" && !still) runs(dt);
    if (said && time > saidUntil + 0.4 && stage !== "home") {
      said = null;
      tell();
    }
    if (!still) moves(dt);
    // The camera stands still too: something points at what is there now.
    paint(still ? 0 : dt);
  };
  frame = requestAnimationFrame(loop);

  /** A wide screen shows them from the side, an upright one lets them come to you. Another side is another machine. */
  function open(side: Side) {
    drawer?.dispose();
    canvas?.remove();
    // A canvas of its own for every one: one whose graphics card was given back stays empty.
    canvas = document.createElement("canvas");
    holder.append(canvas);
    drawer = createRaceDrawer(canvas, LOOK, side);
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
      own = who;
      wound = { turns: turnsIn, broke };
      tell();
    },
    now: () => max(0, floor(clock)) + 1,
    turn(hard) {
      if (own === null) return;
      byHand[own] = (byHand[own] as number) + PI / 2;
      hit("tooth", own, 0.65, (PITCH[own] ?? 1) * (1 + hard * 0.5));
      if (hard > 0) hit("creak", own, 0.25 + hard * 0.5, 0.9 + hard * 0.6);
      if (stage !== "race" || !latest) return;
      const at = max(0, floor(clock)) + 1;
      const same = turns.find((t) => t.at === at && !t.sent);
      const alone = !turns.some((t) => performance.now() - t.since < TOGETHER * 2);
      if (same) same.much++;
      else turns.push({ at, much: 1, sent: false, since: alone ? 0 : performance.now() });
      race = raceOf(shown ?? latest);
      sends(false);
      tell();
    },
    say(text, weight) {
      say(text, weight);
      tell();
    },
    hit,
    laneUnder: (x, y) => (picture && drawer ? drawer.laneUnder(x, y, picture) : 0),
    around: (who) => (picture && drawer ? drawer.around(who, picture) : []),
    hold(next) {
      still = next && alone;
    },
    resize(width, height, bars) {
      const side: Side = width > height * 1.15 ? "side" : "front";
      if (drawer?.side !== side) open(side);
      const dots = min(2, devicePixelRatio || 1);
      drawer?.resize({ width, height, ...bars }, dots);
    },
    sound: {
      get on() {
        return desk.on;
      },
      set on(next) {
        desk.on = next;
      },
      tap: () => desk.tap(),
    },
    picture() {
      if (!canvas) return null;
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      paint(0);
      return copyOf(canvas);
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      listeners.clear();
      desk.dispose();
      drawer?.dispose();
      canvas?.remove();
    },
  };
}
