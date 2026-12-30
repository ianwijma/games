/**
 * The only file of the scenes that imports the game. The scenes of a pull request are played on that pull request and on its
 * base, each through its own door. So when code moves, only the paths in here change, and never a name.
 *
 * Every list of scenes has its own part below, so that two who add to it do not meet. The rules: README.md.
 */
import type { World } from "../play/world";
import type { Page } from "../room/testroom";

// --- For the kit ---

export { STEP } from "../drive/car";
export { vehicleOf } from "../drive/vehicles";
export { type City, defaults, makeCity, type Settings } from "../map/index";
export { actionsOf } from "../play/actions";
export { PLAIN, testSpot } from "../play/testspot";
export type { Dropped, Loose, Town } from "../play/town";
export type { Wish, World } from "../play/world";
export type { SavedWorld } from "../room/saved";
export { type Page, TestRoom } from "../room/testroom";
export { type Near, readNear, type TownEvent } from "../room/wire";
export type { Body } from "../traffic/flow";
export type { Walker } from "../traffic/people";

/** Who plays, as their own page has them. A field that moves in the game keeps its name here. */
export const playerOn = ({ me }: Page) => ({
  ...{ hero: me.hero, vitals: me.vitals, law: me.law, gear: me.gear, armed: me.fight.armed },
  ...{ money: me.score, shop: me.shop, arrested: me.arrested, binned: me.binned },
  sits: me.seat !== null,
});
/** What is loose in a town, what drives there by itself, and who walks there. The town of a page has the same. */
export const thingsIn = ({ loose, trailers, flow }: World["town"]) => ({
  ...{ loose, trailers, bodies: flow.bodies, walkers: flow.people.walkers },
});

// --- For every list ---

export { speedOf } from "../drive/car";
export { Finder, hashText } from "../map/index";
export { ARMS, NONE, numberOfArm } from "../play/arms";
export { freeShops, outside } from "../play/testshops";
export { homesOf } from "../room/homes";
export { roomOf } from "../shops/floors";
export type { Inside } from "../shops/inside";
export { inUnit, onMapOf, type Unit, unitsOf } from "../shops/units";
export { CREW, FOLK, lookOf } from "../traffic/folk";

// --- On the road (`road/`) ---

// --- On the water (`water/`) ---

export { fromShore, testShore } from "../play/testshore";

// --- Crime and police (`law/`) ---

export { Patrol } from "../play/patrol";

// --- Indoors and money (`indoors/`) ---

export { denDoor, densOf } from "../shops/den";
