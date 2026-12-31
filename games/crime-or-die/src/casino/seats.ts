/**
 * Where somebody can sit down to play: the stools before the machines of a casino or an arcade, exactly where
 * `draw/gamethings.ts` draws them. Pure.
 */
import type { ThingName } from "../shops/kind";
import type { Room } from "../shops/room";
import type { Placed, Stand } from "../shops/spots";
import type { TableView } from "./table";

export type GameName = TableView["game"];
/** A machine or a table, with its stools. */
export interface Place {
  /** Its number among all that stands in the room, the same on every device. */
  n: number;
  thing: Placed;
  game: GameName;
  /** What it says on the button. */
  label: string;
  stools: Stand[];
  /** There are no stools: they stand at it. */
  stands: boolean;
}

/** From the middle of the thing: metres along it, and away from who works behind it. And which way they look. */
type Stool = readonly [along: number, off: number, da: number, db: number];
const BEFORE: readonly Stool[] = [[0, -0.42, 0, 1]];
/** So many in a circle, `r` metres from the middle, the first one at so many radians. */
const round = (count: number, r: number, from = 0): Stool[] =>
  Array.from({ length: count }, (_, k): Stool => {
    const t = (k / count) * Math.PI * 2 + from;
    return [Math.cos(t) * r, Math.sin(t) * r, -Math.cos(t), -Math.sin(t)];
  });
/** Five on the round side of half a table, as `half` in `draw/gamethings.ts`. They look at the dealer. */
const HALF: readonly Stool[] = Array.from({ length: 5 }, (_, k): Stool => {
  const t = Math.PI * (0.14 + k * 0.18);
  const [along, off] = [-Math.cos(t) * 1.02, -Math.sin(t) * 0.86 - 0.02];
  const far = Math.hypot(along, off - 0.3);
  return [along, off, -along / far, (0.3 - off) / far];
});
/** Next to each other along the front, so many metres before its middle. */
const row = (at: readonly number[], off: number): Stool[] =>
  at.map((along): Stool => [along, off, 0, 1]);
interface Kind {
  game: GameName;
  label: string;
  stools: readonly Stool[];
  stands?: boolean;
}
const GAMES: Partial<Record<ThingName, Kind>> = {
  bandit: { game: "slots", label: "Slot machine", stools: BEFORE },
  slot: { game: "slots", label: "Slot machine", stools: BEFORE },
  slotring: { game: "slots", label: "Slot machine", stools: round(6, 1.68) },
  blackjack: { game: "blackjack", label: "Blackjack", stools: HALF },
  roulette: { game: "roulette", label: "Roulette", stools: row([-1.05, -0.5, 0.05, 0.6], -0.78) },
  robotroulette: { game: "roulette", label: "Roulette", stools: round(8, 1.32, 0.2) },
  baccarat: { game: "baccarat", label: "Baccarat", stools: row([-1.4, -0.7, 0, 0.7, 1.4], -0.72) },
  moneywheel: {
    ...{ game: "moneywheel", label: "Money wheel", stands: true },
    stools: row([-0.75, -0.25, 0.25, 0.75], -1.05),
  },
  sicbo: {
    ...{ game: "dice", label: "Three dice", stands: true },
    stools: row([-0.9, -0.3, 0.3, 0.9], -0.95),
  },
  craps: {
    ...{ game: "craps", label: "Two dice", stands: true },
    stools: row([-1.5, -0.9, -0.3, 0.3, 0.9, 1.5], -1.1),
  },
  horserace: {
    ...{ game: "race", label: "Tin Crooks" },
    stools: row([-2, -1.2, -0.4, 0.4, 1.2, 2], -1),
  },
  poker: {
    ...{ game: "poker", label: "Fast poker" },
    stools: [
      ...row([-0.7, 0, 0.7], -0.78),
      ...[-0.7, 0.7].map((along): Stool => [along, 0.78, 0, -1]),
      ...[-1.35, 1.35].map((along): Stool => [along, 0, -Math.sign(along), 0]),
    ],
  },
  // In an arcade everybody stands.
  derby: { game: "race", label: "Tin Crooks", stands: true, stools: row([-0.5, 0.5], -0.76) },
  claw: { game: "claw", label: "Claw machine", stands: true, stools: row([0], -0.76) },
  claws: { game: "claw", label: "Claw machine", stands: true, stools: row([-0.5, 0.5], -0.76) },
  evidence: { game: "claw", label: "Evidence locker", stands: true, stools: row([0], -0.76) },
  giantclaw: { game: "claw", label: "Giant claw", stands: true, stools: row([0], -1.52) },
  pusher: { game: "pusher", label: "Coin pusher", stands: true, stools: row([0], -0.72) },
  roundpusher: { game: "pusher", label: "Coin pusher", stands: true, stools: round(6, 1.28) },
  pennycarousel: { game: "pusher", label: "Coin pusher", stands: true, stools: round(12, 2.18) },
  arcadegame: { game: "brakes", label: "No Brakes", stands: true, stools: row([0], -0.76) },
  racer: { game: "brakes", label: "No Brakes", stools: row([0], -0.6) },
  racers: { game: "brakes", label: "No Brakes", stools: row([-1.5, -0.5, 0.5, 1.5], -0.55) },
  moto: { game: "brakes", label: "No Brakes", stools: row([0], -0.5) },
  hammer: { game: "bonk", label: "Bonk a Cop", stands: true, stools: row([0], -0.72) },
  lightgun: { game: "cans", label: "Uncanny", stands: true, stools: row([0], -0.78) },
  gunbooth: { game: "cans", label: "Uncanny", stands: true, stools: row([-0.45, 0.45], -1.45) },
};
const TURNS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

