/**
 * The chips on the cloth of a dice table: how each goes there and away again. Where they lie is up to the game. Every movement is
 * a function of time, from `@games/cards`. Pure.
 */
import {
  lie,
  type Move,
  type Noise,
  type Pose,
  pushChip,
  still,
  tossChip,
  type Spot as Where,
} from "@games/cards";
import { type DiceTable, TABLE } from "../dice/throw";

/** A chip is flat, so the dice roll over it. In centimetres. */
export const CHIP = { radius: 1, thick: 0.16 } as const;
export interface Spot {
  x: number;
  /** Chips that lie over each other are a bit higher every time. */
  y: number;
  z: number;
  size: number;
}
/** What lies on the table. A chip keeps its name as long as it stays there. */
export interface Chip {
  id: string;
  seat: number;
  spot: Spot;
}

/** Where the chips of somebody come from and go to: yours from your side, theirs from all around. */
function handOf(seat: number, own: number, { wide, deep }: DiceTable): Where {
  if (seat === own) return { x: 0, z: deep + 3, y: 3, size: 1.3 };
  const x = seat % 2 === 0 ? -wide - 3 : wide + 3;
  return { x, z: 6 - deep + ((seat * 17) % (2 * deep - 11)), y: 3.6, size: 0.66 };
}
/** The others do not all begin at once: twenty of them take a second. */
const startsAt = (seat: number) => ((seat * 7) % 20) * 0.05;

interface Goes {
  seat: number;
  move: Move;
  from: number;
  /** It goes away, and then it is not there any more. */
  leaves: boolean;
}
export function createChips(own: number, table: DiceTable = TABLE) {
  const all = new Map<string, Goes>();
  /** Where chips go that are lost: over the back wall. */
  const lostAt: Where = { x: 0, z: -table.deep - 2, y: 5 };
  const poseOf = ({ move, from }: Goes, now: number): Pose =>
    now < from ? move.at(0) : now - from >= move.lasts ? lie(move.ends) : move.at(now - from);
  const whereNow = (goes: Goes, now: number): Where => {
    const { x, y, z, turn, size } = poseOf(goes, now);
    return { x, y, z, turn, size };
  };
  const same = (a: Where, b: Where) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 0.01;
  return {
    /** They lie there: after a reload, or for who wants no movement. */
    rest(chips: readonly Chip[], now: number) {
      all.clear();
      for (const { id, seat, spot } of chips) {
        all.set(id, { seat, move: still(spot), from: now, leaves: false });
      }
    },
    /** What is new comes out of a hand. What is gone goes to who it belongs to, or it is lost. */
    next(chips: readonly Chip[], lost: (id: string) => boolean, now: number) {
      const want = new Map(chips.map((chip) => [chip.id, chip]));
      let gone = 0;
      for (const [id, goes] of all) {
        if (want.has(id) || goes.leaves) continue;
        const from = whereNow(goes, now);
        const away = lost(id);
        const to = away ? lostAt : handOf(goes.seat, own, table);
        const move = pushChip(from, to, 0, away ? 0.6 : 0.45);
        // One slide is heard for all of them together.
        const hits = gone++ === 0 ? move.hits : [];
        const wait = away ? 0.1 : 0.35;
        all.set(id, { ...goes, move: { ...move, hits }, from: now + wait, leaves: true });
      }
      for (const { id, seat, spot } of chips) {
        const goes = all.get(id);
        if (!goes || goes.leaves) {
          // One that was on its way back turns around.
          const from = goes ? whereNow(goes, now) : handOf(seat, own, table);
          const move = tossChip({ from, to: spot });
          const wait = seat === own || goes ? 0 : startsAt(seat);
          all.set(id, { seat, move, from: now + wait, leaves: false });
        } else if (!same(goes.move.ends, spot)) {
          const move = pushChip(whereNow(goes, now), spot, 1, 0.2);
          all.set(id, { ...goes, move, from: now });
        }
      }
    },
    at(now: number): { id: string; seat: number; pose: Pose }[] {
      const out: { id: string; seat: number; pose: Pose }[] = [];
      for (const [id, goes] of all) {
        // Not in the hand yet, or gone.
        if (now < goes.from && goes.move.lasts > 0 && !goes.leaves) continue;
        if (goes.leaves && now - goes.from >= goes.move.lasts) all.delete(id);
        else out.push({ id, seat: goes.seat, pose: poseOf(goes, now) });
      }
      return out;
    },
    /** What is heard between two moments. */
    heard(before: number, now: number) {
      const out: { what: Noise; loud: number; x: number; pitch?: number }[] = [];
      for (const { move, from, seat } of all.values()) {
        for (const { what, after, loud, pitch } of move.hits) {
          if (from + after <= before || from + after > now) continue;
          const much = seat === own ? loud : loud * 0.4;
          const own_ = { what, loud: much, x: move.ends.x };
          out.push(pitch === undefined ? own_ : { ...own_, pitch });
        }
      }
      return out;
    },
  };
}
