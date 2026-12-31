/**
 * What somebody can do where they are, besides walking, driving and hitting. Every action has a place of its own on the
 * wheel, always the same one (row 339). No screen: `designer/actionwheel.tsx` has that.
 */
import { speedOf } from "../drive/car";
import { carOf } from "./guest";
import type { Does } from "./keys";
import { fellIn } from "./sinking";
import { isShip } from "./vessel";
import { JUMP, type World } from "./world";

/** With the clock, from the top. Weapons are always there, and open a wheel of their own. */
export const PLACES = [
  "weapons",
  "transit",
  "vehicle",
  "deal",
  "pick up",
  "put down",
  "friend",
  "machine",
] as const;
export type Place = (typeof PLACES)[number];

/** The picture of an action. */
export type Sign =
  | ("tram" | "car" | "seat" | "out" | "sell" | "bank" | "bag" | "put" | "rob")
  | ("crane" | "down" | "trailer" | "wheel" | "play" | "cough" | "sack" | "gate" | "ladder")
  | ("report" | "talk" | "belt" | "helmet" | "hatch" | "race" | "anchor");

export interface Action {
  place: Exclude<Place, "weapons">;
  sign: Sign;
  /** What it says in full, and what fits below its picture on the wheel. */
  label: string;
  short: string;
  act: () => void;
  /** The key that does it, for who has a keyboard: see `keys.ts`. */
  key?: "use" | "deal" | "arms" | "drop" | "rob" | "wear" | "moor";
  /** More than one of the same, such as a train on each side of a platform. They open a wheel of their own. */
  more?: { label: string; act: () => void }[];
  /** It is there, but not now: the label says why. */
  off?: boolean;
  /** Never by a short tap: it is rare, or they would be sorry. */
  rare?: boolean;
}

const dollars = (n: number) => `$${n.toLocaleString("en")}`;

