/**
 * What a race looks like between two ticks: where everybody is, who is falling and who gets up. A moment `at` is in ticks. It
 * needs the tick after it, and nothing further: so a page can show a race that is still being drawn. Pure.
 */
import { copAt, everybody, STEP } from "./course";
import { MANY } from "./crooks";
import type { Race } from "./race";
import type { Gear, Runner } from "./steps";

export interface Pose {
  /** How far they are, with a part of a cell. */
  cell: number;
  /** 0: they stand. 1: they lie on their nose. */
  down: number;
  gear: Gear;
  /** Cells in this tick. */
  pace: number;
  caught: boolean;
  /** So many ticks ago they came over the line, or -1. */
  home: number;
}

const { floor, max, min } = Math;
const ease = (t: number) => {
  const u = min(1, max(0, t));
  return u * u * (3 - 2 * u);
};
/** From this part of a tick on they go down, and up again. */
const [FALLS, RISES] = [0.55, 0.3];
/** Whoever is home runs on so far, in cells. */
const ON = 5;

export function poseAt(race: Race, who: number, at: number): Pose {
  const last = race.ticks.length - 1;
  const t = min(max(0, at), last);
  const k = min(floor(t), max(0, last - 1));
  const part = t - k;
  const from = race.ticks[k]?.[who] as Runner;
  const to = (race.ticks[k + 1]?.[who] ?? from) as Runner;
  const { length } = race.course;
  const [falls, lies] = [from.down === 0 && to.down > 0, from.down > 0];
  const down = falls
    ? ease((part - FALLS) / (1 - FALLS))
    : lies && to.down === 0
      ? 1 - ease((part - RISES) / (1 - RISES))
      : lies
        ? 1
        : 0;
  const home = race.happened.find((h) => h.what === "home" && h.who === who);
  if (home && at >= home.at) {
    const since = at - home.at;
    const cell = length + ON * (1 - (1 - min(1, (since * STEP) / (2 * ON))) ** 2);
    return {
      cell,
      down: 0,
      gear: 2,
      pace: since < 2.5 ? STEP * (1 - since / 2.5) : 0,
      caught: false,
      home: since,
    };
  }
  return {
    cell: from.cell + (to.cell - from.cell) * part,
    down,
    gear: from.gear,
    pace: to.cell - from.cell,
    caught: from.caught,
    home: -1,
  };
}
/** Where the cop is, when he left so many ticks later. Once the first one is away he runs on to those who are left. */
export const copPose = (race: Race, at: number, later = 0): number => {
  const cell = copAt(race.course, at - later);
  if (!race.first || at < race.first.at) return cell;
  // He is not there at once: he runs on from where he is now, and stops behind the last of them.
  const left = everybody.map((who) => poseAt(race, who, at)).filter((p) => !p.caught && p.home < 0);
  const last = min(race.course.length, ...left.map((p) => p.cell)) - 5;
  return max(cell, min(cell + (at - race.first.at) * STEP * 1.5, last));
};

/** How far the feet of this one went: every whole number is a foot that comes down. */
export const feetAt = (cell: number, who: number): number => (cell / STEP) * 1.3 + who * 0.37;

/** Who is in front, from first to last. Whoever is home was first. */
export function order(poses: readonly Pose[]): number[] {
  const value = (p: Pose) => (p.home >= 0 ? 1e6 + p.home : p.caught ? p.cell - 1e6 : p.cell);
  return Array.from({ length: MANY }, (_, who) => who).sort(
    (a, b) => value(poses[b] as Pose) - value(poses[a] as Pose),
  );
}

/** Which cell is in the middle of the picture: a bit behind the first of them, and at the end the car comes in sight. */
export function focusAt(poses: readonly Pose[], length: number): number {
  const cells = poses.filter((p) => !p.caught).map((p) => min(p.cell, length));
  const lead = max(0, ...cells);
  const next = cells.filter((c) => c < lead).sort((a, b) => b - a)[0] ?? lead;
  // With somebody alone in front it looks back a little, so the others stay in the picture.
  const middle = lead - min(9, (lead - next) * 0.45);
  const near = ease((lead - (length - 42)) / 42);
  return middle - 12 + 18 * near;
}
