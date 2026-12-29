/**
 * Your own book: what came of all your evenings, on this device and nowhere else. The table of computer
 * players that you may sit at comes out of it too.
 */
import { useSyncExternalStore } from "react";
import { CREWS } from "./crews";
import { netOf, standing, type View } from "./game";
import { type Named, nameOf } from "./words";

export interface Rival {
  evenings: number;
  /** They ended above you, and you above them. */
  they: number;
  you: number;
}
export interface Book {
  evenings: number;
  won: number;
  /** Evenings won after each other: now, and the most ever. */
  row: number;
  longest: number;
  /** All chips that you won and lost, and the best and the worst evening. */
  net: number;
  best: number;
  worst: number;
  hands: number;
  handsWon: number;
  /** The most won and lost in one hand. */
  most: number;
  least: number;
  doubles: number;
  outs: number;
  lies: number;
  worked: number;
  caught: number;
  borrowed: number;
  /** The best hand you ever had. */
  top: { kind: number; score: number; best: number[] } | null;
  /** So many tables of computer players you have beaten. The next one is open. */
  beaten: number;
  /** Friends you played with, by their name. */
  rivals: Record<string, Rival>;
  /** The evenings that are in here already: a page may see the end of one twice. */
  seen: number[];
  /** You did the three hands that explain how it goes. */
  taught: boolean;
}
export const EMPTY_BOOK: Book = {
  ...{ evenings: 0, won: 0, row: 0, longest: 0, net: 0, best: 0, worst: 0 },
  ...{ hands: 0, handsWon: 0, most: 0, least: 0, doubles: 0, outs: 0 },
  ...{ lies: 0, worked: 0, caught: 0, borrowed: 0, top: null, beaten: 0 },
  ...{ rivals: {}, seen: [], taught: false },
};
/** More friends than this nobody has. The ones you played with the least go. */
const RIVALS = 40;

/** An evening is over: it goes in the book, once. Pure. */
export function adds(book: Book, view: View, seat: number, players: readonly Named[]): Book {
  const notes = view.notes[seat];
  if (view.stage !== "over" || !notes || notes.hands === 0 || book.seen.includes(view.id)) {
    return book;
  }
  const order = standing(view);
  const mine = netOf(view, seat);
  // Two who end with the same have both won.
  const won = view.purses.every((_, k) => netOf(view, k) <= mine);
  const rivals = { ...book.rivals };
  for (const [k, chair] of view.chairs.entries()) {
    if (k === seat || chair.guest !== null) continue;
    const name = nameOf(chair, players).slice(0, 40);
    const old = rivals[name] ?? { evenings: 0, they: 0, you: 0 };
    const above = order.indexOf(seat) < order.indexOf(k);
    rivals[name] = {
      evenings: old.evenings + 1,
      they: old.they + (above ? 0 : 1),
      you: old.you + (above ? 1 : 0),
    };
  }
  const secrets = notes.secrets;
  const top = secrets?.top ?? null;
  const guests = view.chairs.filter((c) => c.guest !== null).length;
  const { crew, win } = view.config;
  // Against at least two of them, in an evening that somebody can win.
  const beats = won && guests > 1 && win !== "endless" && crew === book.beaten;
  const row = won ? book.row + 1 : 0;
  return {
    ...book,
    ...{ evenings: book.evenings + 1, won: book.won + (won ? 1 : 0) },
    ...{ row, longest: Math.max(book.longest, row), net: book.net + mine },
    ...{ best: Math.max(book.best, mine), worst: Math.min(book.worst, mine) },
    ...{ hands: book.hands + notes.hands, handsWon: book.handsWon + notes.won },
    most: Math.max(book.most, notes.best?.much ?? 0),
    least: Math.max(book.least, notes.worst?.much ?? 0),
    ...{ doubles: book.doubles + notes.doubles, outs: book.outs + notes.outs },
    lies: book.lies + (secrets?.lies ?? 0),
    worked: book.worked + (secrets?.worked ?? 0),
    caught: book.caught + (secrets?.caught ?? 0),
    borrowed: book.borrowed + (view.owes[seat] ?? 0),
    top: top && top.score > (book.top?.score ?? -1) ? top : book.top,
    beaten: beats ? Math.min(CREWS.length, book.beaten + 1) : book.beaten,
    rivals: Object.fromEntries(
      Object.entries(rivals)
        .sort(([, a], [, b]) => b.evenings - a.evenings)
        .slice(0, RIVALS),
    ),
    seen: [...book.seen, view.id].slice(-30),
  };
}

const KEY = "fast-poker:book";
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** What lies on the device may be old, or broken. Whatever does not fit is as in a new book. */
export function readBook(text: string | null): Book {
  if (!text) return EMPTY_BOOK;
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null;
    if (typeof raw !== "object" || raw === null) return EMPTY_BOOK;
    const book = { ...EMPTY_BOOK } as unknown as Record<string, unknown>;
    for (const [name, fresh] of Object.entries(EMPTY_BOOK)) {
      if (isNumber(fresh) && isNumber(raw[name])) book[name] = raw[name];
    }
    book.taught = raw.taught === true;
    if (Array.isArray(raw.seen)) book.seen = raw.seen.filter(isNumber);
    const top = raw.top as Book["top"];
    const whole = top && isNumber(top.kind) && isNumber(top.score) && Array.isArray(top.best);
    if (whole && top.best.length === 5 && top.best.every((c) => c >= 0 && c < 52)) book.top = top;
    if (typeof raw.rivals === "object" && raw.rivals !== null) {
      book.rivals = Object.fromEntries(
        Object.entries(raw.rivals as Record<string, Rival>).filter(([, r]) =>
          [r?.evenings, r?.they, r?.you].every(isNumber),
        ),
      );
    }
    const beaten = book.beaten as number;
    book.beaten = Math.min(CREWS.length, Math.max(0, Math.floor(beaten)));
    return book as unknown as Book;
  } catch {
    return EMPTY_BOOK;
  }
}

const listeners = new Set<() => void>();
let now: Book | null = null;
const get = (): Book => {
  if (now) return now;
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    // No storage: then it only lasts as long as the page.
  }
  now = readBook(text);
  return now;
};
export function writeBook(next: Book): void {
  if (next === get()) return;
  now = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // The same.
  }
  for (const listener of listeners) listener();
}
/** Another tab wrote in it, or a test did. */
export function forgetBook(): void {
  now = null;
  for (const listener of listeners) listener();
}
const watch = (listener: () => void) => {
  listeners.add(listener);
  const other = (e: StorageEvent) => e.key === KEY && forgetBook();
  addEventListener("storage", other);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", other);
  };
};
export const bookNow = get;
export const useBook = (): Book => useSyncExternalStore(watch, get, () => EMPTY_BOOK);
