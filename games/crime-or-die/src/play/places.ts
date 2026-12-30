/**
 * Every place of the city you can pick from a list: malls, hotels, shops by what they sell, stops. One list for
 * all that does something with a place (row 283): the phone leads you there, and the cheat app puts you there. Later
 * it also says which tram to take. No screen.
 */
import type { System } from "../map/index";
import { bankDoor } from "../shops/bank";
import { VENDORS } from "../shops/carts";
import { civicDoor } from "../shops/civic";
import { denDoor } from "../shops/den";
import { SHOP_KINDS } from "../shops/kinds";
import { GROUPS, sortOf } from "../shops/sorts";
import type { Unit } from "../shops/units";
import { beforeGate } from "../shops/warehouse";
import type { Dealer } from "./dealers";
import { goalOf } from "./hitlist";
import { JOBS } from "./jobs";
import { labelOf } from "./wanted";
import type { World } from "./world";

export interface Place {
  /** What it is called in this list, the same for as long as the city is there. */
  id: string;
  name: string;
  /** What it is, in plain words: most names are jokes. */
  sort?: string | undefined;
}
export interface PlaceGroup {
  name: string;
  places: Place[];
}
export interface Spot {
  x: number;
  y: number;
  /** Who is there, when it is a friend: then it moves. */
  friend?: string;
  /** The number of a bag with cash that lies there: somebody else can take it. */
  bag?: number;
}

/** Who buys stolen things: around the corner, and in the harbour for more. */
const BUYERS: readonly (readonly [Dealer, string])[] = [
  ["chop", "Closest chop shop, for cars and vans"],
  ["export", "Export crane, for cars"],
  ["press", "Car press, for wrecks"],
  ["loads", "Shed for lorries and machines"],
  ["dock", "Buyer of boats, at a pier"],
];
const STOPS: readonly (readonly [System, string])[] = [
  ["bus", "Bus"],
  ["tram", "Tram"],
  ["metro", "Metro"],
  ["express", "Elevated train"],
  ["train", "Train to another island"],
];
/** How many banks and warehouses are in the list. Further away nobody brings their cash. */
const MOST_BANKS = 4;
const MOST_MARINAS = 3;
const floors = (n: number | undefined) => `${n ?? 1} floor${n === 1 ? "" : "s"}`;

/** The shops by kind, the same in every city. */
const SHOPS: readonly PlaceGroup[] = GROUPS.map(([name, sorts]) => ({
  name,
  // In the order of the words, so all gun shops come before the army surplus.
  places: sorts.flatMap((sort) =>
    SHOP_KINDS.filter((kind) => sortOf({ kind }) === sort).map(({ id, name: own }) => {
      return { id, name: own, sort };
    }),
  ),
}));

/** How far that is: "80 m", "1.2 km". */
export const farText = (metres: number): string =>
  metres < 995 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;

/** What a bag with cash is called, wherever you can pick one. */
export const bagName = (much: number): string => `Bag with $${much.toLocaleString("en")}`;
/** Every bag with cash that lies somewhere, the closest first: those they dropped themselves, or those of the others. */
export function bagsOf({ town, hero }: Pick<World, "town" | "hero">, mine: boolean): PlaceGroup {
  const places = town.bags
    .filter((b) => b.mine === mine)
    .map((b) => ({ ...b, far: Math.hypot(b.x - hero.x, b.y - hero.y) }))
    .sort((a, b) => a.far - b.far)
    .map(({ id, much, far }) => ({ id: `bag-${id}`, name: bagName(much), sort: farText(far) }));
  return { name: mine ? "Your bags" : "Bags of the others", places };
}
/** Who plays along, and how far away they are now. */
export function friendsOf({ friends, hero }: Pick<World, "friends" | "hero">): PlaceGroup {
  const places = friends.map((f) => {
    const sort = farText(Math.hypot(f.x - hero.x, f.y - hero.y));
    return { id: `friend-${f.id}`, name: f.name, sort };
  });
  return { name: "Friends", places };
}

/** How many container ships are in the list. */
const MOST_SHIPS = 3;
/** Where a cheat puts them, and nobody finds the way to: onto a container ship that sails (feedback 338). The closest one first. */
export function shipsOf(world: Pick<World, "cargoShips">): PlaceGroup {
  const places = world.cargoShips.slice(0, MOST_SHIPS).map(({ id, far }, k) => {
    return { id: `ship-${id}`, name: `Container ship ${k + 1}, on deck`, sort: farText(far) };
  });
  return { name: "Container ships", places };
}

