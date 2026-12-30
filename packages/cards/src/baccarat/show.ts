/**
 * What lies on the table, and how it gets there. A game says what there is to see now (`Scene`), and this lets every
 * card and chip go from where it lay to where it has to be. It knows no rules and has no clock. Pure.
 */
import { HIDDEN } from "../cards";
import { shiftCard, slideCard, slideTime, sweepCard, turnCard } from "../motion/card";
import { CHIP, chipsFor, pushChip, tossChip, VALUES } from "../motion/chip";
import { type Move, PI, type Pose, type Spot, still } from "../motion/move";
import { createThings, endOf, type HeardAt, type Piece, type Thing } from "../motion/things";

/** A card that lies on another one is so much higher. At the same height the picture flickers between the two. */
export const HIGHER = 0.14;

export interface CardLies {
  /** Every card of an evening has a name of its own. */
  id: string;
  /** `HIDDEN`: it lies face down. */
  card: number;
  at: Spot;
  /** How long it takes to turn it over, from 0 to 1. Only ever from what everybody can see, or waiting tells it. */
  tense?: number;
  /** Seconds before it is turned over: when more than one of them opens, each has its own moment. */
  waits?: number;
}
export interface PileLies {
  id: string;
  /** Dollars. */
  much: number;
  at: Spot;
  /** Where new chips come from. */
  from: Spot;
}
export interface Scene {
  cards: readonly CardLies[];
  piles: readonly PileLies[];
  /** Where piles go that are not there any more, by their name. Else they go to the house. */
  goes?: Readonly<Record<string, Spot>>;
}

export interface TableShow {
  /** It lies there already: after a reload, and for who wants no movement. */
  rest(scene: Scene, now: number): void;
  /** From what lies there to this. Gives when it is all there. */
  next(scene: Scene, now: number): number;
  /** Somebody has this card in their hand, so it does not lie on the table. */
  lift(id: string): void;
  /** It is back, and lies where the last scene has it. */
  lay(id: string, now: number): void;
  isLifted(id: string): boolean;
  /** When this card lies on the table. Null: it is not there. */
  thereAt(id: string): number | null;
  at(now: number): Piece<"card" | "chip">[];
  heard(from: number, to: number): HeardAt[];
}

/** Seconds between two cards, between two chips, and between two that are taken away. */
export const PACE = { card: 0.17, chip: 0.05, sweep: 0.035, turn: 0.42, tense: 1.3 } as const;
const SHOE: Spot = { x: 17, z: -22, turn: -0.4 };
const AWAY: Spot = { x: -20, z: -26 };
const HOUSE: Spot = { x: 0, z: -40 };
/** More chips than this in one pile fall over. */
const MOST = 14;

/** Face down it lies half turned round, because it comes over that way: see `turnCard`. */
const closed = (at: Spot): Spot => ({ ...at, turn: (at.turn ?? 0) - PI, faceDown: true });
const spotOf = ({ card, at }: Pick<CardLies, "card" | "at">): Spot =>
  card === HIDDEN ? closed(at) : at;
const same = (a: Spot, b: Spot) =>
  a.x === b.x && a.z === b.z && (a.y ?? 0) === (b.y ?? 0) && (a.size ?? 1) === (b.size ?? 1);

