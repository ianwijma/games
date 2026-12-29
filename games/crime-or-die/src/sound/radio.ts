/**
 * The radio of a car. It plays on whether somebody listens or not, by the clock that everybody in a room shares: two people in
 * one car who listen to the same station hear the same note.
 */
import type { SoundName } from "./bank";
import type { Hear } from "./mixer";
import { type Cue, STATIONS, scoreOf } from "./songs";

/** The loudspeaker, as far as a radio needs it. */
export interface Set {
  readonly now: number | null;
  /** How loud the radio is, from 0 to 1, and above how many hertz nothing is left of it. */
  tune(loud: number, dull: number): void;
  play(name: SoundName, how?: Hear): void;
  note(name: SoundName, at: number, lasts: number, how: Hear): (() => void) | null;
}
/** Seconds that notes are handed over before they sound, so a slow picture is never heard. */
const AHEAD = 0.7;
/** The clock may be off by so many seconds before it begins again on the right spot. */
const OFF = 0.12;

const scores = new Map<string, ReturnType<typeof scoreOf>>();
const scoreFor = (n: number) => {
  const station = STATIONS[n];
  if (!station) return null;
  let score = scores.get(station.id);
  if (!score) {
    score = scoreOf(station);
    scores.set(station.id, score);
  }
  return score;
};
/** The first note at or after this moment of the tune. */
export function nextCue(cues: readonly Cue[], at: number): number {
  let [lo, hi] = [0, cues.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((cues[mid] as Cue).at < at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export class Radio {
  /** Which station plays, or null. */
  private on: number | null = null;
  /** The clock of the sound at which the tune that plays now began, and the next note of it. */
  private zero = 0;
  private next = 0;
  private stops: { at: number; stop: () => void }[] = [];

  constructor(private readonly set: Set) {}

  /**
   * A few times a second. `station`: which one of `STATIONS`, or null when nobody listens. `clock`: seconds on the clock of the
   * room. `loud`: from 0 to 1, and `dull` when it comes through a wall or the windows of another car. `knob`: they have a radio
   * of their own, so it clicks when it goes to another station.
   */
  listen(station: number | null, clock: number, loud = 1, dull = 20000, knob = true) {
    const { set } = this;
    const { now } = set;
    if (now === null) {
      this.on = null;
      return;
    }
    const score = station === null ? null : scoreFor(station);
    if (!score || station === null) {
      if (this.on !== null) this.hush(now);
      this.on = null;
      return;
    }
    const at = ((clock % score.seconds) + score.seconds) % score.seconds;
    if (station !== this.on || this.isOff(now, at, score.seconds)) {
      // Turning the knob, and not getting in.
      if (knob && this.on !== null && station !== this.on) set.play("dial");
      this.hush(now);
      this.on = station;
      this.zero = now - at;
      this.next = nextCue(score.cues, at);
    }
    set.tune(loud, dull);
    this.hand(now, score);
  }
  private isOff(now: number, at: number, seconds: number): boolean {
    const off = Math.abs(now - this.zero - at) % seconds;
    return Math.min(off, seconds - off) > OFF;
  }
  /** Hands over all notes of the next moment. */
  private hand(now: number, { cues, seconds }: { cues: Cue[]; seconds: number }) {
    this.stops = this.stops.filter((s) => s.at > now - 5);
    for (let k = 0; k < cues.length; k++) {
      const cue = cues[this.next];
      if (!cue) {
        // And from the beginning.
        this.next = 0;
        this.zero += seconds;
        continue;
      }
      const at = this.zero + cue.at;
      if (at > now + AHEAD) return;
      this.next++;
      if (at < now) continue;
      const { plays, lasts, loud, side, rate } = cue;
      const stop = this.set.note(plays, at, lasts, { loud, side, rate });
      if (stop) this.stops.push({ at: at + lasts, stop });
    }
  }
  private hush(now: number) {
    this.set.tune(0, 20000);
    for (const { at, stop } of this.stops) if (at > now) stop();
    this.stops = [];
  }
}

/** The station that is on in a car when somebody gets in. One in seven has it off. */
export function stationOf(dice: number): number | null {
  const n = Math.floor(((dice * 7.31) % 1) * (STATIONS.length + 1));
  return n < STATIONS.length ? n : null;
}
