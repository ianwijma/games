/**
 * Where somebody can sit down to play: the stools before the machines of a casino or an arcade, exactly where
 * `draw/gamethings.ts` draws them. At which things a game is played, and with which stools, it says itself in `games/`. Pure.
 */
import type { ThingName } from "../shops/kind";
import type { Room } from "../shops/room";
import type { Placed, Stand } from "../shops/spots";
import type { GameDef, PlayedAt } from "./gamedef";
import { GAMES, type GameName } from "./games";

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

/** Of everything in a room that somebody can play at: which game that is. Made once, out of the list. */
const PLAYED = new Map(
  (Object.keys(GAMES) as GameName[]).flatMap((game) => {
    const { label, at }: GameDef<never> = GAMES[game];
    const all = Object.entries(at) as [ThingName, PlayedAt][];
    return all.map(([thing, own]) => [thing, { game, label, ...own }] as const);
  }),
);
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
    const own = PLAYED.get(thing.thing);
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
const dealt = new WeakMap<Room, { place: Place; a: number; b: number }[]>();
/** Where the dealer of every table stands. */
export function dealersOf(room: Room): { place: Place; a: number; b: number }[] {
  const old = dealt.get(room);
  if (old) return old;
  const all = placesOf(room).flatMap((place) => {
    const { thing } = place;
    const more = PLAYED.get(thing.thing)?.dealer;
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
