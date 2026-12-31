/**
 * Who they and their friends are for the people of a shop, and who of the street came into the same place. A raid of the police is one of
 * those: part X13 may take that along. No screen.
 */
import { threatOf } from "../../people/arms";
import type { Company } from "../../shops/company";
import type { Inside } from "../../shops/inside";
import type { Foe } from "../../shops/person";
import type { Walker } from "../../traffic/people";
import type { World } from "../world";



  /** Who they are for the people of a shop (decision 561). On the ground, or gone from there, nobody goes for them. */
  export function foeIn(me: World, place: Company): Foe {
    const threat = () => me.threat;
    return {
      mine: true,
      spot: () => {
        const { hero, vitals } = me;
        const here =
          me.company === place && vitals.condition === "up" && !me.held && !me.safe;
        return here ? place.toRoom(hero.x, hero.y) : null;
      },
      get threat() {
        return threat();
      },
    };
  }
  /** The same for a friend, who plays on another page. Nobody with that name: then nobody knows who it was. */
  export function rivalIn(me: World, place: Company, id: string): Foe | null {
    const who = () => me.friends.find((f) => f.id === id);
    if (!who()) return null;
    return {
      mine: false,
      spot: () => {
        const f = who();
        return f && f.shop === place.id && f.state !== "down" ? place.toRoom(f.x, f.y) : null;
      },
      get threat() {
        return threatOf(who()?.arm ?? 0);
      },
    };
  }
  /**
   * Officers who came into the shop or the station they are in, and are not upstairs or on the street over a safehouse (feedback
   * 257).
   */
  export function raiders(me: World): Walker[] {
    const { inside, hall } = me;
    if (!inside && hall) return me.flow.people.walkers.filter((w) => hall.hosts(w));
    if (!inside || me.safe || (inside.unit.mall?.level ?? 0) !== 0) return [];
    return visitors(me, inside);
  }
  /** Everybody of the street who is in this shop now. */
  export function visitors(me: World, place: Inside): Walker[] {
    return me.flow.people.walkers.filter((w) => place.holds(place.toRoom(w.x, w.y)));
  }
  /** The shop or the station somebody of the street is in, when that is theirs. */
  export function shares(me: World, w: Walker): Company | null {
    return me.raiders.includes(w) ? me.company : null;
  }
