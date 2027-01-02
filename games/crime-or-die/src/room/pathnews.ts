/**
 * How what changed on a land goes to the pages: piece by piece, and only to who is near. What is kept is in `play/paths.ts`.
 *
 * It goes with the area messages, as the list of what is gone in the city does: see `area` in `game.ts`. Those arrive in order and about four
 * times a second, and a stream that breaks begins again. The owner's device knows of each player how much of each piece they heard, so what
 * it sends is always only what is new.
 *
 * **The first message of a stream says `anew`:** what a page knew before that does not count any more, as after a night or a save. A world
 * without a land gets none of these, so nothing changes for who is in the city there.
 */
import { landsOf } from "../map/lands";
import type { City } from "../map/types";
import type { Hero } from "../play/guest";
import type { Stands } from "../play/nearby";
import type { Patch, Paths } from "../play/paths";
import { isBag } from "./checks";
import { FAR, num, word } from "./wire/checks";
import { packDots, readDots } from "./wire/dots";

/** Metres from somebody to the edge of a piece that they get. The host will keep the land around everybody just as far. */
export const NEAR = 512;
/** So many letters in one message at most. One of over 8,192 is refused, with what the runtime puts around it: see `AREA_PIECE_BYTES`. */
const LETTERS = 7800;
/** So many things of one piece in one message. */
const THINGS = 20;

/** How much of each piece somebody heard of. */
export type Heard = Map<Patch, { dots: number; lost: number }>;
/** News of one piece: which one, the dots that are cut now, and what is gone: a name, x and y of each. */
type Row = [land: string, i: number, j: number, dots: string, lost: (string | number)[]];
export type PathMessage = { paths: Row[]; anew?: true };

/** The same, as a page keeps it. */
export interface PathNews {
  readonly land: string;
  readonly i: number;
  readonly j: number;
  readonly dots: readonly number[];
  readonly lost: readonly (readonly [name: string, x: number, y: number])[];
}

interface Listener {
  readonly hero: Hero;
  paths: Heard | null;
}

/** What this player has to hear now, the closest first. It may go over the budget by its last piece. */
export function pathNews(
  { city, town }: { city: City; town: { paths: Paths } },
  v: Listener,
  budget: number,
): PathMessage[] {
  if (landsOf(city).all.length === 0) return [];
  const out: PathMessage[] = [];
  let [rows, long, left]: [Row[], number, number] = [[], 0, budget];
  const isFirst = v.paths === null;
  v.paths ??= new Map();
  const { hero, paths: heard } = v;
  const closes = () => {
    out.push(isFirst && out.length === 0 ? { paths: rows, anew: true } : { paths: rows });
    [rows, long] = [[], 0];
  };
  for (const patch of town.paths.near(hero.x, hero.y, NEAR)) {
    if (left <= 0) break;
    const { land, i, j, dots, lost } = patch;
    const old = heard.get(patch) ?? { dots: 0, lost: 0 };
    if (old.dots === dots.length && old.lost === lost.length) continue;
    const gone = lost.slice(old.lost, old.lost + THINGS);
    const things = gone.flatMap(([name, x, y]) => [name, tenth(x), tenth(y)]);
    const row: Row = [land, i, j, packDots(dots.slice(old.dots)), things];
    const own = JSON.stringify(row).length + 1;
    if (rows.length > 0 && long + own > LETTERS) closes();
    rows.push(row);
    [long, left] = [long + own, left - own];
    heard.set(patch, { dots: dots.length, lost: old.lost + gone.length });
  }
  if (rows.length > 0 || isFirst) closes();
  return out;
}
const tenth = (v: number) => Math.round(v * 10) / 10;

/** What a page keeps of such a message, behind what it has. Null: it is another kind of message. Throws when it is a damaged one. */
export function keepsNews(known: readonly PathNews[], d: unknown): readonly PathNews[] | null {
  if (!isBag(d) || !Array.isArray(d.paths)) return null;
  const fresh = d.paths.map(readRow);
  // A new list, and not the old one that begins again: that is how a page sees that it does.
  if (d.anew === true) return fresh;
  (known as PathNews[]).push(...fresh);
  return known;
}
function readRow(raw: unknown): PathNews {
  if (!Array.isArray(raw)) throw new Error("not a piece");
  const [land, i, j, dots, things] = raw;
  const isPiece = (v: unknown): v is number => num(v, FAR) && Number.isInteger(v);
  if (!word(land) || !isPiece(i) || !isPiece(j) || !word(dots, 1000) || !Array.isArray(things)) {
    throw new Error("not a piece");
  }
  const lost: [string, number, number][] = [];
  for (let k = 0; k + 2 < things.length; k += 3) {
    const [name, x, y] = [things[k], things[k + 1], things[k + 2]];
    if (!word(name, 80) || !num(x, FAR) || !num(y, FAR)) throw new Error("not a thing");
    lost.push([name, x, y]);
  }
  return { land, i, j, dots: readDots(dots), lost };
}

/** What a page does with that list: it goes in its own town, and only once. */
export class PathsOnPage {
  private list: readonly PathNews[] = [];
  private handled = 0;
  constructor(private readonly town: { readonly paths: Paths; readonly stands: Stands }) {}

  hears(list: readonly PathNews[]) {
    const { paths, stands } = this.town;
    if (list !== this.list) {
      [this.list, this.handled] = [list, 0];
      const lost = [...paths.patches()].flatMap((patch) => patch.lost);
      paths.clear();
      for (const [name, x, y] of lost) stands.bringBack(name, x, y);
    }
    for (; this.handled < list.length; this.handled++) {
      const { land, i, j, dots, lost } = list[this.handled] as PathNews;
      const patch = paths.patch(land, i, j);
      for (const dot of dots) patch.add(dot);
      // What was not gone here yet, the town writes down by itself.
      for (const [name, x, y] of lost) stands.gone(name, x, y);
    }
  }
}
