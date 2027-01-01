/**
 * What a page does with the systems of its town: which class it has of each, and its own step. The other side of `play/systems.ts`, and
 * written by hand as that one: nothing adds itself when its file loads.
 *
 * **A page does not run the rules.** The owner's device does, and says what came of it. Of the lists of the town only `BEGINS` runs on a
 * page. What a page does itself stands in four lists of its own: `FOLLOWS` in a step, `PICTURES` in a picture, `BREAKS` after a break in
 * the connection, and `NIGHTS` after a night. What it does with a message is in `parts.ts`.
 *
 * **What somebody does goes up as a report, instead of being done.** For a rule in a system the page has a class of its own, that extends
 * the one with the rule: it replaces a method, and sends. What a page knows of it, and the town does not, is a field of that class. A rule
 * that is still a method of `Town` is replaced in `Mirror`.
 *
 * **Whoever moves such a method out of `Mirror` looks at two things:**
 *
 * - **Who calls it from inside the system.** `this.launch()` went past the one in `Mirror`, and meets the one in the class of the page. Then
 *   a page sends where it did not, or twice. A test names such calls, and who reads a getter like that. It does not see who calls it from
 *   another system, or in a function beside the class. Give what others call a name of its own.
 * - **What came first.** Some send before they do it here, some after, and some only when it worked. That stays as it is for each of them.
 *   No test sees this in general: write one for yours, as `pagestep.test.ts` does for `launch`.
 *
 * **The class of a page:**
 *
 * - It stands in `room/mirror/<name>.ts`, and in the `page.ts` of its feature as soon as that has a folder.
 * - `private town` of the class with the rule becomes `protected`, and here it is `declare protected readonly town: PageTown`, out of
 *   `pagetown.ts`. Not `PageHost`: that one knows this list, and then the class is in a circle of types with it.
 * - What only a page has, such as `hears` for the news, gets the word `page` in `pagesystems.test.ts`.
 * - It takes nothing from `city.ts`, `mirror.ts`, `wire.ts`, `part.ts` and this file, not even a type.
 */
import { BanksOnPage } from "../features/banks/page";
import { BoatsOnPage } from "../features/boats/page";
import { BurglariesOnPage } from "../features/burglary/page";
import { CallersOnPage } from "../features/callers/page";
import { CasinosOnPage } from "../features/casino/page";
import { DealersOnPage } from "../features/dealers/page";
import { DocksOnPage } from "../features/docks/page";
import { DriveIn } from "../features/drivein/rules";
import { FerryCars } from "../features/ferrycars/rules";
import { FindsOnPage } from "../features/finds/page";
import { FiresOnPage } from "../features/fire/page";
import { Glass } from "../features/glass/rules";
import { FirstAidOnPage } from "../features/health/page";
import { HelicoptersOnPage } from "../features/helicopters/page";
import { HoldupsOnPage } from "../features/holdups/page";
import { JobsOnPage } from "../features/jobs/page";
import { OilOnPage } from "../features/oil/page";
import { DeskOnPage } from "../features/police/page";
import { RacesOnPage } from "../features/races/page";
import { RaftsOnPage } from "../features/rafts/page";
import { Ragdolls } from "../features/ragdolls/rules";
import { Safehouses } from "../features/safehouses/rules";
import { ShellsOnPage } from "../features/shells/page";
import { ShipsOnPage } from "../features/ships/page";
import { WarehousesOnPage } from "../features/warehouses/page";
import { Drivers } from "../play/drivers";
import type { System, Systems } from "../play/systems";
import type { PageHost } from "./part";

/** A system on a page. */
export interface PageSystem extends System {
  /** One step of a page, where `step` never runs: what moves by itself there until there is news of it. */
  follows?(): void;
}

/**
 * Those of one page: `page.systems.drivers`. Here stand only the ones with a class of their own on a page. Written out, because the
 * compiler cannot work it out from the list below: those classes know their page, and a page knows these.
 */
export interface PageSystems extends Systems {
  readonly shells: ShellsOnPage;
  readonly races: RacesOnPage;
  readonly docks: DocksOnPage;
  readonly callers: CallersOnPage;
  readonly banks: BanksOnPage;
  readonly holdups: HoldupsOnPage;
  readonly burglaries: BurglariesOnPage;
  readonly jobs: JobsOnPage;
  readonly helicopters: HelicoptersOnPage;
  readonly oil: OilOnPage;
  readonly rafts: RaftsOnPage;
  readonly ships: ShipsOnPage;
  readonly casinos: CasinosOnPage;
  readonly warehouses: WarehousesOnPage;
  readonly boats: BoatsOnPage;
  readonly fire: FiresOnPage;
  readonly dealers: DealersOnPage;
  readonly finds: FindsOnPage;
  readonly desk: DeskOnPage;
  readonly health: FirstAidOnPage;
}
/**
 * Of every system the class that a page has. The same one as the town when there is nothing to say about a page, and otherwise one that
 * extends it. Without a line nothing compiles. Which of its methods a page replaces is in `pagesystems.test.ts`: whoever adds a method has
 * to think about a page there.
 *
 * As with the town, one of these only keeps its page when it is made. `Mirror` itself has none of its own fields yet at that moment.
 */
