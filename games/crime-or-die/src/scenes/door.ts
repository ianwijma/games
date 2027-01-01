/**
 * Where the scenes take everything of the game from. The scenes of a pull request are played on that pull request and on its
 * base, each through its own door. So when code moves, only the paths in here change, and never a name. What is in a fingerprint is the other
 * half of the door, `shape.ts`. No other file in this folder imports the game: see `doorfiles.mjs`.
 *
 * Every list of scenes has its own part at the end, so that two who add to it do not meet. The rules: README.md.
 */
// biome-ignore-all lint/complexity/useLiteralKeys: only by `o["name"]` TypeScript lets us look at a private field, and checks its name.
import { createRandom, GameError } from "@games/game";
import { inBox } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import type { Jobs } from "../features/jobs/rules";
import type { JobId } from "../features/jobs/types";
import { Finder } from "../map/finder";
import { onMap } from "../map/stations";
import { type City, SPOT, SPOT_STRIDE, type Station } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { CREW, FOLK, lookOf } from "../people/folk";
import { feels as feelsOf } from "../play/feels";
import { beforeDoor } from "../play/indoors/doors";
import { Patrol } from "../play/patrol";
import type { Town } from "../play/town";
import type { World } from "../play/world";
import { visitAirport, visitMarina, visitStop } from "../play/world/visits";
import { LiveCity } from "../room/city";
import { weatherIn } from "../room/clock";
import { game } from "../room/game";
import type { Action as Asks } from "../room/head";
import { readWorld, type SavedWorld } from "../room/saved";
import { Page, type TestRoom } from "../room/testroom";
import type { Visitor } from "../room/visitor";
import type { Mood } from "../room/wire";
import { across, BAYS, BOARD } from "../shops/den";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Depot } from "../shops/roomparts";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { warehousesOf } from "../shops/warehouse";
import type { Weather } from "../sky/weather";
import type { Flow } from "../traffic/flow";
import type { Walker } from "../traffic/walker";
import { aheadOf } from "../traffic/ways";

// --- For the kit ---

export { STEP } from "../drive/car";
export { vehicleOf } from "../drive/vehicles";
export { makeCity } from "../map/generate";
export { defaults, type Settings } from "../map/settings";
export type { City } from "../map/types";
export { actionsOf } from "../play/actions";
export type { Loose } from "../play/loose";
export { PLAIN, testSpot } from "../play/testspot";
export type { Town } from "../play/town";
export type { Wish } from "../play/wish";
export type { World } from "../play/world";
export type { SavedWorld } from "../room/saved";
export { type Page, TestRoom } from "../room/testroom";
export { type Controls, readNear, type TownEvent } from "../room/wire";
export { MOVED, SHAPE } from "./shape";

/** What is loose in a town, what drives there by itself, and who walks there. The town of a page has the same. */
export const thingsIn = ({ loose, trailers, flow }: Town) => ({
  ...{ cars: loose, trailers, traffic: flow.bodies, walkers: flow.people.walkers },
});
/** The weather over a page before its first picture. Every new sky of the live page (`draw/weather.ts`) begins with the same one. */
export { clearSky } from "../sky/weather";
/**
 * That of a moment. `mood`: what a page knows of who changed the weather or the clock. The live page works it out in `Sky.move`:
 * `draw/weather.test.ts` holds the two together.
 */
export const skyAt = ({ settings }: LiveCity, moment: number, { sky, later }: Mood): Weather =>
  weatherIn(settings, moment, sky, later);
/** What a player on their own page feels of it. The live page calls the same function, first of all in `runPlay` of `draw/view.ts`. */
export const feels = ({ town }: World, weather: Weather) => feelsOf(town, weather);
/** Everybody who plays, as the town knows them. */
export const playersIn = ({ guests }: LiveCity) =>
  [...guests].map(([id, v]): readonly [object, string] => [v, id]);

/**
 * Only for a scene that asks for a warm city: works out at once what the game does when somebody comes near. That are the boats and
 * the tractors of every island, and who works where. Always in the same order, whatever was played there before.
 */
export function warmUp({ rounds, works }: Flow) {
  for (const work of [rounds.work(), works.work()]) while (!work.next().done);
}

// --- For every list ---

