/** What somebody who is new still has to be told at a slot machine. This browser keeps it, for all casinos together. */
const KEPT = "crime-or-die:slots";

export interface Lessons {
  /** Turns in which the machine still says what a good player would do. */
  turns: number;
  /** Turns in which it still says what a joker is. */
  jokers: number;
}
const NEW: Lessons = { turns: 3, jokers: 3 };
const count = (n: unknown, usual: number) =>
  Number.isInteger(n) && (n as number) >= 0 ? Math.min(n as number, usual) : usual;

export function lessonsFrom(text: string | null): Lessons {
  let kept: Partial<Record<keyof Lessons, unknown>> = {};
  try {
    kept = (JSON.parse(text ?? "{}") ?? {}) as typeof kept;
  } catch {
    // Somebody else wrote there.
  }
  return { turns: count(kept.turns, NEW.turns), jokers: count(kept.jokers, NEW.jokers) };
}
export function lessonsNow(): Lessons {
  try {
    return lessonsFrom(localStorage.getItem(KEPT));
  } catch {
    // A private window: then everybody is new.
    return NEW;
  }
}
export function keepLessons(next: Lessons) {
  try {
    localStorage.setItem(KEPT, JSON.stringify(next));
  } catch {
    // Then it counts until the page closes.
  }
}
