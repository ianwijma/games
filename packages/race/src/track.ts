/**
 * Shows a race on a page: the clock, the camera, the toys, and every sound at the moment that something happens. A game brings
 * the race, as far as it is drawn, and says where it should be now. A tick or two more is there than what is on the screen, and
 * nothing of that is told: not in a word, not in a chance and not in a sound.
 */
import { createDesk } from "@games/stage";
import { everybody, TICK } from "./course";
import { MANY } from "./crooks";
import {
  createRaceDrawer,
  type RaceDrawer,
  type RaceLook,
  type RaceScene,
  type Side,
  type Standing,
} from "./draw/drawer";
import { chancesNow, type Happening } from "./race";
import { asSeen, type Played } from "./replay";
import { copPose, feetAt, focusAt, order, type Pose, poseAt } from "./show";
import { PITCH, TUNES, VOICES, type Voice } from "./sound";
import { crook, happened } from "./words";

/** bet: they stand at the start. race: they run. home: it is over, and everybody has seen it. */
export type TrackStage = "bet" | "race" | "home";
/** One line about what happened. The number is another one for every line. */
export interface Said {
  text: string;
  id: number;
}
export interface TrackOptions {
  look: RaceLook;
  /** Less movement: the camera stays where it is. */
  calm: boolean;
  volume: number;
  /** Dots of the picture for every pixel of the page. Without it as sharp as the screen, up to 2. */
  dots?(): number;
  /** Where the race should be now, in ticks. Under 0 the gate is still shut. `clock`: where it is. */
  where(clock: number): number;
  /** The next tick is on the screen. */
  ticked(): void;
  /** There is something else to read. */
  told(): void;
  /** Before every picture of a race that runs. */
  frame?(): void;
  /** How wildly your own crook shakes, from 0 to 1. */
  shakes?(): number;
}
export interface Begin {
  stage: TrackStage;
  /** Whose lane is yours. */
  own: number | null;
  /** Where on the clock it begins. Without it: where it should be. */
  clock?: number;
  /** The cop leaves so many ticks later. */
  later?: number;
  /** Nobody can bet on it, so there are no chances. */
  keys?: boolean;
  /** Another race than the one before: the camera goes back to the start. */
  fresh?: boolean;
  /** Nothing was on the screen before, such as after a reload. */
  first?: boolean;
}
export interface Track {
  readonly stage: TrackStage;
  readonly race: Played | null;
  /** The moment of the race that is on the screen, in ticks. Under 0 the gate is still shut. */
  readonly clock: number;
  /** The chance of everybody to be first, as it is on the screen. */
  readonly chances: readonly number[];
  readonly poses: readonly Pose[];
  /** Who is in front, from first to last. */
  readonly order: readonly number[];
  /** How far the cop is, in cells. */
  readonly cop: number;
  /** Who got away, once you have seen it. -1: nobody. */
  readonly first: number | null;
  /** The end of the race was on the screen, with somebody who hops beside the car. */
  readonly ended: boolean;
  readonly said: Said | null;
  own: number | null;
  begins(race: Played, how: Begin): void;
  /** The same race, with more of it drawn, or with something that somebody did. */
  goesOn(race: Played): void;
  /** Something more important stays until it was read. */
  say(text: string, weight?: number): void;
  hit(what: Voice, who: number, loud: number, pitch?: number): void;
  tune(name: keyof typeof TUNES): void;
  /** Somebody turns this key by hand: that is to be seen. */
  turnsKey(who: number): void;
  laneUnder(x: number, y: number): number;
  /** The corners of a crook on the page, as it was drawn last. */
  around(who: number): readonly (readonly [x: number, y: number])[];
  /** The race stands still, or goes on. */
  hold(still: boolean): void;
  /** The size of the page, and how much of it lies under the bars. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  sound: { on: boolean; tap(): void };
  /** Draws it once more, for who wants a copy: what a graphics card drew is gone after the picture. */
  canvas(): HTMLCanvasElement | null;
  dispose(): void;
}

/** So long somebody hops at the car before the page shows what it brought, in ticks. */
export const HOPS = 3.4;
/** Seconds that a line stays. */
const READ = 2.2;
const { abs, exp, floor, max, min, PI, random } = Math;
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const laneX = (who: number) => (who - (MANY - 1) / 2) * 9;