export { speedOf } from "../drive/car";
export { Finder } from "../map/finder";
export { hashText } from "../map/num";
export { ARMS, NONE, numberOfArm } from "../people/arms";
export { CREW, FOLK, lookOf } from "../people/folk";
export { homesOf } from "../play/homes";
export { freeShops, outside } from "../play/testshops";
export { roomOf } from "../shops/floors";
export type { Inside } from "../shops/inside";
export type { Unit } from "../shops/unit";
export { inUnit, onMapOf, unitsOf } from "../shops/units";
/**
 * The device of the owner loses its connection for so many seconds, as the runtime has it: nobody takes over, the city waits, and
 * nothing that somebody says gets there. Every page goes on with what it has. Then the same city goes on, and every page gets the whole
 * game again. `meanwhile`: halfway. What this leaves out of a session: README.md.
 */
export function ownerAway(room: TestRoom, seconds: number, meanwhile?: () => void) {
  const { live, pages } = room;
  room["up"].length = 0;
  // In place of the one of its class, until that is back.
  room["tick"] = () => {};
  try {
    room.run(seconds / 2);
    meanwhile?.();
    room.run(seconds / 2);
  } finally {
    Reflect.deleteProperty(room, "tick");
  }
  for (const map of [room["newest"], room["pending"]]) map.clear();
  for (const page of pages) {
    page.forget();
    page.mirror.epoch++;
    page.mirror.missed({ list: [...live.log], whole: true });
  }
}
/**
 * A guest loads their page again in the middle of a round. Their connection is gone for so many seconds, and the town has no controls of
 * them from the first moment on, as in the runtime. What comes back is a new page: it knows nothing, and what waited on the old one never
 * gets there. Of the head it only hears with a `Round`. The page of the owner has the city in it, so for that one there is `room.reload`.
 */
export function guestReloads(room: TestRoom, n: number, seconds: number) {
  const { live, pages, away } = room;
  const [owner, old] = [pages[0], pages[n]];
  if (!owner || !old || old === owner) throw new Error(`Player ${n} is no guest`);
  const { id } = old;
  const page = new Page(id, room["city"]);
  pages[n] = page;
  const [up, down] = [room["up"], room["down"]];
  for (const one of down.filter((m) => m.to === old)) down.splice(down.indexOf(one), 1);
  // Also what was on its way to the town, or that would be their newest controls for the whole break.
  for (const one of up.filter((m) => m.id === id)) up.splice(up.indexOf(one), 1);
  room["newest"].delete(id);
  away.add(id);
  room.run(seconds);
  away.delete(id);
  // What happened in between it never hears. What is gone comes as a list.
  room["pending"].delete(id);
  // In a session it is in the head, the same for everybody. After `room.reload` the page of the owner is new, and counts from 1 again.
  page.mirror.epoch = owner.mirror.epoch;
  page.mirror.missed({ list: [...live.log], whole: true });
}

// --- On the road (`road/`) ---

export { dealt } from "../features/garages/rules";
export { badgeOf, costOf, type Garage as TeamGarage, noGarage } from "../play/garage";
/** Where somebody stands who wants something with this place in the garage of a safehouse. */
export const beforeBay = (den: Unit, place: number): [x: number, y: number] => {
  const bay = BAYS[place];
  return onMapOf(den, across(den, 10), bay ? (bay.b0 + bay.b1) / 2 : 0);
};
export type { Wanted } from "../features/dealers/types";
export type { Dealer, Pad } from "../play/pads";
/** Everybody in a town who buys what is stolen, what they want today, and what they are busy with. */
export const buyersIn = (town: Town) => town.systems.dealers;
export { temperOf, toolOf } from "../people/temper";
/** Whoever sits in a car that somebody hit, and what they are up to now. */
export const driversIn = (town: Town) => town.systems.drivers;
export { pointAt } from "../map/along";
export { onMap } from "../map/stations";
export { RAIL_STRIDE, type Station } from "../map/types";
/** Somebody stands on a platform at once, or in the hall: `a` metres along that station and `b` metres from its middle. */
export function onPlatform(
  world: World,
  island: number,
  station: Station,
  a: number,
  b: number,
  kind: "platform" | "hall" = "platform",
) {
  const { travels, hero } = world;
  const { stop, floors } = station;
  const floor = floors.findIndex((f) => f.kind === kind && b >= f.b[0] && b <= f.b[1]);
  if (!travels || floor < 0) throw new Error(`No ${kind} there at stop ${stop}`);
  const walk = travels.walkOf(island, stop);
  const { x, y, at } = walk.onPlatform(station, floor, ...onMap(station, a, b));
  Object.assign(hero, { x, y, v: 0, down: 0, z: 0 });
  travels.now = { kind: "station", island, stop, walk, at };
}
/** Where somebody is on their way: nowhere, in a station (and on what they stand there), or on board. */
export const wayOf = ({ travels }: World): "street" | "ride" | "floor" | "way" | "rails" => {
  const now = travels?.now;
  return now?.kind === "station" ? now.at.on.kind : (now?.kind ?? "street");
};
/** Where somebody stands who reads what lies on the table with the jobs in a safehouse. */
export const beforeBoard = (den: Unit): [x: number, y: number] =>
  onMapOf(den, across(den, (BOARD.a0 + BOARD.a1) / 2), BOARD.b1 + 0.9);
