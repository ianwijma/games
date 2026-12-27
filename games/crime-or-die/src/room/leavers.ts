/**
 * Who went out of the safehouse since the morning: the clock of the day waits for the first of them (feedback 272). Pure. In the
 * first moments of a day a page can still say where its player stood before, or that they are at the door on their way in, so
 * one look is not enough.
 */

/** So many looks in a row somebody is inside before they can go out, and outside before they really did. */
const [SETTLED, GONE] = [30, 8];
/** The same for who was never seen inside: ten seconds. A city can be like that, and then the day has to begin too. */
const STRAY = 300;

interface Seen {
  /** Looks in a row at the same place. */
  inside: number;
  outside: number;
  settled: boolean;
}

export class Leavers {
  private readonly seen = new Map<string, Seen>();
  /** Another morning. */
  clear() {
    this.seen.clear();
  }
  /** One look later. `inside`: null when nobody knows where they are. True: they went out. */
  look(id: string, inside: boolean | null): boolean {
    const own = this.seen.get(id) ?? { inside: 0, outside: 0, settled: false };
    this.seen.set(id, own);
    if (inside === null) return false;
    own.inside = inside ? own.inside + 1 : 0;
    own.outside = inside ? 0 : own.outside + 1;
    own.settled ||= own.inside >= SETTLED;
    return own.outside >= (own.settled ? GONE : STRAY);
  }
}
