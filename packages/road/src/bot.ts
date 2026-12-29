/**
 * Somebody who drives by themselves: to check that there is always a way through, and to show the game
 * before you touch it. It sees every row that is on the road, and never slips.
 */
import { KINDS, LANES, laneAt, STREAM } from "./course";
import { type Drive, MINE, tap } from "./drive";

/** Lanes that are taken in each row ahead, the nearest first, and where that row begins. */
function rowsAhead(drive: Drive) {
  const rows = new Map<number, { from: number; taken: Set<number> }>();
  for (const v of drive.traffic) {
    if (v.passed) continue;
    const row = rows.get(v.row) ?? { from: 1e9, taken: new Set<number>() };
    row.from = Math.min(row.from, v.at - (KINDS[v.kind].long + MINE.long) / 2);
    row.taken.add(v.lane).add(v.to);
    rows.set(v.row, row);
  }
  return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => row);
}

const NEVER = 1e6;
/** The lanes to be in for the next rows, with as little crossing as possible. The first is for now. */
export function wayThrough(drive: Drive): number[] {
  const now = laneAt(drive.x);
  const rows = rowsAhead(drive).slice(0, 9);
  const lanes = Array.from({ length: LANES }, (_, lane) => lane);
  // From the back: what it costs to go on from each lane, and which one comes then.
  const after: { cost: number; to: number }[][] = [lanes.map((to) => ({ cost: 0, to }))];
  for (const row of [...rows].reverse()) {
    const on = after[0] as { cost: number; to: number }[];
    after.unshift(
      lanes.map((from) => {
        let best = { cost: NEVER, to: from };
        for (const to of lanes) {
          // Beside a row you stay where you are.
          if (row.taken.has(to) || (row.from < drive.u && to !== from)) continue;
          const cost = (on[to]?.cost ?? NEVER) + (to - from) ** 2;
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