/** Everything they can do now. What they most likely want comes first (row 340). */
export function actionsOf(world: World): Action[] {
  const { hero, machines } = world;
  const all: Action[] = [];
  // While they play the whole screen is about that: see `designer/casino.tsx`.
  if (world.helpless || world.held || world.seat) return all;
  // From in there they can do nothing else.
  if (world.binned) {
    const says = { label: "Climb out of the bin", short: "Climb out", key: "use" } as const;
    return [{ place: "machine", sign: "out", ...says, act: () => void world.hideout.climbsOut() }];
  }

  if (world.bagHere()) {
    const says = { label: "Pick up the bag", short: "Pick up" };
    all.push({ place: "pick up", sign: "bag", ...says, key: "use", act: () => world.pickUp() });
  }
  const can = carOf(hero) ? "none" : (world.job?.can ?? "none");
  // What the job is about comes before everything else here.
  if (can === "take" || can === "load") {
    const says =
      can === "take"
        ? { label: "Take a sack", short: "Take" }
        : { label: `Put it in the ${world.job?.into ?? "car"}`, short: "Load" };
    all.push({ place: "pick up", sign: "sack", ...says, key: "use", act: () => world.handles() });
  }
  const stock = can === "none" ? world.stockHere() : null;
  if (stock) {
    const says = { label: stock.label, short: "Load", key: "use" } as const;
    all.push({ place: "pick up", sign: "sack", ...says, act: () => world.loadsUp() });
  }
  if (can === "put") {
    const own = { label: "Put the sack down", short: "Put down", rare: true };
    all.push({ place: "put down", sign: "put", ...own, key: "drop", act: () => world.handles() });
  }
  const ladder = world.ladder();
  if (ladder && !ladder.low) {
    const own = { label: "Climb on board", short: "Climb up", key: "use" } as const;
    all.push({ place: "transit", sign: "ladder", ...own, act: () => world.climbAboard() });
  }
  if (world.floating()) {
    const own = { label: "Pull the container open", short: "Open it", key: "use" } as const;
    all.push({ place: "pick up", sign: "sack", ...own, act: () => world.pullsOpen() });
  }
  const over = world.alongside();
  if (over) {
    const says = { label: `Jump over to the ${over.label}`, short: "Jump over" };
    const own = { place: "transit", sign: "car", ...says, key: "use" } as const;
    all.push({ ...own, act: () => world.jumpsOver() });
  }
  const hatch = world.waterDoor();
  if (hatch) {
    const says = world.inside
      ? { label: "Down to the water", short: "To the water" }
      : { label: `Into ${hatch.unit.title.name}`, short: "Safehouse" };
    const own = { place: "transit", sign: "hatch", ...says, key: "use" } as const;
    all.push({ ...own, act: () => world.usesWaterDoor() });
  }
  if (world.gateHere()) {
    const own = { label: "Open the big door", short: "Open", key: "use" } as const;
    all.push({ place: "machine", sign: "gate", ...own, act: () => world.openGate() });
  }
  const lines = world.choices();
  const boards = world.boards() !== null;
  const [line] = lines;
  const rides = (): Action[] => {
    if (!line) return [];
    const off = line.label === "Get off";
    const says = { label: line.label, short: off ? "Get off" : "Get on" };
    const more = lines.length > 1 && { more: lines };
    const sign = off ? "out" : "tram";
    return [{ place: "transit", sign, ...says, key: "use", act: line.act, ...more }];
  };
  if (boards) all.push(...rides());
  const much = world.teller();
  if (much !== null) {
    const off = much === 0;
    const label = off ? "No cash on you" : `Bank ${dollars(much)}`;
    const says = { label, short: off ? "Bank" : label, key: "deal" } as const;
    all.push({ place: "deal", sign: "bank", ...says, off, act: () => world.deposit() });
  }
  if (world.canRead()) {
    const says = { label: "See how the day went", short: "The day", key: "use" } as const;
    all.push({ place: "machine", sign: "report", ...says, act: () => world.reads() });
  }
  const offers = world.offers();
  if (offers) {
    const label = offers === "board" ? "Look at the jobs" : `Talk to ${offers.name}`;
    const says = { label, short: offers === "board" ? "Jobs" : "Talk", key: "use" } as const;
    all.push({ place: "machine", sign: "talk", ...says, act: () => world.talks() });
  }
  const { race } = world;
  if (race?.mine) {
    if (race.phase === "asks") {
      const says = { label: "Start the race now", short: "Start now", key: "deal" } as const;
      all.push({ place: "deal", sign: "race", ...says, act: () => world.asksRace("go") });
    } else if (race.phase !== "over") {
      const own = { label: "Give up the race", short: "Give up", rare: true };
      all.push({ place: "deal", sign: "race", ...own, act: () => world.asksRace("stop") });
    }
  } else if (world.canRace) {
    const joins = race?.phase === "asks";
    const says = { label: joins ? "Join the race" : "Race around the buoys", short: "Race" };
    const act = () => world.asksRace("race");
    const alone = { label: "Against the clock", act: () => world.asksRace("clock") };
    const more = joins ? {} : { more: [{ label: "Against other boats", act }, alone] };
    all.push({ place: "deal", sign: "race", ...says, key: "deal", act, ...more });
  }
  const sale = world.sale();
  if (sale) {
    const off = sale.price === null;
    const says = { label: sale.label, short: sale.price === null ? "Sell" : dollars(sale.price) };
    all.push({ place: "deal", sign: "sell", ...says, key: "deal", off, act: () => world.sell() });
  }
  if (world.canTakeWheel()) {
    const says = { label: "Take the wheel", short: "Drive", key: "arms" } as const;
    all.push({ place: "machine", sign: "wheel", ...says, act: () => world.takeWheel() });
  }
  const car = carOf(hero);
  if (car) {
    // Out of a car that drives it hurts. From the wheel of a ship they only step on its deck.
    const ship = isShip(car);
    const rare = speedOf(car) > JUMP && !ship && !fellIn(car);
    const label = ship ? "Let go" : rare ? "Jump out" : "Get out";
    const own = { label, short: label, rare };
    all.push({ place: "vehicle", sign: "out", ...own, key: "use", act: () => world.leave() });
  }
  const wears = world.canWear();
  // Where they pick something up when they are on their feet. In a car there is nothing to pick up.
  if (wears && !all.some((a) => a.place === "pick up")) {
    const { what, on } = wears;
    const belt = what === "belt";
    const off = belt ? "Take your seatbelt off" : "Take your helmet off";
    const label = on ? off : belt ? "Put your seatbelt on" : "Put a helmet on";
    const short = belt ? (on ? "Belt off" : "Seatbelt") : on ? "Helmet off" : "Helmet";
    // Nobody takes it off by accident.
    const own = { sign: what, label, short, key: "wear", rare: on } as const;
    all.push({ place: "pick up", ...own, act: () => world.wear() });
  }
  const door = world.within();
  if (door) {
    const short = door.helm ? "Steer" : door.along ? "Ride along" : door.ours ? "Get in" : "Steal";
    // Nobody steals what the team paid for.
    const to = door.along ? "Ride along in" : door.ours ? "Get in your" : "Steal";
    const what = `${to} ${door.label}`;
    const label = door.helm ? "Take the wheel" : what;
    const sign = door.helm ? "wheel" : door.along ? "seat" : "car";
    all.push({ place: "vehicle", sign, label, short, key: "use", act: () => world.getIn() });
  }
  // After its wheel: most who come to a boat want to sail it.
  if (ladder?.low) {
    const own = { label: `Walk onto the ${ladder.label}`, short: "On deck", key: "deal" } as const;
    all.push({ place: "transit", sign: "ladder", ...own, act: () => world.climbAboard() });
  }
  const off = world.overSide();
  if (off) {
    const label = off.dry ? "Step off the boat" : "Jump in the water";
    const own = { label, short: off.dry ? "Step off" : "Jump in", key: "deal" } as const;
    all.push({ place: "transit", sign: "out", ...own, act: () => world.stepsOff() });
  }
  if (!boards) all.push(...rides());
  const crane = world.crane();
  if (crane) {
    const says = { label: `Work the ${crane.label}`, short: "Crane", key: "use" } as const;
    all.push({ place: "machine", sign: "crane", ...says, act: () => world.workCrane() });
  }
  const { watched } = world;
  if (watched && (watched.card ?? -1) >= 0) {
    const says = watched.told ? "They know" : "Cough: tell the table";
    const own = { label: says, short: watched.told ? "They know" : "Cough", off: watched.told };
    all.push({ place: "machine", sign: "cough", ...own, key: "use", act: () => world.cough() });
  }
  const game = world.gameHere();
  if (game) {
    const { label } = game.place;
    const says = { label: `Play: ${label.toLowerCase()}`, short: "Play" };
    all.push({ place: "machine", sign: "play", ...says, key: "use", act: () => world.play() });
  }
  if (world.hideout.here()) {
    const says = { label: "Hide in the bin", short: "Hide", key: "use" } as const;
    const act = () => void world.hideout.climbsIn();
    all.push({ place: "machine", sign: "hatch", ...says, act });
  }
  if (machines.run) {
    const says = { label: "Climb down", short: "Climb down" };
    all.push({ place: "machine", sign: "down", ...says, key: "use", act: () => world.leave() });
  }
  if (hero.car?.trailer && speedOf(hero.car) < 2) {
    const own = { label: "Drop the trailer", short: "Trailer", rare: true };
    all.push({ place: "machine", sign: "trailer", ...own, key: "arms", act: () => world.drop() });
  }
  const moor = world.canMoor();
  if (moor) {
    const { does, car: boat } = moor;
    const holds = boat.moor?.rope === 0 ? "Untie the boat" : "Raise the anchor";
    const label = does === "free" ? holds : does === "tie" ? "Tie the boat up" : "Drop the anchor";
    const short = does === "free" ? "Let go" : does === "tie" ? "Tie up" : "Anchor";
    // Never by accident, when all they want is to get off.
    const own = { label, short, key: "moor", rare: true } as const;
    all.push({ place: "machine", sign: "anchor", ...own, act: () => world.moors() });
  }
  const friend = world.purse();
  if (friend) {
    const own = { label: `Take ${friend.name}'s cash`, short: "Take cash", rare: true };
    all.push({ place: "friend", sign: "rob", ...own, key: "rob", act: () => world.rob() });
  }
  if (world.canPutDown()) {
    const own = { label: "Drop your bag", short: "Drop bag", rare: true };
    all.push({ place: "put down", sign: "put", ...own, key: "drop", act: () => world.putDown() });
  }
  // Beside a friend who is down that key helps them up, and at a door that they have to force it does that.
  return ownKeys(all, world.patient() || can === "work" ? ["use"] : []);
}