/**
 * Somebody asks for a job on their screen, or says yes to one, and the game decides, as in a session without days. Null: they are in.
 * Otherwise what it says instead.
 */
export function asksJob(live: LiveCity, who: string, id: JobId): string | null {
  const random = createRandom(1);
  const config = { ...game.defaultConfig, mode: "roam" as const };
  const head = game.setup({ players: [], config, random, round: 1 });
  const seats = [...live.guests.keys()];
  const own = { world: live, tick: 0, random, seats, owner: "p0", timing: null };
  const ask: Asks = { type: "job", id, what: "join" };
  try {
    const scratch = game.createScratch(head, { tick: 0, seats });
    game.action?.(head, scratch, who, ask, { ...own, emit() {}, keep() {} });
    return null;
  } catch (e) {
    if (e instanceof GameError) return e.message;
    throw e;
  }
}
/** The job that the group does now, with its step and how much they brought. Null: none. */
export const jobIn = (town: Town) => town.systems.jobs.now;
/** All of the jobs of a town: who has one, how theirs stands, which cars are a part of it, and which of those nobody else can have. */
export const jobsOf = (town: Town): Jobs => town.systems.jobs;
/** The warehouse closest to a spot, and how its big door, its chain and the place for a van lie. */
export function depotOf(city: City, x: number, y: number): { hall: Unit; depot: Depot } {
  const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
  const [hall] = [...warehousesOf(city)].sort((p, q) => far(p) - far(q));
  const depot = hall && roomOf(hall).halls?.depot;
  if (!hall || !depot) throw new Error("No warehouse");
  return { hall, depot };
}
/** The bags with cash that lie somewhere, and what is in each. */
export const bagsIn = (town: Town) => town.systems.finds.bags;
/** All that lies there to pick up, where somebody took something, and a way to put something down. */
export const findsIn = (town: Town) => town.systems.finds;
/** The bags with cash that whoever plays there knows of, on their own page. */
export const bagsSeen = (town: Town) => town.systems.finds.marks;
/** The car park buildings that you can drive into. */
export const carParks = (world: World) => world.garages.all;
export { fencesOf } from "../traffic/fences";

// --- On the water (`water/`) ---

export { onLanding } from "../features/ferrycars/rules-lanes";
export { courseOf } from "../features/races/rules-course";
export type { Course, RaceSight } from "../features/races/types";
export { baysOf } from "../map/beaches";
export { type Flotsam, flotsamOf } from "../map/flotsam";
export { quaysOf, withQuays } from "../map/quays";
export { ROCKET } from "../play/flying";
export { fromShore, testShore } from "../play/testshore";
export { HELM, LADDER, SHIP, type Vessel } from "../play/vessel";
export type { Machine } from "../traffic/atwork";
export { CRAFT, LIES, onMapFrom } from "../traffic/ferries";
export type { Plank } from "../traffic/planks";

/**
 * The parts of a town that are about the water. When one of them moves, only its line changes, and no scene. The game works some of them
 * out at the first question, such as who buys boats. So each is only looked at when a scene takes it: take that one where it matters.
 */
