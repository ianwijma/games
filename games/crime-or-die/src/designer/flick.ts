/**
 * What a thumb on the button of the action wheel wants (rows 339 and 340). A short tap does what the button shows. Hold it or
 * slide away from it, and there is the wheel. From there both ways work: slide a bit in the direction of a place, without
 * looking, or slide all the way onto its picture. No screen: `actionwheel.tsx` has the button.
 */

/** Pixels before it counts as sliding, from the middle of a wheel to a place, how far round that still counts, and the middle. */
export const [SLIDE, ROUND, EDGE, MIDDLE] = [18, 112, 44, 34] as const;
/**
 * Milliseconds: up again sooner is a tap. As long has a thumb to rest on a place before its own wheel comes. And before the
 * last one nobody slides onto a picture: they did not see it yet, so then only the direction counts.
 */
export const [TAP, REST, SEEN] = [230, 280, 380] as const;
/** Pixels a thumb that rests still trembles. */
const STILL = 8;
const TURN = Math.PI * 2;

/** More places than this need a bigger wheel, with smaller buttons on it. */
export const MANY = 10;
export const roundOf = (count: number): number => (count > MANY ? 134 : ROUND);
/** The key that chooses a place. Behind the tenth there are none left. */
export const keyOf = (place: number): string | null =>
  place < 9 ? `${place + 1}` : place === 9 ? "0" : null;

/** Which way a place lies, in radians. The first one is at the top, and then they go with the clock. */
export const wayOf = (place: number, count: number) => (place / count) * TURN - Math.PI / 2;
/** The place that lies that way. */
export const placeAt = (dx: number, dy: number, count: number): number => {
  const part = (Math.atan2(dy, dx) + Math.PI / 2) / TURN;
  return ((Math.round(part * count) % count) + count) % count;
};

type Spot = { x: number; y: number };
const farFrom = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

export class Flick {
  private from: Spot = { x: 0, y: 0 };
  private at: Spot = { x: 0, y: 0 };
  private since = 0;
  /** Where the thumb lies still, and since when. */
  private rest: Spot & { since: number } = { x: 0, y: 0, since: 0 };
  /** It went somewhere since it came down, or since there is another wheel. */
  moved = false;

  press(x: number, y: number, now: number) {
    Object.assign(this, { from: { x, y }, at: { x, y }, since: now, moved: false });
    this.rest = { x, y, since: now };
  }
  move(x: number, y: number, now: number) {
    this.at = { x, y };
    if (farFrom(this.at, this.rest) > STILL) this.rest = { x, y, since: now };
    if (farFrom(this.at, this.from) > SLIDE) this.moved = true;
  }
  /** Another wheel came up under the thumb. From here it begins again, so nothing on it is chosen by accident. */
  again(now: number) {
    Object.assign(this, { from: this.at, moved: false });
    this.rest = { ...this.at, since: now };
  }
  tapped(now: number): boolean {
    return !this.moved && now - this.since < TAP;
  }
  /** It lies still on a place for a while. */
  rests(now: number): boolean {
    return this.moved && now - this.rest.since >= REST;
  }
  /** The place it points at, of so many. Null: none. `ring`: the middle of the wheel, when it is on the screen already. */
  points(count: number, ring: Spot | null, now: number): number | null {
    const { at, from } = this;
    if (!this.moved) return null;
    if (ring && now - this.since >= SEEN) {
      const far = farFrom(at, ring);
      if (far < MIDDLE) return null;
      if (far <= roundOf(count) + EDGE) return placeAt(at.x - ring.x, at.y - ring.y, count);
    }
    // Back where it began: they changed their mind.
    if (farFrom(at, from) <= SLIDE) return null;
    return placeAt(at.x - from.x, at.y - from.y, count);
  }
}
