/**
 * Plays the scenes that are too long for a pull request: the evening, and the bots. All fingerprints of the evening together are 500 MB
 * and more, so nobody keeps those. Of every second there is one short number, and one of them in full for who asks. Both sides play
 * exactly the same until the first number that differs, so that one fingerprint has the field that is to blame: see
 * play-long.mjs.
 */
import { type Break, issueOf, sees, wrongIn, wrongInSave } from "./always";
import { BOTS } from "./bots";
import * as door from "./door";
import { EVENING } from "./evening";
import { type Door, type Scene, Stage, strict } from "./kit";
import { type Plain, short } from "./snap";

export interface Long extends Omit<Scene, "play"> {
  /**
   * At every `yield` there is a pause in which JavaScript cleans up. The game has a `WeakRef` to everything that moves, and in one go
   * all of those stay in memory.
   */
  play(on: Stage, door: Door): Generator<void, void>;
}
export interface Told extends Break {
  /** When it was so for the first time, in seconds of the game, and in how many fingerprints. */
  second: number;
  times: number;
  /** It was there before, and has this issue. */
  issue?: number;
}
/** A long scene that was played. */
export interface Reel {
  scene: string;
  /** One short number for every fingerprint, with its step. */
  marks: (readonly [step: number, mark: string])[];
  /** What is always so, and was not. */
  breaks: Told[];
  /** The fingerprint that somebody asked for, in full. */
  print?: Plain;
  failed?: string;
  /** What it asked of the door, and is not there. */
  lacks?: string;
}

/** Every long scene, by hand. They are not in `ALL`: a pull request does not play them. */
export const LONGS: readonly Long[] = [EVENING, ...BOTS];

/** The names in every thing by the alphabet: the order in which they were written says nothing. That of a list does. */
function sorted(v: Plain): Plain {
  if (typeof v !== "object" || v === null) return v;
  if (Array.isArray(v)) return v.map(sorted);
  const names = Object.keys(v).sort();
  return Object.fromEntries(names.map((k) => [k, sorted(v[k] as Plain)]));
}
export const markOf = (print: Plain): string => short(JSON.stringify(sorted(print)));

/** Counts the same break in many fingerprints as one. */
export function counter() {
  const known = new Map<string, Told>();
  return {
    add(breaks: readonly Break[], step: number) {
      for (const b of breaks) {
        const key = `${b.rule}: ${b.where}`;
        const old = known.get(key);
        const issue = issueOf(b);
        // What it is now can be new, although this place was known.
        if (old && old.issue === issue) old.times++;
        else if (!old || issue === undefined) {
          known.set(key, { ...b, second: step / 60, times: 1, ...(issue && { issue }) });
        }
      }
    },
    all: () => [...known.values()],
  };
}

/** In how many fingerprints there is one save that has to come back the same: that takes a whole new town. */
const SAVES = 30;
const pause = () => new Promise<void>((done) => setImmediate(done));

/**
 * `asks`: only until this fingerprint, the first one is 0, and that one in full. `through`: only for tests, that want a door with
 * something missing. `looks`: whether anybody looks at what is always so. The scene has to play the same without that. `saves`: in how
 * many fingerprints there is one save, for a test that is shorter than that.
 */
export async function playLong(
  { play, ...scene }: Long,
  {
    asks,
    looks = true,
    saves = SAVES,
    through = door,
  }: { asks?: number; looks?: boolean; saves?: number; through?: object } = {},
): Promise<Reel> {
  const own = strict(through);
  const reel: Reel = { scene: scene.name, marks: [], breaks: [] };
  const count = counter();
  const isOver = () => asks !== undefined && reel.marks.length > asks;
  try {
    await pause();
    const on = new Stage({ ...scene, play() {} }, own);
    const look = (text: string) => {
      if (isOver()) return;
      const print = JSON.parse(text) as { step: number } & Plain;
      const k = reel.marks.length;
      reel.marks.push([print.step, markOf(print)]);
      if (k === asks) reel.print = print;
      // It only wants that one, and the rules were looked at before.
      if (asks !== undefined || !looks) return;
      count.add(wrongIn({ on, door: own, print }), print.step);
      if (k % saves === saves - 1) count.add(wrongInSave({ on, door: own }), print.step);
    };
    sees(on, look, false);
    for (const _ of play(on, own)) {
      if (isOver()) break;
      await pause();
    }
    on.ends();
  } catch (e) {
    reel.failed = e instanceof Error ? e.message : String(e);
    const { what } = e as { what?: unknown };
    if (typeof what === "string") reel.lacks = what;
  }
  reel.breaks = count.all();
  return reel;
}