const known = new WeakMap<Room, Place[]>();
/** Everything in a room that somebody can play at. */
export function placesOf(room: Room): Place[] {
  const old = known.get(room);
  if (old) return old;
  const all = room.things.flatMap((thing, n): Place[] => {
    const own = GAMES[thing.thing];
    if (!own) return [];
    const [da, db] = TURNS[thing.turn];
    const [a, b] = [(thing.a0 + thing.a1) / 2, (thing.b0 + thing.b1) / 2];
    // As the drawing turns it: see `thing` in `draw/room.ts`.
    const stools = own.stools.map(([along, off, wa, wb]): Stand => {
      return {
        ...{ a: a + along * da - off * db, b: b + along * db + off * da },
        ...{ da: wa * da - wb * db, db: wa * db + wb * da },
      };
    });
    const { game, label, stands = false } = own;
    return [{ n, thing, game, label, stools, stands }];
  });
  known.set(room, all);
  return all;
}
/** At these somebody works, and how far behind the edge of their table they stand: see `casinoFloor`. */
const DEALT: Partial<Record<ThingName, number>> = {
  ...{ blackjack: 0.35, roulette: 0.35, baccarat: 0.35, craps: 0.35, sicbo: 0.35, poker: -0.05 },
};
const dealt = new WeakMap<Room, { place: Place; a: number; b: number }[]>();
/** Where the dealer of every table stands. */
export function dealersOf(room: Room): { place: Place; a: number; b: number }[] {
  const old = dealt.get(room);
  if (old) return old;
  const all = placesOf(room).flatMap((place) => {
    const { thing } = place;
    const more = DEALT[thing.thing];
    if (more === undefined) return [];
    const [da, db] = TURNS[thing.turn];
    const [a, b] = [(thing.a0 + thing.a1) / 2, (thing.b0 + thing.b1) / 2];
    const deep = thing.turn % 2 === 0 ? thing.b1 - thing.b0 : thing.a1 - thing.a0;
    const off = deep / 2 + more;
    return [{ place, a: a - off * db, b: b + off * da }];
  });
  dealt.set(room, all);
  return all;
}
/** Metres beside a stool that somebody stands who gets up: away from what they looked at. */
const OFF = 0.62;
export const besideStool = (s: Stand) => ({ a: s.a - s.da * OFF, b: s.b - s.db * OFF });