export const waterOf = (town: Town) => ({
  get buyers() {
    return town.systems.dealers.all;
  },
  get ferries() {
    return town.flow.ferries;
  },
  get moored() {
    return town.stands.moored;
  },
  get oil() {
    return town.systems.oil;
  },
  get planks() {
    return town.ground.planks;
  },
  get rafts() {
    return town.systems.rafts;
  },
  get rounds() {
    return town.flow.rounds;
  },
  get ships() {
    return town.systems.ships;
  },
  get taken() {
    return town.stands.taken;
  },
  get wet() {
    return town.ground.wet;
  },
  get works() {
    return town.flow.works;
  },
});
/** What the page of somebody shows of a boat race. */
export const raceOf = (me: World) => me.race;
/** For a scene that asks what if: what of the game says another thing when they are in a race or beside one, and what it says then. */
export const inRace = (me: World, mine: boolean): [of: object, so: object] => [
  me.town.systems.races,
  { sight: () => ({ mine, phase: "counts" }) },
];
/** As if they had walked to where they are: who is suddenly somewhere else does not go along with a deck. */
export function walkedThere(me: World) {
  me["was"] = { x: me.hero.x, y: me.hero.y };
  me["stood"] = null;
}

// --- Crime and police (`law/`) ---

export { SQUAD } from "../features/army/rules-numbers";
export { Patrol, type Walker };

/** There is police in this world. The town and every page have to know it. */
export function policed({ live, pages }: TestRoom) {
  live.police = "normal";
  // The town asks for it in its next step, and a scene wants somebody right now.
  live.town.police.strength = "normal";
  for (const { mirror } of pages) mirror.systems.desk.strength = "normal";
}
/** No buses either. One that drives into the middle of it decides everything. */
export function withoutBuses({ flow }: Town) {
  Object.assign(flow, { services: [], bodies: flow.bodies.filter((b) => !b.service) });
}
/** The police want somebody this much, and know where they are. */
export const accuse = ({ police }: Town, who: Visitor, heat: number) => police.accuse(who, heat);
/** An officer in a station saw what this player did there. Only their own page knows that, and says it to the town. */
export const suspected = (me: World, heat: number) => me.town.systems.desk.suspects(me, heat);
/** What the police know about somebody. */
export const fileOn = ({ police }: Town, who: Visitor) => police.fileOf(who);
/** Every car of the police and the army, with who came in it. */
export const squadsIn = ({ police }: Town): readonly Patrol[] => police.units;
/** A car of theirs with its crew in it, that stands there and has nothing to do yet. */
export function squad(
  town: Town,
  name: string,
  crew: readonly (keyof typeof CREW)[],
  [x, y, dir]: readonly [x: number, y: number, dir: number],
): Patrol {
  const car = town.free(vehicleOf(name), [240, 240, 240], 0.4, x, y, dir);
  car.aboard = crew.map((kind, k) => lookOf(CREW[kind], k + 1));
  const unit = new Patrol(town.police);
  unit.adopt(car);
  town.police.units.push(unit);
  return unit;
}
/** So many metres from there, about that way, with room on both sides of a car and no building in between. */
export function openSpot(town: Town, at: { x: number; y: number }, far: number, to: number) {
  const walls = town.around(at.x, at.y)?.wallsAt(0) ?? [];
  for (let k = 0; k < 24; k++) {
    // A bit further to the left and to the right every time.
    const way = to + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * (Math.PI / 12);
    const spot = { x: at.x + Math.cos(way) * far, y: at.y + Math.sin(way) * far };
    const isFree = walls.every((w) => !inBox(w, spot.x, spot.y, 2.5));
    if (isFree && town.police.clear(spot, at)) return spot;
  }
  throw new Error("No open spot there");
}
/** They go after somebody. `out`: on foot, so they get out first. */
export function chases(town: Town, unit: Patrol, who: Visitor, out = false) {
  if (out) unit.leaveCar();
  unit.chase(fileOn(town, who));
}
/** Everybody who came in that car: what they are, and themselves when they are on the street. */
export const crewOf = ({ officers }: Patrol) =>
  officers.map(({ look, w }) => ({ kind: look.kind.name, w }));
