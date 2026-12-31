/** What happened, for every page at once. */
import type { Rgb } from "../../drive/vehicles";
import type { Look } from "../../people/folk";
import type { Gain } from "../../play/combo";
import type { Sight } from "../../play/effects";
import type { Garage } from "../../play/garage";
import type { Hit, HitList, What } from "../../play/hitlist";
import type { JobBoard } from "../../play/jobs";
import type { End, Past, Stats } from "../../play/lives";
import type { Haul } from "../../play/loot";
import type { Muzzle } from "../../play/muzzle";
import type { Shove } from "../../play/shove";
import type { Wanted } from "../../play/wanted";
import type { Find } from "../../shops/finds";
import type { Dice } from "../cities";
import type { Run } from "../run";

/**
 * The clock and the weather, when they are not what the map says: hours ahead, and the kind of weather or null. A cheat
 * does that, and every new day of the quota: it begins in the morning.
 */
export interface Mood {
  later: number;
  sky: string | null;
}
/** What everybody has to know about one player. */
export interface PlayerLook {
  name: string;
  top: Rgb | null;
  hair: Rgb | null;
  legs: Rgb | null;
}
/** How somebody looks, with the name of what kind of person that is. */
export interface Dressed {
  kind: string;
  look: Omit<Look, "kind">;
}
/**
 * - see: something to look at. `by`: who made it, and saw it already. `of`: whose rocket it was.
 * - took: small things that are gone. `at`: how many went before the first of these.
 * - blow: `by` hit another player, and what that does is for the device of who was hit.
 * - burn: `by` set another player on fire. The same.
 * - shell: a rocket or a bottle is on its way. Every page lets it fly by itself. `car`: the one they shot it
 *   out of, or 0.
 * - inside: what a blow did to somebody in a shop, by their number there. boom: a rocket goes off in a shop.
 * - shot: somebody who does not play shoots. Only to look at.
 * - got: somebody picked something up. What it does is for their own device.
 *
 * `shop`: only for who is in there too.
 * - who: somebody joined, or looks different now. left: somebody is gone.
 * - rules: the owner put friendly fire on or off. mood: the clock or the weather is another one than it would be.
 * - run: how the days and the quota stand, whole, whenever anything about it changes. banked: who brought how much. jobs:
 *   the same for the jobs of the group.
 * - city: the map as the owner's device made it, and when its clock began.
 */
export type TownEvent =
  | { k: "see"; s: Sight; by?: string; car?: number; of?: string; shop?: number }
  | { k: "took"; at: number; keys: string[] }
  /** `how`: what it is called when it was the last bit for them. */
  | { k: "blow"; to: string; by: string; much: number; vx: number; vy: number; how: End }
  | { k: "burn"; to: string; by: string; much: number }
  | ({ k: "shell"; by: string; arm: number; far: number; shop: number; car: number } & Muzzle)
  | ({ k: "inside"; by: string; shop: number; n: number; down: boolean } & Shove)
  /** `size`: only of fireworks, which are smaller. */
  | { k: "boom"; by: string; shop: number; x: number; y: number; h: number; size?: number }
  /** Somebody drove into the car that `to` drives: what that did to its speed. `car`: the one that hit it. */
  | { k: "ram"; to: string; car: number; dvx: number; dvy: number; dspin: number; hard: number }
  | ({ k: "shot"; arm: number; shop?: number } & Muzzle)
  | { k: "got"; to: string; what: Find }
  | { k: "who"; id: string; p: PlayerLook }
  | { k: "left"; id: string }
  | { k: "rules"; friendly: boolean; wait: number }
  | { k: "run"; run: Run }
  | { k: "banked"; by: string; much: number }
  | { k: "jobs"; jobs: JobBoard }
  | { k: "garage"; garage: Garage }
  | { k: "wanted"; wanted: Wanted }
  /** The jobs of today of one player, whole, whenever anything about them changes. */
  | { k: "hits"; id: string; list: HitList }
  /** What just became of one of them. `hit`: as it was before that. */
  | { k: "hit"; to: string; hit: Hit; what: What }
  /** Somebody sold a car that was wanted today, for so much. */
  | { k: "wish"; by: string; name: string; much: number }
  /** Somebody begins to hold up a shop, or the one with this number on a floor of a mall. */
  | { k: "holdup"; by: string; shop: number; stall: number }
  /** And has so much out of its till. `name`: of that shop. */
  | { k: "till"; by: string; name: string; much: number }
  /** Somebody walks into a shop, by this door. `kind`: what kind of person, and the rest of how they look. */
  | ({ k: "caller"; shop: number; door: number; slot: number; trip: number } & Dressed)
  /** Everybody runs out of a shop, because of who is there. */
  | { k: "fled"; shop: number; x: number; y: number }
  /** What somebody found in a room of a hotel. */
  | ({ k: "haul"; to: string } & Haul)
  /** What damage just brought somebody, there, and how their combo stands. */
  | ({ k: "gain"; to: string; x: number; y: number } & Gain)
  /** What somebody did in the life that just ended, and what they did in all of them: for who opened that app. */
  | { k: "bill"; to: string; bill: Past }
  | { k: "stats"; to: string; stats: Stats }
  | ({ k: "mood" } & Mood)
  | ({ k: "city" } & Whereabouts);
/** Which city it is, as every device has to know it. With Random it is another one after a night. */
export interface Whereabouts {
  /**
   * The map as a link of the map page: all its settings, so every device makes the same one. Empty until the
   * owner's device made it: only there the seed is thrown.
   */
  map: string;
  /** The code of that map as the owner's device made it. Empty until it is ready. */
  code: string;
  /** Seconds on the clock of the city when the round began. */
  start: number;
  /** The first tick of the round in this city. What comes in from before it is about another one. */
  since: number;
  /** Where everybody begins, also every new day. Null until the city is there. */
  home: { x: number; y: number } | null;
  /** With Random: which of its cities this is (row 300). Null: this world has only one. */
  dice: Dice | null;
}
