/**
 * The chips on the cloth: where each of them lies, and how it goes there and away again. Every movement is a function of
 * time, from `@games/cards`. Pure.
 */
import { lie, type Move, type Noise, type Pose, pushChip, type Spot, tossChip } from "@games/cards";
import { PLACES, type Places, SMALL } from "./cloth";
import type { Stake } from "./crew";

/** Thicker than real ones, or a small stack does not look like one from above. */
export const CHIP = { radius: 1.95, thick: 0.44 } as const;
/** Seconds between two chips of your hand, and of that of somebody else. */
const [EACH, THEIRS] = [0.045, 0.06] as const;
/** The others do not all begin at once: twenty of them take about two seconds. */
const startsAt = (seat: number) => ((seat * 7) % 20) * 0.1;

export interface Chip {
  id: string;
  seat: number;
  pose: Pose;
}
interface Lies {
  id: string;
  seat: number;
  spot: Spot;
}

/** Every chip of everybody, at its place. `me`: your seat, or -1. */
export function layChips(bets: readonly (readonly Stake[])[], me: number): Lies[] {
  const all: Lies[] = [];
  /** How high every place of a field is by now: a crowd stands on each other. */
  const high = new Map<string, number>();
  const taken = new Map<number, number>();
  for (const [seat, stakes] of bets.entries()) {
    for (const [field, chips] of stakes) {
      const places = PLACES[field] as Places;
      const own = seat === me;
      const nth = taken.get(field) ?? 0;
      if (!own) taken.set(field, nth + 1);
      const which = own ? -1 : nth % places.others.length;
      const at = own ? places.own : (places.others[which] as { x: number; z: number });
      const size = own ? 1 : SMALL;
      const key = `${field}.${which}`;
      const from = high.get(key) ?? 0;
      high.set(key, from + chips * CHIP.thick * size);
      for (let k = 0; k < chips; k++) {
        // No two lie exactly on each other.
        const off = Math.sin(k * 2.4 + seat + field) * 0.09;
        all.push({
          ...{ id: `${seat}.${field}.${k}`, seat },
          spot: {
            ...{ x: at.x + off, z: at.z - off, y: from + k * CHIP.thick * size, size },
            turn: Math.sin(k * 7.1 + seat * 3 + field) * 3,
          },
        });
      }
    }
  }
  return all;
}

/** Where the chips of somebody come from and go to: yours from your edge of the table, theirs from all around. */
export function handOf(seat: number, me: number): Spot {
  if (seat === me) return { x: 6, z: 66, y: 4 };
  const side = seat % 2 === 0 ? -1 : 1;
  return { x: side * 46, z: -40 + ((seat * 17) % 84), y: 5, size: SMALL };
}
/** Where the chips go that are lost: to the wheel. */
const AWAY = { x: 0, z: -72 } as const;

interface Goes {
  seat: number;
  move: Move;
  from: number;
  /** It goes away, and then it is not there any more. */
  leaves: boolean;
}

export function createChips(me: number) {
  const all = new Map<string, Goes>();
  const same = (a: Spot, b: Spot) =>
    Math.abs(a.x - b.x) + Math.abs(a.z - b.z) + Math.abs((a.y ?? 0) - (b.y ?? 0)) < 0.01;
  const poseOf = ({ move, from }: Goes, now: number): Pose =>
    now < from ? move.at(0) : now - from >= move.lasts ? lie(move.ends) : move.at(now - from);
  const spotAt = (goes: Goes, now: number): Spot => {
    const { x, y, z, turn, size } = poseOf(goes, now);
    return { x, y, z, turn, size };
  };
  const still = (spot: Spot): Move => ({
    ...{ lasts: 0, there: 0, ends: spot, hits: [], at: () => lie(spot) },
  });
  return {
    /** They lie there: after a reload, or for who wants no movement. */
    rest(bets: readonly (readonly Stake[])[], now: number) {
      all.clear();
      for (const { id, seat, spot } of layChips(bets, me)) {
        all.set(id, { seat, move: still(spot), from: now, leaves: false });
      }
    },
    /** What is new comes out of a hand, and what is gone goes back into it. */
    next(bets: readonly (readonly Stake[])[], now: number) {
      const want = new Map(layChips(bets, me).map((chip) => [chip.id, chip]));
      for (const [id, goes] of all) {
        if (want.has(id) || goes.leaves) continue;
        const from = spotAt(goes, now);
        const move = tossChip({ from, to: { ...handOf(goes.seat, me) }, seconds: 0.26 });
        all.set(id, { ...goes, move: { ...move, hits: [] }, from: now, leaves: true });
      }
      const fresh = [...want.values()].filter(({ id }) => all.get(id)?.leaves !== false);
      const late = new Map<number, number>();
      for (const { id, seat, spot } of fresh) {
        const n = late.get(seat) ?? 0;
        late.set(seat, n + 1);
        const own = seat === me;
        const from = handOf(seat, me);
        const wait = own ? n * EACH : startsAt(seat) + n * THEIRS;
        const move = tossChip({ from, to: spot, row: own ? (spot.y ?? 0) / CHIP.thick : 0 });
        all.set(id, { seat, move, from: now + wait, leaves: false });
      }
      for (const { id, spot } of want.values()) {
        const goes = all.get(id);
        if (!goes || same(goes.move.ends, spot)) continue;
        const move = pushChip(spotAt(goes, now), spot, 1, 0.2);
        all.set(id, { ...goes, move, from: now });
      }
    },
    /** The ball lies still: what is lost goes to the wheel, and what has won to who won it. */
    settle(won: (field: number) => boolean, now: number) {
      let lost = 0;
      for (const [id, goes] of all) {
        const [seat = 0, field = 0, k = 0] = id.split(".").map(Number);
        const from = spotAt(goes, now);
        if (won(field)) {
          const to = { ...handOf(seat, me), y: k * CHIP.thick };
          const move = pushChip(from, to, k, 0.55);
          all.set(id, { ...goes, move, from: now + 1.5, leaves: true });
        } else {
          const to = { ...from, ...AWAY, x: from.x * 0.3 };
          const move = pushChip(from, to, k, 0.7);
          // One slide is heard for all of them together.
          const hits = lost++ === 0 ? move.hits : [];
          all.set(id, { ...goes, move: { ...move, hits }, from: now + 0.25, leaves: true });
        }
      }
    },
    at(now: number): Chip[] {
      const chips: Chip[] = [];
      for (const [id, goes] of all) {
        // Not in the hand yet, or gone.
        if (now < goes.from && goes.move.lasts > 0 && !goes.leaves) continue;
        if (goes.leaves && now - goes.from >= goes.move.lasts) all.delete(id);
        else chips.push({ id, seat: goes.seat, pose: poseOf(goes, now) });
      }
      return chips;
    },
    /** What is heard between two moments. */
    heard(before: number, now: number) {
      const out: { what: Noise; loud: number; x: number; pitch?: number }[] = [];
      for (const goes of all.values()) {
        for (const { what, after, loud, pitch } of goes.move.hits) {
          const at = goes.from + after;
          if (at <= before || at > now) continue;
          const much = goes.seat === me ? loud : loud * 0.4;
          out.push({
            what,
            loud: much,
            x: goes.move.ends.x,
            ...(pitch !== undefined && { pitch }),
          });
        }
      }
      return out;
    },
  };
}
export type Chips = ReturnType<typeof createChips>;
