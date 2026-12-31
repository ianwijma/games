/** Looks at the game, and gives what the screen has to know of it: see `seen.ts`. */
import type { CityView } from "../draw/index";
import { speedOf } from "../drive/car";
import { lies } from "../drive/heft";
import { isBoat } from "../drive/vehicles";
import { actionsOf } from "../play/actions";
import type { DayNow } from "../play/daynow";
import { carOf } from "../play/guest";
import type { Signpost } from "../play/signpost";
import type { World } from "../play/world";
import { lightAt } from "../sky/day";
import type { Watch } from "./coach";
import { offered } from "./goods";
import { weaponsOf } from "./gunwheel";
import type { Input } from "./input";
import type { LawSeen } from "./law";
import type { Listening } from "./listen";
import type { Seen } from "./seen";
import { vitalsOf } from "./vitals";

/** Milliseconds between two times that the words and buttons on the screen are looked at. */
export const BEAT = 120;

/** From this dark on the button for the lamps is there: by day they would only wonder what it is for. */
const DUSK = 0.25;
function lampsOf({ hero, flow }: World): Seen["lamps"] {
  const { car } = hero;
  if (!car || car.damage >= 100) return null;
  if (car.dim) return "off";
  return lightAt(flow.hour).lamps > DUSK ? "on" : null;
}

function rideOf(world: World, view: CityView): Seen["ride"] {
  const now = world.travels?.now;
  if (now?.kind !== "ride") return null;
  const stops = view.nextStops(now.id);
  return { title: now.title, next: stops[0] ? `Next: ${stops[0].name}` : "", stops };
}

/** Those who remember something from one look to the next. */
export interface Keepers {
  hears: Listening;
  watch: Watch;
  post: Signpost;
  lawOf: (world: World) => LawSeen;
}

/** One look. `today`: how the day stands, and `busy`: they look at their phone. */
export function lookAt(
  world: World,
  view: CityView,
  { special }: Input,
  { hears, watch, post, lawOf }: Keepers,
  today: () => DayNow | null,
  busy: boolean,
): Seen {
  const { rides, swims } = world.hero;
  const radio = hears.plays();
  const car = carOf(world.hero);
  // Who gets out with the button still down does not come back with it held.
  if (!world.special()) special.current = false;
  const actions = actionsOf(world);
  const day = today();
  return {
    hint: watch.look(day?.day ?? null, actions, BEAT / 1000, busy),
    car: car?.vehicle.label ?? null,
    along: rides !== null,
    wears: world.belted ? "seatbelt on" : world.helmet ? "helmet on" : null,
    actions,
    lies: car !== null && lies(car),
    floats: car !== null && isBoat(car),
    sinking: world.sinking,
    flat: car?.flat === true && !isBoat(car),
    nitro: world.nitro?.full ?? null,
    speed: car ? Math.round(speedOf(car) * 3.6) : 0,
    working: world.machines.run !== null,
    special: world.special(),
    damage: car?.damage ?? 0,
    wish: world.wish,
    score: world.score,
    loaded: world.loaded === true,
    combo: world.combo,
    team: world.team,
    day,
    hour: view.sky.hour,
    swims,
    shop: world.place(),
    sign: post.look(world.whereabouts(), performance.now() / 1000),
    fence: world.canLeap() ? "Jump off" : world.canClimb() ? "Climb" : null,
    goods: offered(world.offer()?.goods ?? [], world.buyer),
    fitting: world.fitting,
    board: world.board(),
    unwanted: world.unwanted,
    casino: { watched: world.watched, plays: world.seat !== null, evicted: world.evicted },
    law: lawOf(world),
    ride: rideOf(world, view),
    station: world.travels?.now?.kind === "station",
    vitals: vitalsOf(world),
    weapons: weaponsOf(world.fight),
    idle: !world.fight.ready,
    leans: car !== null && world.fight.ready,
    left: world.fight.left,
    clicks: world.fight.clicks,
    loads: world.fight.loads,
    found: world.found,
    haul: world.haul,
    plays: world.seat && { name: world.place()?.name ?? "Casino", table: world.table },
    radio,
    horn: world.hero.car !== null && world.hero.car.damage < 100,
    lamps: lampsOf(world),
  };
}