/** What comes and goes while they look at the list. Their own bags are at the very top of it (feedback 277). */
export const movingOf = (world: World): PlaceGroup[] =>
  [bagsOf(world, true), friendsOf(world), bagsOf(world, false)].filter((g) => g.places.length > 0);

/**
 * All other places, what you visit most at the top. Which hotels are the closest changes while they walk.
 */
export function placesOf(
  world: Pick<
    World,
    | ("malls" | "hotels" | "banks" | "dens" | "stations" | "hospitals" | "warehouses" | "boats")
    | "prisons"
    | ("ownCars" | "givers" | "wanted" | "hits" | "marinas")
  > & {
    ownBoat?: World["ownBoat"];
    landings?: World["landings"];
    hero: { x: number; y: number };
    railway?: boolean;
  },
): PlaceGroup[] {
  const [guns, ...shops] = SHOPS as [PlaceGroup, ...PlaceGroup[]];
  const list = (name: string, places: Place[]): PlaceGroup => ({ name, places });
  const { malls, hotels, hero } = world;
  /** One of these, with how far its front door is. */
  const by = (door: (u: Unit) => [number, number]) => (u: Unit) => {
    const [x, y] = door(u);
    return { id: u.key, name: u.title.name, sort: farText(Math.hypot(x - hero.x, y - hero.y)) };
  };
  return [
    list(
      "Your cars",
      world.ownCars.map(({ place, name, x, y }) => {
        return { id: `own-${place}`, name, sort: farText(Math.hypot(x - hero.x, y - hero.y)) };
      }),
    ),
    list(
      "Your boat",
      (world.ownBoat ? [world.ownBoat] : []).map(({ name, x, y }) => {
        return { id: "own-boat", name, sort: farText(Math.hypot(x - hero.x, y - hero.y)) };
      }),
    ),
    // Two of them, the closest one first: it takes cars too, so it stands apart from the stops.
    list(
      "Ferry, for you and your car",
      (world.landings ?? [])
        .map((l) => ({ ...l, far: Math.hypot(l.x - hero.x, l.y - hero.y) }))
        .sort((a, b) => a.far - b.far)
        .map(({ n, to, far }) => {
          return { id: `ferry-${n}`, name: `Ferry to ${to}`, sort: farText(far) };
        }),
    ),
    list(
      "Your hit list",
      world.hits.flatMap((hit, k) => {
        const goal = goalOf(hit);
        if (!goal) return [];
        const far = farText(Math.hypot(goal.x - hero.x, goal.y - hero.y));
        return [{ id: `hit-${k}`, name: goal.name, sort: far }];
      }),
    ),
    list(
      "Jobs of today",
      world.givers.map(({ id, name, x, y }) => {
        const far = farText(Math.hypot(x - hero.x, y - hero.y));
        return { id: `giver-${id}`, name: `${name}: ${JOBS[id].name}`, sort: far };
      }),
    ),
    list(
      "Wanted cars",
      world.wanted.map(({ name, area, x, y }) => {
        const far = farText(Math.hypot(x - hero.x, y - hero.y));
        return { id: `wanted-${name}`, name: labelOf(name), sort: `${area}, ${far}` };
      }),
    ),
    list("Safehouses", world.dens.map(by((u) => denDoor(u)))),
    list("Closest banks", world.banks.slice(0, MOST_BANKS).map(by(bankDoor))),
    // The places with many boats first, and then single ones close by (feedback 291).
    list("Boats", [
      ...world.marinas.slice(0, MOST_MARINAS).map(({ n, name, left, far }) => {
        return { id: `marina-${n}`, name: `${name}, ${left} boats`, sort: farText(far) };
      }),
      ...world.boats().map(({ key, label, x, y }) => {
        const sort = farText(Math.hypot(x - hero.x, y - hero.y));
        return { id: `boat-${key}`, name: label, sort };
      }),
    ]),
    list("Hospitals", world.hospitals.map(by(civicDoor))),
    list("Police stations", world.stations.map(by(civicDoor))),
    // By its lodge: that is where you get in.
    list(
      "Prison",
      world.prisons.filter((u) => u.mall?.civic?.site.id === "prison-gate").map(by(civicDoor)),
    ),
    list(
      "Malls",
      malls.map((u) => ({ id: u.key, name: u.title.name, sort: floors(u.mall?.levels) })),
    ),
    list(
      "Closest hotels",
      hotels.map((u) => ({ id: u.key, name: u.title.name, sort: floors(u.mall?.levels) })),
    ),
    guns,
    list("Closest stop", [
      // Not every map has a railway.
      ...STOPS.filter(([system]) => system !== "train" || world.railway).map(([system, name]) => {
        return { id: `stop-${system}`, name };
      }),
      { id: "airport", name: "Airport" },
    ]),
    list(
      "Sell what you stole",
      BUYERS.map(([what, name]) => ({ id: `buyer-${what}`, name })),
    ),
    list(
      "Closest warehouses",
      world.warehouses.slice(0, MOST_BANKS).map(by((u) => beforeGate(u, 4))),
    ),
    ...shops,
    list(
      "Food carts",
      VENDORS.map(({ id, name }) => ({ id, name })),
    ),
  ].filter((g) => g.places.length > 0);
}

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

