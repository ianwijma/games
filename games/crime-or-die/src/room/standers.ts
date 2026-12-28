/**
 * Who stands still on NEXT DAY by day: that is another way to say that the day can end (feedback 278). It lies in the middle of
 * the safehouse, so walking over it means nothing. Pure.
 */

/** Seconds somebody has to stand there, and metres they can move without starting again. */
export const STAYS = 3;
const SHUFFLES = 0.6;

interface Stands {
  x: number;
  y: number;
  since: number;
  /** They said yes by standing there. */
  said: boolean;
}

export class Standers {
  private readonly all = new Map<string, Stands>();
  clear() {
    this.all.clear();
  }
  /**
   * One look later. `at`: where they stand on it, or null when they do not. Gives back what they say by that, once: true for
   * yes, and false when they walk away again. Null: nothing new. Who said yes on the phone does not take it back by walking.
   */
  look(id: string, at: { x: number; y: number } | null, now: number): boolean | null {
    const own = this.all.get(id);
    if (!at) {
      this.all.delete(id);
      return own?.said ? false : null;
    }
    if (!own || (!own.said && Math.hypot(at.x - own.x, at.y - own.y) > SHUFFLES)) {
      this.all.set(id, { x: at.x, y: at.y, since: now, said: false });
      return null;
    }
    if (own.said || now - own.since < STAYS) return null;
    own.said = true;
    return true;
  }
}