export function createTrack(holder: HTMLElement, options: TrackOptions): Track {
  const { look, calm, volume, where, ticked, told } = options;
  const dots = options.dots ?? (() => min(2, devicePixelRatio || 1));
  const desk = createDesk<Voice>({ voices: VOICES, volume, wide: 34 });
  let canvas: HTMLCanvasElement | null = null;
  let drawer: RaceDrawer | null = null;
  let frame = 0;
  let gone = false;
  let still = false;

  let stage: TrackStage = "bet";
  let race: Played | null = null;
  let own: number | null = null;
  let [later, keyed] = [0, false];
  let [clock, time] = [0, 0];
  let near = false;
  let chances: readonly number[] = [];
  let leader = -1;
  let said: Said | null = null;
  let [saidUntil, saidWeight, saidId] = [0, 0, 0];

  const keys = everybody.map((who) => who * 1.1);
  const feet = everybody.map(() => 0);
  /** Who lies there, as it is shown: somebody who is wound up jumps up, and does not blink. */
  const down = everybody.map(() => 0);
  /** A turn of a key by hand that is still to be seen, in radians. */
  const byHand = everybody.map(() => 0);
  const eye = { focus: -14, zoom: 1, to: 0 };
  let picture: RaceScene | null = null;

  const length = () => race?.course.length ?? 1;
  const posesAt = (at: number) => everybody.map((who) => poseAt(race as Played, who, at));
  const hit = (what: Voice, who: number, loud: number, pitch = 1) =>
    desk.hits(() => [{ what, loud, x: laneX(who), pitch }]);
  const ended = () => (race?.first ? clock >= race.first.at + HOPS : false);

  function say(text: string, weight = 1) {
    if (time < saidUntil && weight < saidWeight) return;
    said = { text, id: ++saidId };
    [saidUntil, saidWeight] = [time + READ, weight];
  }
  /** The chances at a tick. The ticks after it are there already, and may not be looked at. */
  function chancesAt(tick: number) {
    if (!race || keyed) {
      chances = [];
      return;
    }
    if (race.first && race.first.at <= tick) return;
    chances = chancesNow(asSeen(race, tick));
  }

  function begins(next: Played, how: Begin) {
    race = next;
    ({ stage, own } = how);
    [later, keyed] = [how.later ?? 0, how.keys ?? false];
    if (stage === "bet") {
      clock = 0;
      down.fill(0);
      chancesAt(0);
      if (how.fresh) Object.assign(eye, { focus: -14, zoom: 1 });
      said = null;
      saidUntil = 0;
      return;
    }
    if (stage === "home") clock = max(clock, race.ticks.length - 1);
    else clock = how.clock ?? min(where(clock), race.ticks.length - 1.01);
    leader = -1;
    near = false;
    chancesAt(max(0, floor(clock)));
    if (how.first) eye.focus = focusAt(posesAt(clock), length());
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
    if (!race) return;
    const before = clock;
    const { first } = race;
    const poses = posesAt(max(0, clock));
    const [a = 0, b = 0] = poses
      .filter((p) => !p.caught)
      .map((p) => p.cell)
      .sort((x, y) => y - x);
    // The last steps go slower when it is close, so you can see it. After that nobody has to hurry.
    const close = !calm && a > length() - 8 && a - b < 5 && (!first || clock < first.at);
    const behind = where(clock) - clock;
    const ends = a > length() - 14 || (first !== null && clock > first.at - 6);
    // A page that is a bit off slides to where it should be. Far off, such as after a while away, it is there at once.
    if (abs(behind) > 9 && !ends) clock += behind - 0.5;
    const pace = close ? 0.38 : ends ? 1 : 1 + max(-0.3, min(0.6, (behind - 0.1) * 0.5));
    clock = min(clock + (dt * pace) / TICK, first ? Infinity : race.ticks.length - 1.001);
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
    const cop = copPose(race, clock, later);
    const last = min(...poses.filter((p) => !p.caught && p.home < 0).map((p) => p.cell));
    if (!near && !first && cop > last - 8 && cop > 0) {
      near = true;
      hit("whistle", 2.5, 0.35);
    }
    if (cop < last - 14) near = false;
    options.frame?.();
    if (floor(clock) === floor(before)) return;
    const tick = floor(clock);
    chancesAt(tick);
    const now = order(posesAt(tick))[0] as number;
    const tells = tick > 14 && (!first || tick < first.at);
    if (leader >= 0 && now !== leader && tells) say(`${crook(now)} takes the lead!`);
    leader = now;
    ticked();
  }

  /** The toys themselves: feet, keys, and who lies there. Every foot that comes down is a tick. */
  function moves(dt: number) {
    if (!race) return;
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
    if (!race || !drawer) return;
    const at = max(0, clock);
    const poses = posesAt(at);
    eye.focus = mix(eye.focus, focusAt(poses, length()), 1 - exp(-dt * 3.2));
    const won = race.first && stage !== "bet" && clock >= race.first.at ? race.first.who : -1;
    if (won >= 0) eye.to = won;
    eye.zoom = mix(eye.zoom, won >= 0 && !calm ? 1.5 : 1, 1 - exp(-dt * 2.4));
    const shakes = options.shakes?.() ?? 0;
    const toys: Standing[] = poses.map((p, who) => ({
      ...p,
      ...{ down: down[who] as number, key: keys[who] as number },
      shakes: who === own ? shakes : 0,
    }));
    picture = {
      ...{ course: race.course, thrown: race.thrown, toys, mine: own, time },
      ...{ cop: copPose(race, at, later), focus: eye.focus, zoom: eye.zoom, to: eye.to },
    };
    drawer.draw(picture);
  }

  let last = performance.now();
  const loop = (now: number) => {
    if (gone) return;
    frame = requestAnimationFrame(loop);
    // The race keeps up with the real time, also with few pictures a second: somebody bets on what they see. Only what moves by
    // itself, such as a foot or the camera, never makes a big jump.
    const real = min(0.5, (now - last) / 1000);
    const dt = min(0.05, real);
    last = now;
    time += dt;
    if (stage === "race" && !still) runs(real);
    if (said && time > saidUntil + 0.4 && stage !== "home") {
      said = null;
      told();
    }
    if (!still) moves(dt);
    // The camera stands still too: something points at what is there now.
    paint(still ? 0 : dt);
  };
  frame = requestAnimationFrame(loop);

  /** A wide place shows them from the side, an upright one lets them come to you. Another side is another machine. */
  function open(side: Side) {
    drawer?.dispose();
    canvas?.remove();
    // A canvas of its own for every one: one whose graphics card was given back stays empty.
    canvas = document.createElement("canvas");
    holder.append(canvas);
    drawer = createRaceDrawer(canvas, look, side);
  }

  return {
    get stage() {
      return stage;
    },
    get race() {
      return race;
    },
    get clock() {
      return clock;
    },
    get chances() {
      return chances;
    },
    get poses() {
      return race ? posesAt(clock) : [];
    },
    get order() {
      return race ? order(posesAt(clock)) : [];
    },
    get cop() {
      return race ? copPose(race, clock, later) : 0;
    },
    get first() {
      return race?.first && clock >= race.first.at && stage !== "bet" ? race.first.who : null;
    },
    get ended() {
      return ended();
    },
    get said() {
      return said;
    },
    get own() {
      return own;
    },
    set own(who) {
      own = who;
    },
    begins,
    goesOn(next) {
      race = next;
    },
    say,
    hit,
    tune: (name) => desk.notes(TUNES[name]),
    turnsKey(who) {
      byHand[who] = (byHand[who] as number) + PI / 2;
    },
    laneUnder: (x, y) => (picture && drawer ? drawer.laneUnder(x, y, picture) : 0),
    around: (who) => (picture && drawer ? drawer.around(who, picture) : []),
    hold(next) {
      still = next;
    },
    resize(width, height, bars) {
      const side: Side = width > height * 1.15 ? "side" : "front";
      if (drawer?.side !== side) open(side);
      drawer?.resize({ width, height, ...bars }, dots());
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
    canvas() {
      paint(0);
      return canvas;
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      desk.dispose();
      drawer?.dispose();
      canvas?.remove();
    },
  };
}