export const PAGE_CLASSES: {
  readonly [Name in keyof PageSystems]: new (
    page: PageHost,
  ) => PageSystems[Name];
} = {
  drivers: Drivers,
  shells: ShellsOnPage,
  races: RacesOnPage,
  docks: DocksOnPage,
  callers: CallersOnPage,
  banks: BanksOnPage,
  holdups: HoldupsOnPage,
  burglaries: BurglariesOnPage,
  jobs: JobsOnPage,
  helicopters: HelicoptersOnPage,
  oil: OilOnPage,
  ferrycars: FerryCars,
  rafts: RaftsOnPage,
  ships: ShipsOnPage,
  casinos: CasinosOnPage,
  warehouses: WarehousesOnPage,
  boats: BoatsOnPage,
  ragdolls: Ragdolls,
  drivein: DriveIn,
  fire: FiresOnPage,
  glass: Glass,
  dealers: DealersOnPage,
  finds: FindsOnPage,
  desk: DeskOnPage,
  safehouses: Safehouses,
  health: FirstAidOnPage,
};
export const pageSystemsOf = (page: PageHost): PageSystems =>
  Object.fromEntries(
    Object.entries(PAGE_CLASSES).map(([name, Kind]) => [name, new Kind(page)]),
  ) as unknown as PageSystems;

/** What `Mirror` still does itself in these lists, because its state is there. A feature that moves takes its own one out of here. */
interface Itself {
  leftWheel(): void;
  leftSeat(): void;
  rollsOn(): void;
  fades(): void;
  slides(now: number, known: number): void;
  /** Pieces of it that are no system yet: see `mirror/piece.ts`. */
  readonly traffic: { forgets(): void; goes(now: number, known: number): void };
  readonly street: { forgets(): void; goes(now: number, known: number, passed: number): void };
}
/**
 * One line of a list: what it does on this page. **Whoever becomes a system changes one word in its own lines,** `page.street` into
 * `page.systems.street`, and nothing else in here.
 */
export type PageStep = (page: PageHost & Itself) => void;
/**
 * The same for a picture: the moment of it, the seconds since the last one, and the moment of the last message before it. What was not in
 * that message is gone. Not in an object, because this runs in every picture.
 */
export type PictureStep = (
  page: PageHost & Itself,
  now: number,
  passed: number,
  known: number,
) => void;

/**
 * One step of a page, after its player moved. **The order is that of the game,** so a line never changes its place.
 *
 * First what the player let go of, because from then on it moves by itself here. Then all that moves by itself. The buyers go before that:
 * a car that is sold is gone.
 */
export const FOLLOWS: readonly PageStep[] = [
  (page) => page.systems.dealers.follows(),
  (page) => page.leftWheel(),
  (page) => page.leftSeat(),
  (page) => page.systems.docks.follows(),
  (page) => page.rollsOn(),
  (page) => page.systems.shells.follows(),
  (page) => page.systems.rafts.follows(),
  (page) => page.systems.oil.follows(),
  (page) => page.depths.follows(),
  // Not the people: where they are comes in. The bags of a page are in no list of its town.
  (page) => page.systems.ships.drags([], page.systems.finds.marks),
  (page) => page.dirty(),
  (page) => page.fades(),
];

/**
 * Where everything is, for one picture: what a message told moves on from there. **The order is that of the game:** somebody who was hit a
 * moment ago slides along the street by themselves, and bumps into the traffic where it is now, and into a loose car or its trailer where
 * that was in the last picture. Of the last two nobody found a reason.
 */
export const PICTURES: readonly PictureStep[] = [
  (page, now, _passed, known) => page.traffic.goes(now, known),
  (page, now, passed, known) => page.street.goes(now, known, passed),
  (page, now, _passed, known) => page.slides(now, known),
  (page, _now, passed) => page.systems.helicopters.flies(passed),
  (page, now) => page.systems.docks.swings(now),
];

/**
 * After a break in the connection, or when the owner's device begins again: what somebody heard, and does not count any more. `forget` of
 * `Mirror` walks this before it lets go of the loose cars.
 *
 * **Not in here is what stays until there is news of it,** such as the helicopter, a job, the table where they play and what burns. Whoever
 * has something like that adds no line. `pagebreaks.test.ts` has all of it. Nobody asks another one meanwhile, so the order does not matter.
 */
export const BREAKS: readonly PageStep[] = [
  (page) => page.traffic.forgets(),
  (page) => page.street.forgets(),
  (page) => page.systems.docks.forgets(),
  (page) => page.systems.rafts.forgets(),
];

/**
 * Another day: what is about yesterday, and no news says so. **A night is a break too:** `dawn` of `Mirror` walks `BREAKS` first, so here
 * stands only what comes on top of that. Again nobody asks another one.
 */
export const NIGHTS: readonly PageStep[] = [
  (page) => page.systems.docks.overnight(),
  (page) => page.systems.fire.all.splice(0),
  (page) => page.effects.splice(0),
  (page) => page.systems.shells.overnight(),
  (page) => page.mess.clean(),
  (page) => page.systems.dealers.overnight(),
  (page) => page.systems.callers.forgets(),
];
