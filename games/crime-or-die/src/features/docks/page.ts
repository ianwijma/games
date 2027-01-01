/**
 * The cranes on a page. Those of the others hang where the messages say. Their own one moves here first, and what hangs on it: the owner's
 * device hears that with every message, and says when somebody else has it.
 */
import type { Loose } from "../../play/loose";
import { mix, mixTurn, type Sample, Track } from "../../play/track";
import type { World } from "../../play/world";
import type { PageTown } from "../../room/pagetown";
import type { Near, NearCrane } from "../../room/wire/near";
import { Docks } from "./rules";
import type { Rig } from "./types";

/** Seconds that what they let go of from high up falls by itself here. */
const FALLS = 2.2;
/** How many messages in a row say that something is not on their hook, before that is true. 15 a second. */
const DOUBTS = 30;
/** A crane that another player works, at the moments that were heard. */
type CraneTrack = Track<Sample & NearCrane>;

export class DocksOnPage extends Docks {
  declare protected readonly town: PageTown;
  /** The cranes of the others, and for how many messages the town disagreed about what hangs on theirs. */
  readonly cranes = new Map<string, CraneTrack>();
  doubts = 0;
  /** What was on their hook or their forks after the last step. */
  had: Loose | null = null;
  /** The news about them, and what the town has on theirs: the number of a car, or 0. */
  hears(cranes: Near["cranes"], load: number, t: number) {
    const { machines } = this.town.me ?? {};
    for (const c of cranes) {
      if (c.mine) continue;
      // Somebody else was in it first.
      if (machines?.run?.machine.key === c.key) machines.stop();
      let track = this.cranes.get(c.key);
      if (!track) {
        track = new Track();
        this.cranes.set(c.key, track);
      }
      track.add({ ...c, t });
    }
    const { mine } = this.town.flow.works;
    for (const key of this.cranes.keys()) {
      if (cranes.some((c) => c.key === key && !c.mine)) continue;
      // Nobody works it any more. After a while it goes on by itself.
      this.cranes.delete(key);
      const own = mine.get(key);
      if (own && machines?.run?.machine.key !== key) mine.set(key, { ...own, left: t });
    }
    const held = machines?.holds;
    const id = held ? this.town.numberOf(held) : 0;
    this.doubts = held && (id === 0 || id !== load) ? this.doubts + 1 : 0;
    // It takes a moment to get there and back. After that somebody else has it, or it is not there at all.
    if (this.doubts < DOUBTS || !machines) return;
    this.doubts = 0;
    machines.holds = null;
  }
  forgets() {
    this.cranes.clear();
    this.doubts = 0;
  }
  /** What hung on it yesterday is nothing that they let go of. */
  overnight() {
    this.had = null;
  }
  /** Where the hooks of the others hang at a moment. */
  swings(now: number) {
    const { mine } = this.town.flow.works;
    for (const [key, track] of this.cranes) {
      const at = track.at(now);
      if (!at) continue;
      const { a, b } = at;
      const t = Math.min(at.part, 2);
      const hook = {
        turn: mixTurn(a.turn, b.turn, t),
        out: mix(a.out, b.out, t),
        high: mix(a.high, b.high, t),
        load: null,
      };
      mine.set(key, { hook, left: null });
    }
  }
  /** The crane they work themselves, and what they lifted: for the owner's device. */
  rig({ machines }: World): Rig | null {
    const { run, holds } = machines;
    if (!run && !holds) return null;
    const load = holds && {
      ref: this.town.refTo(holds),
      x: holds.x,
      y: holds.y,
      h: holds.h,
      dir: holds.dir % (Math.PI * 200),
      vx: holds.vx,
      vy: holds.vy,
    };
    if (!run) return { crane: "", turn: 0, out: 0, high: 0, x: 0, y: 0, load };
    const [x, y] = machines.spot();
    const { turn, out, high } = run.hook;
    return { crane: run.machine.key, turn: turn % (Math.PI * 200), out, high, x, y, load };
  }
  /** In a step: what hung on their hook or lay on their forks after the last one, and does not any more. */
  follows() {
    const holds = this.town.me?.machines.holds ?? null;
    // They let it go. It falls here at once, and in the town a moment later.
    if (this.had && this.had !== holds) this.town.goesAlone(this.had, FALLS);
    this.had = holds;
  }
}
