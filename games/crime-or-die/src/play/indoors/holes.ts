/**
 * A shop that somebody drove into, or that they aim a gun into from the street: it is a part of the street then. And what the people
 * in a shop hear, see and smell of what bangs and burns. No screen. See docs/crime-or-die/driving-in.md.
 */
import { STEP } from "../../drive/car";
import type { Inside } from "../../shops/inside";
import type { Unit } from "../../shops/unit";
import { APART } from "../height";
import type { Indoors } from "../indoors";
import { Part } from "../part";
import { boxAhead, entryOf } from "../shots";

/** Metres to a shop that somebody drove into, from which it opens up for whoever is outside. A bit more before it closes again. */
const [NEAR_HOLE, FAR_HOLE] = [7, 9];
/** Steps between two looks at what somebody aims into, and seconds that such a shop stays open after that. */
const [GLANCES, STAYS_OPEN] = [4, 0.6];
/** Metres from the walls of a shop where everybody in there hears a shot on the street, and steps between two looks at fire. */
export const [HEARD, SMELLS] = [10, 20];

export class Holes extends Part<Indoors> {
  /**
   * The closest one, for whoever is outside or in there in a car. It is a part of the street now, so they see who is in it,
   * and can hit them. Or one that they aim a gun into from the street, through a window or a door (feedback 284 and 285).
   * Null: there is none here, or they are in a shop themselves.
   */
  hole: Inside | null = null;
  /** Shops that somebody drove into, and where everybody heard that already. */
  private readonly broken = new WeakSet<Inside>();
  /** Looks for it, and lets everybody in there live on. */
  peep() {
    const { hero, inside, town } = this.me;
    const { hole } = this;
    const away = inside || this.me.hall || this.me.aboard || hero.h < -APART;
    const near = (far: number) => town.stands.openAt(hero.x, hero.y, far);
    // With their car in one it is that one, wherever they aim.
    const unit = away
      ? null
      : (near(0) ?? this.looksInto() ?? near(hole?.open ? FAR_HOLE : NEAR_HOLE));
    this.hole = unit ? (this.me.shops.get(unit.key) ?? this.me.furnish(unit)) : null;
    this.smells();
    for (const s of this.me.shops.values()) {
      if (s === inside) this.letsOut(s);
      // In the one they look into life goes on, and wherever people still run.
      if (s === inside || (s !== this.hole && s.comings.stirred <= 0)) continue;
      s.step(STEP, null, this.me.time, this.me.flow.hour);
      this.letsOut(s);
    }
    const shop = inside ?? this.hole;
    // Whatever breaks in there, who stands beside it notices. Nobody calls the police for that.
    const news = shop?.news() ?? [];
    // Unless it is the wall or the front: then somebody drives in, and the whole shop hears that.
    const [first] = news;
    if (shop && first) {
      const fresh = shop.open && !this.broken.has(shop);
      const crash = fresh || news.some((p) => p.outer && p.wall && !p.pane);
      if (fresh) this.broken.add(shop);
      const at = { a: (first.a0 + first.a1) / 2, b: (first.b0 + first.b1) / 2 };
      shop.panic(at, crash ? "shot" : "blow", null, crash ? "calls" : "runs");
    }
    this.me.makesRoom();
  }

  // --- When something bangs or burns (feedback 342) ---

  /** Whoever went out of a door is on the street now. */
  private letsOut(s: Inside) {
    for (const l of s.leavers()) this.me.town.systems.callers.sees(this.me.self, s, l);
  }
  /** Something bangs on the street there. Whoever is in a shop close by hears it, and in the one they aim into. */
  booms(x: number, y: number, reach = HEARD, what: "shot" | "blast" = "shot") {
    for (const s of this.me.shops.values()) {
      const { mall } = s.unit;
      if (mall?.den || (mall?.level ?? 0) !== 0) continue;
      const at = s.toRoom(x, y);
      const { wide, deep } = s.room;
      const off = Math.hypot(
        at.a - Math.max(0, Math.min(wide, at.a)),
        at.b - Math.max(0, Math.min(deep, at.b)),
      );
      // Where they are themselves it has to be right before the window.
      if (s === this.me.inside ? off < reach / 2 : off < reach || s === this.hole)
        s.panic(at, what);
    }
  }
  /** Everybody runs out of this shop because of somebody there, as another page saw it. */
  hearsOf(shop: number, x: number, y: number) {
    const s = this.me.knows(shop);
    if (!s) return;
    // Here they see it happen. And everywhere else it did already, when they look.
    if ((s === this.me.inside || s === this.hole) && s.comings.stirred <= 0)
      s.panic(s.toRoom(x, y));
    else s.comings.empties();
  }
  private smelled = 0;
  /** Fire on the floor of a shop that they are not in themselves. Of the one they are in, see `smoulder`. */
  private smells() {
    if (++this.smelled % SMELLS !== 0) return;
    for (const f of this.me.town.flames) {
      if (f.behind) continue;
      for (const s of this.me.shops.values()) {
        const { mall } = s.unit;
        if (s === this.me.inside || mall?.den || !s.covers(f.x, f.y)) continue;
        if (f.shop === s.id || (f.shop === 0 && (mall?.level ?? 0) === 0)) {
          s.panic(s.toRoom(f.x, f.y), "fire");
        }
      }
    }
  }
  /** The shop they aim into, until when it stays open after that, and in how many steps they look again. */
  private aimed: { unit: Unit; until: number } | null = null;
  private glance = 0;
  /** Not in every step: a gun goes past ten shops in a second. */
  private looksInto(): Unit | null {
    const { barrel, town } = this.me;
    const { now } = town;
    if (barrel && this.glance-- <= 0) {
      this.glance = GLANCES;
      let [best, least] = [null as Unit | null, barrel.reach];
      for (const u of this.me.near.doors) {
        // Nobody looks into a safehouse from the street.
        if (u.mall?.den || (u.mall?.level ?? 0) !== 0) continue;
        const far = entryOf(u, town.stands.roomIn(u).pieces, town.stands.taken, barrel, least);
        if (far !== null) [best, least] = [u, far];
      }
      const [c, s] = [Math.cos(barrel.dir), Math.sin(barrel.dir)];
      // Not through the corner of another house.
      const wall = this.me.near.wallsAt(barrel.h).some((w) => {
        const far = w.low || w.bar ? null : boxAhead(w, barrel.x, barrel.y, c, s);
        return far !== null && far < least - 1;
      });
      if (best && !wall) this.aimed = { unit: best, until: now + STAYS_OPEN };
    }
    if (this.aimed && this.aimed.until < now) this.aimed = null;
    return this.aimed?.unit ?? null;
  }
}
