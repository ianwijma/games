/**
 * The race on the screen of who sits at the machine. The owner's device draws the luck, see `casino/crooks.ts`; this page makes the
 * same race of it and shows it in its own time. It says nothing before it was on the screen: no price, no winner and no money.
 */
import {
  asSeen,
  createTrack,
  crook,
  everybody,
  type Pose,
  type Said,
  TICK,
  type Track,
} from "@games/race";
import { leastOf, priceOf, raceOf } from "../../casino/crooks";
import type { CrooksView, Ticket } from "../../casino/crooksview";
import { lookOf } from "./look";

export interface Hud {
  /** What belongs to what is on the screen. The machine may be further already. */
  view: CrooksView;
  stage: Track["stage"];
  tick: number;
  chances: readonly number[];
  /** What a trick costs, by crook. Null: it makes no sense, or it is not known yet. */
  prices: readonly (number | null)[];
  poses: readonly Pose[];
  order: readonly number[];
  cop: number;
  length: number;
  first: number | null;
  said: Said | null;
  /** The whole race was on the screen. */
  ended: boolean;
}
export interface Show {
  readonly hud: Hud | null;
  watch(listener: () => void): () => void;
  see(view: CrooksView): void;
  say(text: string): void;
  laneUnder(x: number, y: number): number;
  resize(width: number, height: number): void;
  sound: Track["sound"];
  dispose(): void;
}

const { floor, max, min } = Math;
const NONE = everybody.map(() => null);
/** Pixels that stay free above the toys, for what is written there. */
const ABOVE = 30;

export function createShow(
  place: HTMLElement,
  options: {
    way: CrooksView["way"];
    /** Times the usual size of a pixel. */
    pixel: number;
    calm: boolean;
    volume: number;
    /** Who sits on this stool. */
    nameAt(seat: number): string;
  },
): Show {
  const { way, pixel, calm, volume, nameAt } = options;
  const listeners = new Set<() => void>();
  let hud: Hud | null = null;
  let latest: CrooksView | null = null;
  let shown: CrooksView | null = null;
  /**
   * When the gate opened, on the clock of this page. News takes a moment to get here, so the message that was the quickest is right:
   * with that the money never comes before the race is over.
   */
  let opened = Number.POSITIVE_INFINITY;
  let prices: (number | null)[] = [...NONE];
  let [asking, frame] = [0, 0];

  const track = createTrack(place, {
    ...{ look: lookOf(way, pixel), calm, volume },
    where: () => (performance.now() - opened) / 1000 / TICK,
    ticked() {
      asks();
      if (latest && latest !== shown && track.ended) see(latest);
      else tell();
    },
    told: () => tell(),
  });
  const { say } = track;

  function tell() {
    const { race, stage, clock, chances, poses, order, cop, first, said, ended } = track;
    if (!shown || !race) return;
    hud = {
      ...{ view: shown, stage, tick: max(0, floor(clock)), chances, prices: [...prices] },
      ...{ poses, order, cop, first, said, ended, length: race.course.length },
    };
    for (const each of listeners) each();
  }
  /** What every trick costs now. One in every picture: all six at once would be a hitch on a phone. */
  function asks() {
    if (way !== "tricks" || !shown?.ticket || shown.tricks <= 0 || !track.race) return;
    const seen = asSeen(track.race, max(0, floor(track.clock)));
    const [{ who, all, chips }, mine] = [shown, ++asking];
    const next = (lane: number) => {
      if (mine !== asking) return;
      prices[lane] = priceOf(seen, lane, who, all, leastOf(chips));
      if (lane + 1 < everybody.length) frame = requestAnimationFrame(() => next(lane + 1));
      else tell();
    };
    frame = requestAnimationFrame(() => next(0));
  }

  function begins(view: CrooksView, stage: Hud["stage"]) {
    const [first, before] = [shown === null, shown];
    shown = view;
    prices = [...NONE];
    track.begins(raceOf(view), {
      ...{ stage, own: view.who, first, fresh: before?.course !== view.course },
    });
    if (stage === "race") asks();
  }
  function see(view: CrooksView) {
    const before = latest;
    latest = view;
    const same = shown?.course === view.course;
    if (view.since !== null) {
      const at = performance.now() - view.since * 1000;
      opened = same && track.stage !== "bet" ? min(opened, at) : at;
    }
    if (shown && track.stage === "race" && !(same && view.phase === "race")) {
      // The machine is further. First the end of this one, with all the luck that is known now.
      if (same) track.goesOn(raceOf(view));
      if (!track.ended) return tell();
    }
    if (view.phase === "bet") {
      if (!same || track.stage !== "bet") begins(view, "bet");
      else {
        shown = view;
        track.own = view.who;
      }
    } else if (view.phase === "race") {
      if (!same || track.stage !== "race") begins(view, "race");
      else goesOn(view, before);
    } else if (!same || track.stage !== "home") begins(view, "home");
    else shown = view;
    tell();
  }
  /** More of the same race, and what somebody did in it. */
  function goesOn(view: CrooksView, before: CrooksView | null) {
    shown = view;
    const news = view.deeds.slice(before?.deeds.length ?? 0);
    if (view.luck !== before?.luck || news.length > 0) track.goesOn(raceOf(view));
    const mates = new Set(view.others.map((o) => o.seat));
    for (const [, lane, does, seat] of news) {
      // Whoever winds one up says who they bet on. That is part of it.
      const you = !mates.has(seat);
      const name = you ? "You" : nameAt(seat);
      const [winds, throws] = you ? ["wind", "throw"] : ["winds", "throws"];
      say(
        does === 1 ? `${name} ${winds} up ${crook(lane)}!` : `${name} ${throws} at ${crook(lane)}`,
        you ? 3 : 2,
      );
      if (does === 0) track.hit("slip", lane, 0.3, 0.7);
    }
    if (news.length > 0) asks();
    // Only what the machine really did is told: somebody can tap a moment too late.
    if (view.ticket && changed(before?.ticket ?? null, view.ticket)) {
      const { who, pays } = view.ticket;
      say(who === null ? `You take $${pays.toLocaleString("en")}` : `You jump to ${crook(who)}`, 3);
      if (who !== null) track.hit("gate", who, 0.5, 1.5);
      track.own = who;
    }
    for (const mate of view.others) {
      const was = before?.others.find((o) => o.seat === mate.seat);
      if (!was) continue;
      if (mate.took && !was.took) say(`${nameAt(mate.seat)} takes the money`, 1);
      else if (mate.jumps > was.jumps && mate.who !== null) {
        say(`${nameAt(mate.seat)} jumps to ${crook(mate.who)}`, 1);
        track.hit("gate", mate.who, 0.2, 1.5);
      }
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
    say(text) {
      say(text, 3);
      tell();
    },
    laneUnder: track.laneUnder,
    resize: (width, height) => track.resize(width, height, { top: ABOVE, bottom: 0 }),
    sound: track.sound,
    dispose() {
      asking++;
      cancelAnimationFrame(frame);
      listeners.clear();
      track.dispose();
    },
  };
}
const changed = (old: Ticket | null, now: Ticket): boolean =>
  old !== null && (old.who !== now.who || old.jumps !== now.jumps);
