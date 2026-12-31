/**
 * What a town hears of the head of a round, apart from the parts that features keep in there: those have `tells` and `shows`, see
 * `roundpart.ts`. Lists by hand: nothing adds itself. Each line says one thing, so a feature that moves takes its own one along and leaves
 * the others. In which order they stand does not matter: none of them looks at what another one said.
 *
 * What a town hears of the day is no line in here: that is `DAYS` in `play/systems.ts`, and only on the owner's device.
 */
import type { Town } from "../play/town";
import type { Head } from "./head";
import type { PageTown } from "./pagetown";
import { partsShow, partsTell } from "./roundparts";

/** For the town on the owner's device before every step, and for that of every page with everything that comes in. */
export const TELLS: readonly ((town: Town, head: Head) => void)[] = [
  (town, { friendly }) => {
    town.friendlyFire = friendly;
  },
  (town, { ammo }) => {
    town.carry = ammo;
  },
  (town, { breaks }) => {
    town.breaks = breaks;
  },
];

/** Only for a page. The owner's device knows these in another way, or works with them itself. */
export const SHOWS: readonly ((page: PageTown, head: Head) => void)[] = [
  (page, { police }) => {
    page.strength = police;
  },
  // The bank is open by day. Without days there is none.
  (page, { run }) => {
    page.tellers = run?.phase === "day";
    page.wallet = run?.wallet ?? null;
  },
  // What the team had made better.
  (page, { run }) => {
    page.shared = run?.ups ?? null;
  },
];

/** All that the town on a page hears of the head, that of the parts too. `me`: who plays there. The pages in a scene hear it in here as well. */
export function tellsPage(page: PageTown, head: Head, me: string) {
  for (const tell of TELLS) tell(page, head);
  for (const show of SHOWS) show(page, head);
  partsTell(page, head);
  partsShow(page, head, me);
}
