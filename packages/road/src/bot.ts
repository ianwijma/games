/**
 * Somebody who drives by themselves: to check that there is always a way through, and to show the game
 * before you touch it. It sees every row that is on the road, and never slips.
 */
import { KINDS, LANES, laneAt, STREAM } from "./course";
import { type Drive, MINE, tap } from "./drive";

/** Lanes that are taken in each row ahead, the nearest first, and where that row begins and ends. */
function rowsAhead(drive: Drive) {
  const rows = new Map<number, { from: number; till: number; taken: Set<number> }>();
  for (const v of drive.traffic) {
    if (v.passed) continue;
    const row = rows.get(v.row) ?? { from: 1e9, till: 0, taken: new Set<number>() };
    const half = (KINDS[v.kind].long + MINE.long) / 2;
    row.from = Math.min(row.from, v.at - half);
    row.till = Math.max(row.till, v.at + half);
    row.taken.add(v.lane).add(v.to);
    rows.set(v.row, row);
  }
  return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => row);
}

const between = (taken: ReadonlySet<number>, from: number, to: number) =>
  [...taken].some((lane) => lane > Math.min(from, to) && lane < Math.max(from, to));

const NEVER = 1e6;
/** Seconds for each lane that it crosses and once more to get going, and what less time than that costs. */
const [CROSS, TIGHT] = [0.1, 1e4] as const;
/** The lanes to be in for the next rows, with as little crossing as possible. The first is for now. */
export function wayThrough(drive: Drive): number[] {
  const now = laneAt(drive.x);
  const rows = rowsAhead(drive).slice(0, 9);
  const lanes = Array.from({ length: LANES }, (_, lane) => lane);
  // From the back: what it costs to go on from each lane, and which one comes then.
  const after: { cost: number; to: number }[][] = [lanes.map((to) => ({ cost: 0, to }))];
  for (const [k, row] of [...rows.entries()].reverse()) {
    const on = after[0] as { cost: number; to: number }[];
    const time = (row.from - (rows[k - 1]?.till ?? drive.u)) / (drive.speed - STREAM);
    after.unshift(
      lanes.map((from) => {
        let best = { cost: NEVER, to: from };
        for (const to of lanes) {
          // Beside a row you never cross a lane with something in it.
          if (row.taken.has(to) || (row.from < drive.u && between(row.taken, from, to))) continue;
          // Later costs a bit more, so it goes as soon as there is room.
          const cross = Math.abs(to - from);
          const beside = k === 0 && row.from < drive.u;
          // When it has to be somewhere: the later the better, by then it may look different.
          const tight = cross > 0 && !beside && time < CROSS * (cross + 1);
          const risk = tight ? TIGHT * (rows.length - k) : 0;
          const cost = (on[to]?.cost ?? NEVER) * 1.02 + cross ** 2 + risk;
          if (cost < best.cost) best = { cost, to };
        }
        return best;
      }),
    );
  }
  const way: number[] = [];
  for (let k = 0, lane = now; k < rows.length; k++) {
    lane = after[k]?.[lane]?.to ?? lane;
    way.push(lane);
  }
  return way.length > 0 ? way : [now];
}

/** Hands on the wheel, for one moment. `late`: it only goes when so many seconds are left for each lane. */
export function drives(drive: Drive, late = 99) {
  const now = laneAt(drive.x);
  let to = wayThrough(drive)[0] as number;
  if (late < 99) {
    const from = rowsAhead(drive)[0]?.from ?? 1e9;
    const left = (from - drive.u) / (drive.speed - STREAM);
    if (left > late * Math.max(1, Math.abs(to - now))) to = now;
  }
  if (to !== drive.lane) tap(drive, to > drive.lane ? 1 : -1);
}