const friendOf = (world: World, id: string) => world.friends.find((f) => `friend-${f.id}` === id);
const bagOf = (world: World, id: string) => world.town.bags.find((b) => `bag-${b.id}` === id);
const landingOf = (world: World, id: string) => world.landings.find((l) => `ferry-${l.n}` === id);
const hitOf = (world: World, id: string) => {
  const hit = world.hits.find((_, k) => `hit-${k}` === id);
  return hit ? goalOf(hit) : null;
};

/** Where a place of that list is. Of what there is more than one of it is the closest one. */
export function spotOf(world: World, id: string): Spot | null {
  const { x, y } = world.hero;
  const friend = friendOf(world, id);
  if (friend) return { x: friend.x, y: friend.y, friend: friend.id };
  const bag = bagOf(world, id);
  if (bag) return { x: bag.x, y: bag.y, bag: bag.id };
  if (id === "own-boat") return world.ownBoat;
  const own = world.ownCars.find((c) => `own-${c.place}` === id);
  if (own) return { x: own.x, y: own.y };
  const hit = hitOf(world, id);
  if (hit) return { x: hit.x, y: hit.y };
  const giver = world.givers.find((g) => `giver-${g.id}` === id);
  if (giver) return { x: giver.x, y: giver.y };
  const wish = world.wanted.find((c) => `wanted-${c.name}` === id);
  if (wish) return { x: wish.x, y: wish.y };
  const stop = STOPS.find(([system]) => `stop-${system}` === id);
  if (stop) return world.travels?.closest(stop[0], x, y) ?? null;
  const buyer = BUYERS.find(([what]) => `buyer-${what}` === id);
  if (buyer) return world.closestDealer(buyer[0]);
  if (id.startsWith("boat-")) return world.boatAt(id.slice(5));
  if (id.startsWith("marina-")) return world.marinaAt(Number(id.slice(7)));
  const landing = landingOf(world, id);
  if (landing) return { x: landing.x, y: landing.y };
  if (id === "airport") return world.airportSpot();
  if (id.startsWith("cart-")) return world.cartSpot(id);
  return id.startsWith("mall:") ? world.mallDoor(id) : world.shopDoor(id);
}

/** Puts them at a place of that list. */
export function teleport(world: World, id: string): boolean {
  const friend = friendOf(world, id);
  if (friend) return world.visitPavement(friend.x, friend.y);
  const bag = bagOf(world, id);
  if (bag) return world.visitPavement(bag.x, bag.y);
  const { ownBoat: boat } = world;
  if (id === "own-boat") return boat ? world.visitSpot(boat.x, boat.y) : false;
  const own = world.ownCars.find((c) => `own-${c.place}` === id);
  if (own) return world.visitPavement(own.x, own.y);
  const hit = hitOf(world, id);
  if (hit) return world.visitPavement(hit.x, hit.y);
  const giver = world.givers.find((g) => `giver-${g.id}` === id);
  if (giver) return world.visitPavement(giver.x + giver.dx, giver.y + giver.dy);
  const wish = world.wanted.find((c) => `wanted-${c.name}` === id);
  if (wish) return world.visitPavement(wish.x, wish.y);
  const stop = STOPS.find(([system]) => `stop-${system}` === id);
  if (stop) return world.visitStop(stop[0]);
  const buyer = BUYERS.find(([what]) => `buyer-${what}` === id);
  if (buyer) return world.visitDealer(buyer[0]);
  if (id.startsWith("boat-")) return world.visitBoat(id.slice(5));
  if (id.startsWith("marina-")) return world.visitMarina(Number(id.slice(7)));
  const landing = landingOf(world, id);
  if (landing) return world.visitSpot(landing.x, landing.y);
  if (id.startsWith("ship-")) return world.visitShip(id.slice(5));
  if (id === "airport") return world.visitAirport();
  if (id.startsWith("cart-")) return Boolean(world.visitCart(id));
  if (id.startsWith("mall:")) return world.visitMall(id);
  return Boolean(world.visit(id));
}
