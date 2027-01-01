/** What the police did a moment ago, for the line that says so. It remembers how it was the last time, and since when that is news. */
import type { RefObject } from "react";
import type { CityView } from "../draw/index";
import { isBoat } from "../drive/vehicles";
import { carOf } from "../play/guest";
import { AIR, ALL_OUT, ARMY } from "../play/law";
import type { Loose } from "../play/loose";
import type { World } from "../play/world";
import { edgeOf, type LawSeen } from "./law";

/** Milliseconds that it says they lost the police, and what is new. */
const [LOST, NEWS] = [2600, 4000];

/** For one player, as long as the screen of the game is there. `whole`: that screen, to know what is off it. */
export function lawNews(
  view: CityView,
  whole: RefObject<HTMLElement | null>,
): (world: World) => LawSeen {
  /** How much the police wanted them a moment ago, and when they lost them. */
  let [wanted, lostAt] = [0, Number.NEGATIVE_INFINITY];
  /** How many bridges were closed a moment ago, the car that had flat tyres already, and what is new since when. */
  let [shut, limps] = [0, null as Loose | null];
  /** Whether the helicopter found them before, since it came, and how much heat they had a moment ago. */
  let [found, hot] = [false, 0];
  let [news, newsAt] = [null as LawSeen["news"], Number.NEGATIVE_INFINITY];
  return (world) => {
    const { law, arrested, hero, gone, inside, grab, town, security } = world;
    const now = performance.now();
    const said = security.news;
    const guards = said && world.now - said.at < NEWS / 1000 ? said.what : null;
    const free = !law.cuffs && !arrested && !gone;
    const own = carOf(hero);
    if (law.heat > 0 && town.systems.desk.closed.length > shut) [news, newsAt] = ["bridge", now];
    if (own?.flat && own !== limps) [news, newsAt] = ["flat", now];
    [shut, limps] = [town.systems.desk.closed.length, own?.flat ? own : null];
    const { flying } = town.systems.helicopters;
    const lit = flying?.sees === true && law.heat >= AIR && law.seen;
    if (lit && !found) [news, newsAt] = [flying?.army ? "guns" : "air", now];
    found = (found && flying !== null) || lit;
    if (law.heat >= ALL_OUT && hot < ALL_OUT) [news, newsAt] = ["pays", now];
    if (law.heat >= ARMY && hot < ARMY) [news, newsAt] = ["army", now];
    hot = law.heat;
    if (now - newsAt > NEWS) news = null;
    if (wanted > 0 && law.heat === 0 && free && !inside) lostAt = now;
    wanted = free ? law.heat : 0;
    const lost = now - lostAt < LOST;
    const area = whole.current?.getBoundingClientRect();
    const { caller } = law;
    const edge =
      caller && area ? edgeOf(view.toScreen(caller.x, caller.y), [area.width, area.height]) : null;
    // In a station their own page knows who holds on to them.
    const grip = Math.max(law.grip, grab);
    const by = own ? (isBoat(own) ? "sails" : "drives") : hero.swims ? "swims" : "walks";
    const ship = town.systems.ships.spills.danger(world);
    return { ...law, grip, by, lost, arrested, edge, news, guards, ship };
  };
}
