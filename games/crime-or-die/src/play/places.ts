/**
 * Every place of the city you can pick from a list: malls, hotels, shops by what they sell, stops. One list for
 * all that does something with a place (row 283): the phone leads you there, and the cheat app puts you there. Later
 * it also says which tram to take. No screen.
 *
 * **It is written by hand, in the order in which the groups stand on the phone.** Nothing adds itself when its file loads. What a line may
 * do is in `placepart.ts`, and the lines are in `places/`, a file for each thing that they are about. A feature has its own in `places.ts`
 * of its folder.
 */
import { banks } from "../features/banks/places";
import { boats, ownBoat } from "../features/boats/places";
import { buyers, wantedCars } from "../features/dealers/places";
import { ferries } from "../features/ferrycars/places";
import { otherBags, ownBags } from "../features/finds/places";
import { ownCars } from "../features/garages/places";
import { hitList } from "../features/hitlist/places";
import { hotels } from "../features/hotels/places";
import { givers } from "../features/jobs/places";
import { stations } from "../features/police/places";
import { safehouses } from "../features/safehouses/places";
import { ships } from "../features/ships/places";
import { stops } from "../features/transit/places";
import { warehouses } from "../features/warehouses/places";
import type { Spot } from "./goal";
import type { PlaceGroup, PlacePart } from "./placepart";
import { friends } from "./places/friends";
import { hospitals } from "./places/health";
import { malls } from "./places/malls";
import { prison } from "./places/prison";
import { carts, guns, shops } from "./places/shops";
import type { World } from "./world";

/** What comes and goes while they look at the list. Their own bags are at the very top of it (feedback 277). */
const MOVING: readonly PlacePart[] = [ownBags, friends, otherBags];

/** All other places, what you visit most at the top. */
const PLACES: readonly PlacePart[] = [
  ownCars,
  ownBoat,
  ferries,
  hitList,
  givers,
  wantedCars,
  safehouses,
  banks,
  boats,
  hospitals,
  stations,
  prison,
  malls,
  hotels,
  guns,
  stops,
  buyers,
  warehouses,
  ...shops,
  carts,
];

/** Every kind there is. The ships are only in the list of the cheat, that asks for them itself: `shipsOf`. */
export const KINDS: readonly PlacePart[] = [...MOVING, ...PLACES, ships];

const groupsOf = (kinds: readonly PlacePart[], me: World): PlaceGroup[] =>
  kinds.map((kind) => kind.list(me)).filter((g) => g.places.length > 0);
export const movingOf = (me: World): PlaceGroup[] => groupsOf(MOVING, me);
export const shipsOf = (me: World): PlaceGroup => ships.list(me);

/** What the list asks for. Some tests have no more than this of a player. */
type Lists = Pick<
  World,
  | ("malls" | "hotels" | "banks" | "dens" | "stations" | "hospitals" | "warehouses" | "boats")
  | "prisons"
  | ("ownCars" | "givers" | "wanted" | "hits" | "marinas")
> & {
  ownBoat?: World["ownBoat"];
  landings?: World["landings"];
  hero: { x: number; y: number };
  railway?: boolean;
};
export const placesOf = (me: Lists): PlaceGroup[] => groupsOf(PLACES, me as World);

/** Only capitals and accents apart they are the same. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/**
 * What is left of that list for who types something. Every word has to be in the name, in what it is, or in the name
 * of its group, so "gun" finds the gun shops as well as a shop that is only called that.
 */
export function search(groups: readonly PlaceGroup[], words: string): PlaceGroup[] {
  const all = plain(words).split(/\s+/).filter(Boolean);
  if (all.length === 0) return [...groups];
  return groups.flatMap(({ name, places }) => {
    const fits = places.filter((p) => {
      const text = plain(`${p.name} ${p.sort ?? ""} ${name}`);
      return all.every((w) => text.includes(w));
    });
    return fits.length > 0 ? [{ name, places: fits }] : [];
  });
}

/** The kinds whose ids begin like this one. */
const kindsOf = (id: string) =>
  KINDS.flatMap(({ own }) => (own?.begins.some((begin) => id.startsWith(begin)) ? [own] : []));

/** Where a place of that list is. Of what there is more than one of it is the closest one. */
export function spotOf(me: World, id: string): Spot | null {
  for (const kind of kindsOf(id)) {
    const one = kind.spot && kind.find(me, id);
    if (one !== undefined) return kind.spot?.(me, one) ?? null;
  }
  return id.startsWith("mall:") ? me.mallDoor(id) : me.shopDoor(id);
}

/** Puts them at a place of that list. */
export function teleport(me: World, id: string): boolean {
  for (const kind of kindsOf(id)) {
    const one = kind.find(me, id);
    if (one !== undefined) return kind.visit(me, one);
  }
  return id.startsWith("mall:") ? me.visitMall(id) : Boolean(me.visit(id));
}
