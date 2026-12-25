/**
 * The label that says where you are: the shop you walk into and what kind of place it is, and the area when
 * you come out again or reach another one. No screen.
 */
export interface Sign {
  /** Another number is another label, so it comes up again. */
  key: number;
  over: string;
  name: string;
  under: string;
  /** Only another room of the same building. */
  small?: boolean;
}
export interface Whereabouts {
  /** The shop, hotel or mall they are in, and the room of it when those have names. */
  shop: { name: string; slogan: string; sort: string | null; room?: string | null } | null;
  /** The area. Null on a bridge or the water. */
  area: { name: string; zone: string; island: string } | null;
  /** Under the ground or on board you do not see where you are. */
  hidden: boolean;
}

/** Seconds in another area before it counts, so a walk along its edge does not flicker. */
const SETTLE = 1;
/** Seconds the name of a building stays on the screen, as in the style sheet. */
const SHOWN = 3.4;

export class Signpost {
  sign: Sign | null = null;
  private shop: string | null = null;
  private room: string | null = null;
  private entered = 0;
  private area: string | null = null;
  private since: number | null = null;

  /** Says what to show now. The time is in seconds. */
  look({ shop, area, hidden }: Whereabouts, now: number): Sign | null {
    if (shop) {
      const { room } = shop;
      if (shop.name !== this.shop) {
        this.show(shop.sort ?? "Now entering", shop.name, shop.slogan);
        [this.shop, this.entered, this.room] = [shop.name, now, null];
      }
      if (room && room !== this.room) {
        // The first one is where they come in. Then the name of the building is still there.
        if (now - this.entered > SHOWN) this.show(shop.name, room, "", true);
        this.room = room;
      }
      return this.sign;
    }
    const cameOut = this.shop !== null;
    [this.shop, this.room] = [null, null];
    if (hidden || !area) return this.sign;
    if (area.name === this.area && !cameOut) {
      this.since = null;
      return this.sign;
    }
    this.since ??= now;
    if (!cameOut && this.area !== null && now - this.since < SETTLE) return this.sign;
    this.since = null;
    this.area = area.name;
    this.show(area.zone, area.name, area.island);
    return this.sign;
  }

  private show(over: string, name: string, under: string, small = false) {
    this.sign = { key: (this.sign?.key ?? 0) + 1, over, name, under, small };
  }
}