/** The helicopter over the town, or null. */
export const flyingOver = ({ systems }: Town) => systems.helicopters.flying;
/** What burns: bottles on the street, squares of a floor, and the fires that the fire brigade knows. */
export const burning = ({ systems: { shells, fire } }: Town) => ({
  ...{ pools: shells.pools, floors: fire.spread.all, blazes: fire.spread.blazes },
});
/** Every building that burns does so for so many seconds more already. How long it takes until somebody calls stays as it is. */
export function burnsLonger({ systems }: Town, seconds: number) {
  for (const b of systems.fire.spread.blazes) b.since -= seconds;
}
/** Somebody on the street is on fire. */
export const isOnFire = ({ mess }: Town, w: Walker): boolean => mess.burns(w);
/** How often somebody pulled the trigger, or wanted to throw, and had nothing left. */
export const clicksOf = ({ fight }: World): number => fight.clicks;
/** The firefighters, also those who are in the building with their hose. */
export const firefightersIn = ({ flow }: Town) =>
  flow.people.walkers.filter((w) => w.kind.name === "firefighter");
/** What flies now and did not come down yet. */
export const inTheAir = ({ systems }: Town) => systems.shells.all;
/** The bodies that a page works out. */
export const dollsOn = ({ town }: World) => town.systems.ragdolls;
/** Everything that is broken or gone, by its name. */
export const goneIn = ({ stands }: Town): ReadonlySet<string> => stands.taken;
/** Somebody gets this weapon with a box of bullets, has nothing else, and holds it. */
export function arm({ fight }: World, id: (typeof ARMS)[number]["id"]) {
  fight.wear(ARMS.map((a) => (a.gun ? (a.id === id ? a.gun.box : NONE) : 0)));
  fight.take(numberOfArm(id));
}
/** How often somebody hit or shot. */
export const blowsOf = ({ fight }: World): number => fight.blows;
/** Nothing hurts them, or it does again. */
export function neverHurt({ vitals }: World, on: boolean) {
  vitals.endless.health = on;
}
/** Whether they stand at a bin that they can climb into. */
export const isAtBin = ({ hideout }: World): boolean => hideout.here() !== null;
/** The spikes on the road, and the bridges that are closed. */
export const spikesIn = ({ systems: { desk } }: Town) => ({
  ...{ strips: desk.strips, closed: desk.closed },
});
/** The middle of the road so many metres further on, for who drives straight on. Null: it ends before that. */
export const roadAhead = (
  { flow }: Town,
  from: { x: number; y: number; dir: number },
  far: number,
) => aheadOf(flow, from, far);
/**
 * On a road that leads to a bridge, nearly straight on: so many metres before the spot where the police close it, and which way they
 * drive there.
 */
export function beforeBridge({ flow, police }: Town, far: number) {
  for (const { x, y, dx, dy } of police.blocks.ends) {
    const at = aheadOf(flow, { x, y, dir: Math.atan2(-dy, -dx) }, far);
    if (!at || Math.hypot(at.x - x, at.y - y) < far * 0.97) continue;
    return { x: at.x, y: at.y, dir: Math.atan2(-at.dy, -at.dx) };
  }
  throw new Error("No straight road to a bridge");
}
/** On a road that runs east, so many metres from a police station, with room for a patrol car behind it. */
export function nearStation(city: City, far: number): { x: number; y: number } {
  const finder = new Finder(city);
  const isOpen = (x: number, y: number) =>
    [-13, -9, -5, 0, 5, 8].every((d) => [-2, 0, 2].every((s) => !finder.blockAt(x + d, y + s)));
  for (const { places } of city.islands) {
    for (const p of places) {
      if (p.kind !== "police") continue;
      const round = (r: number) =>
        Array.from({ length: 72 }, (_, k) => (k / 72) * Math.PI * 2).map((way) => ({
          ...{ x: p.x + Math.cos(way) * r, y: p.y + Math.sin(way) * r },
        }));
      // Of some stations the road is so far away that a patrol only drives past it.
      if (!round(19).some(({ x, y }) => !finder.blockAt(x, y))) continue;
      const spot = [0, 4, 8, 12].flatMap((d) => round(far + d)).find(({ x, y }) => isOpen(x, y));
      if (spot) return spot;
    }
  }
  throw new Error("No open road close to a police station");
}
/** Metres to the closest police station. */
export function farFromStation({ police }: Town, at: { x: number; y: number }): number {
  const to = police.stationNear(at);
  return to ? Math.hypot(to.x - at.x, to.y - at.y) : Number.POSITIVE_INFINITY;
}
/** Right before every big bin on the ground, on the open side of its lid. */
export const binsOf = ({ islands }: City): readonly { x: number; y: number }[] =>
  islands.flatMap(({ spots, spotKind }) =>
    Array.from(spotKind).flatMap((kind, s) => {
      const [x = 0, y = 0, dx = 0, dy = 0, h = 0] = spots.subarray(s * SPOT_STRIDE);
      return kind === SPOT.dumpster && h < 0.5 ? [{ x: x + dy * 1.3, y: y - dx * 1.3 }] : [];
    }),
  );