/** Many things share one key, and it does the first of them. Whoever wants to can give each kind one of its own (feedback 253). */
export const ONLY = {
  ...{ vehicle: "vehicle", pick: "pick up", ride: "transit", work: "machine" },
} as const satisfies Partial<Record<Does, Place>>;
export type Kind = keyof typeof ONLY;
const KINDS = Object.keys(ONLY) as Kind[];
/** What that key does here. */
export const onlyOf = (kind: Kind, all: readonly Action[]): Action | null =>
  all.find((a) => a.place === ONLY[kind] && !a.off) ?? null;
/** The key to show for each of them. `has`: whether they gave it one. The shared key stays with what has nothing else. */
export function keysOf(all: readonly Action[], has: (does: Does) => boolean): (Does | null)[] {
  return all.map((a) => {
    const kind = KINDS.find((k) => ONLY[k] === a.place);
    const own = kind && a.key !== "wear" && has(kind) && onlyOf(kind, all) === a;
    return own ? kind : (a.key ?? null);
  });
}

/** What a short tap on the button does, or null when there is nothing they clearly want. */
export const wanted = (all: readonly Action[]): Action | null =>
  all.find((a) => !a.off && !a.rare) ?? null;

/** One key does one thing: the first that has it. */
function ownKeys(all: Action[], used: string[]): Action[] {
  const taken = new Set(used);
  return all.map(({ key, ...a }) => {
    if (!key || a.off || taken.has(key)) return a;
    taken.add(key);
    return { ...a, key };
  });
}
