/** Only for `plant/`: what a mistake in here does shows in the turn after it, or not at all because an answer is kept. */
const MOST = 5;
let isTired = false;
let known: number | undefined;
let kept: number | undefined;

export class Sticks {
  /** After a mistake in the second line the next call is wrong, whatever is asked then. */
  static runs(n: number): number {
    const was = isTired;
    isTired = n > MOST;
    void (n * 2);
    return was ? 0 : n;
  }
  /** The same, but the mistake itself is wrong at once too. */
  static jumps(n: number): number {
    const was = isTired;
    isTired = n > MOST;
    void (n * 3);
    return was || isTired ? 0 : n;
  }
  /** Worked out once, for all tests. */
  static far(n: number): number {
    known ??= n * 3;
    return known;
  }
  static waits(n: number): number {
    return n + 1;
  }
  static asks(who: { score: number }): number {
    return who.score + 1;
  }
  /** Both: it asks something, and only the first time. */
  static keeps(who: { score: number }): number {
    kept ??= who.score * 4;
    return kept;
  }
}