/** `values`: which chips there are at this table, the biggest first. */
export function createTableShow(values: readonly number[] = VALUES): TableShow {
  const things = createThings<"card" | "chip">();
  type Own = Thing<"card" | "chip">;
  const cards = new Map<string, { thing: Own; lies: CardLies; there: number }>();
  const piles = new Map<string, { chips: Own[]; lies: PileLies }>();
  const lifted = new Set<string>();
  const go = (thing: Own, at: number, move: Move) => thing.track.push({ at, move });

  function stack(
    pile: PileLies,
    chips: readonly number[],
    under: number,
    now: number,
    flies: boolean,
  ) {
    return chips.map((value, k) => {
      const level = under + k;
      const spot: Spot = {
        ...{ x: pile.at.x, z: pile.at.z, y: level * CHIP.thick * (pile.at.size ?? 1) },
        ...{ turn: level * 1.3, size: pile.at.size ?? 1 },
      };
      if (!flies) return things.add("chip", value, now, still(spot));
      const from = { ...pile.from, y: 2, size: spot.size ?? 1 };
      return things.add("chip", value, now + k * PACE.chip, tossChip({ from, to: spot, row: k }));
    });
  }
  /** Chips for this much, and never so many that they fall over. */
  const chipsOf = (much: number) => chipsFor(much, MOST, values);

  function goesAway(id: string, to: Spot, now: number) {
    const pile = piles.get(id);
    if (!pile) return;
    for (const [k, chip] of pile.chips.entries()) {
      const end = endOf(chip);
      go(chip, now, pushChip(end, { ...end, x: to.x, z: to.z }, k, 0.42));
      chip.gone = now + 0.46;
    }
    piles.delete(id);
  }
  function pilesTo({ piles: all, goes = {} }: Scene, now: number): number {
    let until = now;
    for (const id of [...piles.keys()]) {
      if (all.some((p) => p.id === id)) continue;
      goesAway(id, goes[id] ?? HOUSE, now);
      until = now + 0.46;
    }
    for (const pile of all) {
      const old = piles.get(pile.id);
      const more = pile.much - (old?.lies.much ?? 0);
      if (old && more === 0) {
        old.lies = pile;
        continue;
      }
      const extra = more > 0 ? chipsOf(more) : [];
      if (old && more > 0 && old.chips.length + extra.length <= MOST) {
        old.chips.push(...stack(pile, extra, old.chips.length, now, true));
        old.lies = pile;
        until = Math.max(until, now + 0.4 + extra.length * PACE.chip);
        continue;
      }
      // Less than before, or too high: the same amount in other chips. That goes at once.
      for (const chip of old?.chips ?? []) chip.gone = now;
      const chips = stack(pile, chipsOf(pile.much), 0, now, !old);
      piles.set(pile.id, { chips, lies: pile });
      if (!old) until = Math.max(until, now + 0.4 + chips.length * PACE.chip);
    }
    return until;
  }
  function cardsTo({ cards: all }: Scene, now: number): number {
    let until = now;
    let k = 0;
    for (const [id, { thing }] of [...cards]) {
      if (all.some((c) => c.id === id)) continue;
      const at = now + k++ * PACE.sweep;
      if (!lifted.has(id)) go(thing, at, sweepCard(endOf(thing), AWAY));
      thing.gone = lifted.has(id) ? now : at + 0.34;
      cards.delete(id);
      lifted.delete(id);
      until = Math.max(until, at + 0.2);
    }
    // New ones come when the old ones are out of the way.
    let next = until;
    for (const lies of all) {
      const old = cards.get(lies.id);
      if (!old) {
        const to = spotOf(lies);
        const from = { ...SHOE, faceDown: true, size: lies.at.size ?? 1 };
        const thing = things.add("card", lies.card, next, slideCard({ from, to }));
        const there = next + slideTime(from, to);
        cards.set(lies.id, { thing, lies, there });
        until = Math.max(until, there);
        next += PACE.card;
        continue;
      }
      const { thing, lies: before } = old;
      old.lies = lies;
      if (lifted.has(lies.id)) {
        if (lies.card !== HIDDEN) thing.face = lies.card;
        continue;
      }
      const begins = Math.max(now, old.there);
      if (!same(before.at, lies.at)) {
        go(
          thing,
          begins,
          shiftCard(endOf(thing), { ...endOf(thing), ...lies.at, turn: endOf(thing).turn ?? 0 }),
        );
        old.there = begins + 0.2;
      }
      if (before.card === HIDDEN && lies.card !== HIDDEN) {
        thing.face = lies.card;
        const seconds = PACE.turn + (lies.tense ?? 0) * PACE.tense;
        const at = Math.max(now, old.there) + (lies.waits ?? 0);
        go(thing, at, turnCard(closed(lies.at), seconds, lies.tense ?? 0));
        old.there = at + seconds;
      }
      until = Math.max(until, old.there);
    }
    return until;
  }
  return {
    rest(scene, now) {
      things.clear();
      cards.clear();
      piles.clear();
      lifted.clear();
      for (const lies of scene.cards) {
        const thing = things.add("card", lies.card, now, still(spotOf(lies)));
        cards.set(lies.id, { thing, lies, there: now });
      }
      for (const pile of scene.piles) {
        const chips = stack(pile, chipsOf(pile.much), 0, now, false);
        piles.set(pile.id, { chips, lies: pile });
      }
    },
    next(scene, now) {
      things.forget(now);
      const until = cardsTo(scene, now);
      return Math.max(until, pilesTo(scene, now));
    },
    lift: (id) => void lifted.add(id),
    lay(id, now) {
      const card = cards.get(id);
      lifted.delete(id);
      if (!card) return;
      card.thing.face = card.lies.card;
      card.there = now;
      const spot = spotOf(card.lies);
      const down: Move = {
        ...still(spot),
        hits: [{ what: "land", after: 0.001, loud: 0.6 }],
      };
      card.thing.track = [{ at: now, move: down }];
    },
    isLifted: (id) => lifted.has(id),
    thereAt: (id) => cards.get(id)?.there ?? null,
    at(now) {
      const hidden = new Set([...lifted].flatMap((id) => cards.get(id)?.thing.id ?? []));
      return things.at(now).filter((piece) => !hidden.has(piece.id));
    },
    heard: (from, to) => things.heard(from, to),
  };
}
export type { Pose };
