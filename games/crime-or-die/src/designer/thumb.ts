/**
 * What a thumb on the big button wants (rows 147 and 337). The world asks for it in every step, so whatever happens
 * between two steps still counts. No screen: `hit.tsx` has the button.
 */

/** Pixels the thumb has to move before it aims, how far the knob goes along, and from where a gun shoots. */
export const [AIMS, FAR, RING] = [14, 62, 52] as const;
/** Milliseconds: up again sooner is a tap, and a gun shoots straight on when the thumb lies still for this long. */
export const [TAP, HOLD] = [260, 160] as const;

/**
 * - hits: with fists or a bat, for as long as it is held.
 * - shoots: a tap is one shot. Held still it goes on straight ahead, and pushed past the ring that way. Less far it aims.
 * - throws: it goes when the thumb lets go. The further the thumb is out, the further it goes. Back in the middle: not at all.
 */
export type Grip = "hits" | "shoots" | "throws";
export interface Push {
  fire: boolean;
  tap: boolean;
  /** Which way, in radians, or null: whatever is in front of them. */
  aim: number | null;
  /** How far the thumb is out, from 0 to 1. Null: it did not move yet. */
  out: number | null;
  /** They changed their mind. */
  off: boolean;
}

export class Thumb {
  private grip: Grip = "hits";
  private at: { x: number; y: number; since: number } | null = null;
  private dx = 0;
  private dy = 0;
  /** It moved far enough to say which way. Also when it came back since. */
  private aimed = false;
  /** It lay still, so the gun shoots until they let go. */
  private stays = false;
  private tapped = false;
  private dropped = false;
  /** The world asked since they pressed it. */
  private seen = false;

  private get far(): number {
    return Math.hypot(this.dx, this.dy);
  }
  press(x: number, y: number, now: number, grip: Grip) {
    Object.assign(this, { grip, at: { x, y, since: now }, dx: 0, dy: 0 });
    [this.aimed, this.stays, this.dropped, this.seen] = [false, false, false, false];
    this.tapped = grip === "hits";
  }
  move(x: number, y: number) {
    const { at } = this;
    if (!at) return;
    const was = this.far;
    [this.dx, this.dy] = [x - at.x, y - at.y];
    if (this.far > AIMS) this.aimed = true;
    // Past the ring is a shot, also when it is back before the world looks.
    if (this.grip === "shoots" && was <= RING && this.far > RING) this.tapped = true;
  }
  lift(now: number) {
    const { at, grip } = this;
    if (!at) return;
    this.at = null;
    if (grip === "throws") {
      if (this.aimed && this.far <= AIMS) this.dropped = true;
      else if (!this.seen) this.tapped = true;
    } else if (grip === "shoots" && !this.stays && this.far <= RING && now - at.since < TAP) {
      // Also when it slid a bit: then it goes that way.
      this.tapped = true;
    }
  }
  /** Something else took the thumb away, such as a call: nothing goes off by itself. */
  cancel() {
    this.at = null;
    [this.tapped, this.dropped] = [false, true];
  }
  /** A click with a mouse. Which way it goes says the mouse. */
  click() {
    this.at = null;
    Object.assign(this, { aimed: false, dx: 0, dy: 0, tapped: true, dropped: false });
  }

  /** What they want now. A tap is only told once. */
  read(now: number): Push {
    const { grip, at, tapped, far } = this;
    const down = at !== null;
    if (down) this.seen = true;
    if (grip === "shoots" && at && !this.aimed && now - at.since >= HOLD) this.stays = true;
    const held = down && (grip !== "shoots" || this.stays || far > RING);
    const back = down && grip === "throws" && this.aimed && far <= AIMS;
    const off = this.dropped || back;
    [this.tapped, this.dropped] = [false, false];
    const points = (down || tapped) && far > AIMS;
    return {
      fire: (held || tapped) && !off,
      tap: tapped,
      aim: points ? Math.atan2(this.dy, this.dx) : null,
      out: points ? Math.min(1, (far - AIMS) / (RING - AIMS)) : null,
      off,
    };
  }
}