/** Somebody who only stands there. */
export function bystander({ flow }: Town, x: number, y: number, kind = "walker"): Walker {
  const look = FOLK.find((k) => k.name === kind);
  const w = look && flow.people.join(x, y, lookOf(look, 7919));
  if (!w) throw new Error("No room for anybody there");
  return Object.assign(w, { state: "stand" as const, left: 60, x, y });
}

// --- Indoors and money (`indoors/`) ---

// What `round.ts` needs. Those of the safehouses are below.
export { createRandom, GameError } from "@games/game";
export { ready as readySquares } from "@games/wheels/slots";
export * as blackjack from "../casino/blackjack";
export * as board from "../casino/board";
export { NUMBERS } from "../casino/boards";
export * as claw from "../casino/claw";
export * as crooks from "../casino/crooks";
export * as dice from "../casino/dice";
export * as dome from "../casino/dome";
export type { GameName } from "../casino/games";
export { levelOf } from "../casino/house";
export * as poker from "../casino/poker";
export * as pusher from "../casino/pusher";
export * as score from "../casino/score";
export { dealersOf, placesOf } from "../casino/seats";
export * as slots from "../casino/slots";
export type { TableView } from "../casino/table";
export * as wheel from "../casino/wheel";
export { searchSpot } from "../features/burglary/rules";
export { todayOf } from "../features/jobs/round";
export { JOB_IDS } from "../features/jobs/rules-list";
export type { JobId } from "../features/jobs/types";
export { HELP_TIME, HOSPITAL } from "../people/health";
export { hasTill, isShut } from "../play/tills";
export { game, type Scratch } from "../room/game";
export type { Action, Head } from "../room/head";
export { tellsPage } from "../room/tells";
export { bankDoor, banksOf } from "../shops/bank";
export { across, denDoor, densOf } from "../shops/den";
export { levelsOf, towerOf } from "../shops/floors";
export { warehousesOf } from "../shops/warehouse";
/** Somebody is in this shop or on this floor now, on their own page. They have to stand close to it already. */
export function goesIn(me: World, { key, title }: Inside["unit"]): Inside {
  const shop = me.shops.get(key);
  if (!shop) throw new Error(`${title.name} is not furnished yet`);
  me.inside = shop;
  return shop;
}
/** Somebody called the police about them, and told what they look like. They are not there yet. */
export const isSought = ({ police }: Town, who: Visitor): boolean => police["sought"].has(who);
/** What the dice in all casinos of a town begin with. In a session the game throws it before anybody can play. */
export function secretOf({ systems }: Town, secret: number) {
  systems.casinos.secret = secret;
}
/** How it stands at the table where somebody plays, as their own page has it. */
export const tableOf = <T>({ table }: World): T => {
  if (!table) throw new Error("They do not play");
  return table as T;
};

// --- The long evening, the bots, and what always holds (`evening.ts`, `bots.ts`, `always.ts`) ---

/** Where the game itself can put somebody, as its cheats do. False: there is no such place in this city. */
export const SENDS = {
  airport: (me) => visitAirport(me),
  arcade: (me) => sendsToShop(me, "tokeneffort"),
  backroom: (me) => sendsToShop(me, "foldsons"),
  bank: (me) => sendsToBuilding(me, me.banks),
  boats: (me) => me.marinas.slice(0, 1).some((m) => visitMarina(me, m.n)),
  bus: (me) => visitStop(me, "bus"),
  cart: (me) => me.visitCart("cart-hotdog"),
  casino: (me) => ["embezzagio", "fulllouse"].some((kind) => sendsToShop(me, kind)),
  chop: (me) => me.visitDealer("chop"),
  coffee: (me) => sendsToShop(me, "coffee"),
  guns: (me) => sendsToShop(me, "guns"),
  hospital: (me) => sendsToBuilding(me, me.hospitals),
  hotel: (me) => sendsToBuilding(me, me.hotels),
  mall: (me) => sendsToBuilding(me, me.malls),
  metro: (me) => visitStop(me, "metro"),
  police: (me) => sendsToBuilding(me, me.stations),
  ship: (me) => me.cargoShips.slice(0, 1).some((s) => me.visitShip(s.id)),
  slots: (me) => sendsToShop(me, "lemons"),
  street: (me) => me.visitPavement(me.hero.x, me.hero.y),
  supermarket: (me) => sendsToShop(me, "supermarket"),
  tram: (me) => visitStop(me, "tram"),
  warehouse: (me) => sendsToBuilding(me, me.warehouses),
} satisfies Record<string, (me: World) => boolean>;
export type Place = keyof typeof SENDS;
/** Before the door, with their face to it. */
const sendsToShop = (me: World, kind: string) => me.visit(kind) !== null;
const sendsToBuilding = (me: World, all: readonly Unit[]) =>
  all.slice(0, 1).some((u) => me.visitMall(u.key));
/** What somebody could walk or drive to: cars, doors, people on the street, and what lies there. The closest are not first. */
export function aroundThem({ near, town }: World): { x: number; y: number }[] {
  return [
    ...near.kerbs.filter((k) => k.what === "car"),
    ...town.loose,
    ...near.doors.map(beforeDoor),
    ...town.flow.people.walkers,
    ...town.systems.finds.all,
  ];
}
type Rect = { a0: number; a1: number; b0: number; b1: number; less?: number };
/** How many metres a spot is inside a box of a room. Below zero: beside it. */
const inRect = ({ a0, a1, b0, b1, less = 0 }: Rect, a: number, b: number) =>
  Math.min(a - a0, a1 - a, b - b0, b1 - b) - less;
/**
 * How many metres somebody is in a wall, on their own page. Null: they are in none, or walls do not stop them now, because they sit
 * somewhere, fly, climb, or stand in a station. It only looks at what the game worked out already.
 */
export function deepInWall(me: World): number | null {
  const { hero, inside } = me;
  const isBusy = me.seat || me.inBed || me.binned || me.held || me.climbPart !== null;
  if (isBusy || me["hoist"] || me["lifting"] || me["machines"].run) return null;
  if (hero.car || hero.rides || hero.down > 0 || hero.z > 0 || hero.vz > 0) return null;
  const deep = (all: readonly number[]) => all.reduce((most, d) => Math.max(most, d), 0) || null;
  if (inside) {
    const { a, b } = inside.toRoom(hero.x, hero.y);
    const doors = inside["left"].filter((p) => !p.rope && !(p.lock && inside.isOpen(p.lock)));
    return deep([...(inside["closed"] ?? []), ...doors].map((w) => inRect(w, a, b)));
  }
  if (me.away) return null;
  const walls = me.near.wallsAt(hero.h).filter((w) => !w.bar);
  const depths = walls.map((w) => {
    const [dx, dy, c, s] = [hero.x - w.x, hero.y - w.y, Math.cos(w.dir), Math.sin(w.dir)];
    const [a, b] = [Math.abs(dx * c + dy * s), Math.abs(dy * c - dx * s)];
    return Math.min(w.long / 2 - a, w.wide / 2 - b);
  });
  return deep(depths);
}
/** The copy of every city in which saves are tried out, by its code. */
const copies = new Map<string, City>();
/**
 * A save of this room, and the save that the city makes which comes out of it: once before anybody is there, and once with everybody
 * back. Nothing of the room itself changes, and it is a copy of the city, so nothing is worked out sooner than it would be.
 */
export function savedAgain(
  { live, pages }: TestRoom,
  /** Without its harbours: that of the room has them, and a copy of that one would get them twice. */
  raw: City,
): { was: SavedWorld; empty: SavedWorld; back: SavedWorld } {
  // As it lies in the browser: text, and checked when it comes back.
  const kept = (city: LiveCity) => readWorld(JSON.parse(JSON.stringify(city.save())));
  const was = kept(live);
  const city = copies.get(raw.code) ?? { ...raw };
  copies.set(raw.code, city);
  const again = new LiveCity(city, live.settings, was.time);
  again.load(was);
  // Its traffic has no clock yet, and what was taken out of it is only away until a moment on that clock.
  again.flow.advance(was.time, []);
  const empty = kept(again);
  again.seats = pages.map((p) => p.id);
  for (const { id } of pages) again.join(id);
  return { was, empty, back: kept(again) };
}
