/**
 * Whom the police look for: whether they see them now, where they look when they do not, when they give up, and what somebody earns who lasts.
 * Every look, so ten times a second. No screen.
 */
import { between } from "../../play/between";
import type { Guest } from "../../play/guest";
import {
  ALL_OUT,
  ALL_ROUND,
  FACE,
  type Force,
  forHeat,
  HIDES,
  IN_STATION,
  LASTS,
  OUTSIDE,
  PAYS,
  UNSEEN,
} from "../../play/law";
import { TICK } from "../../play/patroltick";
import type { Eye, File } from "../../play/policefile";
import { isHall } from "../../shops/company";
import { KNOWN } from "../../shops/lawconsts";
import { bareIn, spies } from "./rules-eyes";
import type { Office } from "./rules-office";
import { inDen } from "./rules-premises";
import { spots } from "./rules-trail";

/** Whether they see somebody, and where they look when they do not. */
export function search(police: Office, file: File, eyes: readonly Eye[]) {
  const { who } = file;
  const { hero } = who;
  if (who.law?.cuffs) return;
  // Somebody in an ambulance is nobody's business any more.
  if (who.gone) {
    if (file.heat > 0) clears(file);
    return;
  }
  // Who climbs into a bin before their eyes is found there.
  if (!who.binned) file.bin = "out";
  else if (file.bin === "out") file.bin = file.heat > 0 && file.seen ? "found" : "hides";
  /** Whether one of them sees them from less than so many metres. */
  const within = (far: number) =>
    (!who.away || bareIn(police, who) !== null) &&
    eyes.some((e) => between(e, hero) < far && spies(police, e, who));
  if (file.heat === 0) {
    const { car, rides } = hero;
    // They still know this car, or this face when it is not too far away.
    const face = !car && !rides && police.faces.has(who) ? FACE : 0;
    if (within(car && police.known.has(car) ? Infinity : face)) police.accuse(who, 1);
    return;
  }
  const floor = police.floorOf(who);
  if (who.shop !== file.shop) {
    // They saw them go in there. In the doorway itself the wall is in between for a moment.
    file.went = file.seen || file.hidden < UNSEEN;
    file.shop = who.shop;
  }
  // Of a station they do not know the way at once.
  if (file.went && floor) [file.inside, file.went] = [floor, false];
  /** An officer in the same shop. */
  const inThere = () =>
    floor !== null &&
    police.units.some((u) => u.inShop(floor.id).some((w) => police.watches(floor, w, who)));
  // Who changed cars or clothes where nobody saw it is only somebody on the street, until they come close.
  const knows = police.recognises(who) ? Infinity : ALL_ROUND;
  const seen = police.first((b) => b.sees?.(who)) || within(knows) || inThere();
  if (seen && file.heat >= ALL_OUT) pays(police, file);
  if (seen) {
    spots(file);
    if (floor) file.inside = floor;
    return;
  }
  file.seen = false;
  file.hidden += TICK;
  if (file.hidden < UNSEEN) return;
  // Nobody found them where they hide, wherever that is (feedback 259).
  if (hiding(file) > 1) {
    lost(police, file);
    return;
  }
  if (!file.circle) {
    const { x, y, vx, vy } = file.last;
    const r = forHeat((police.force as Force).circle, file.heat);
    file.circle = { x: x + vx, y: y + vy, r };
  }
  // On a train or in a station nothing changes, nor in a safehouse: that can be far from the water door they went in by. Where
  // they come out of the ground it counts again.
  const rides = who.away && (who.shop === 0 || isHall(who.shop) || inDen(police, who));
  if (rides || between(file.circle, hero) <= file.circle.r) return;
  // Out of it they give up much sooner, but not at once (decision 597).
  file.slips += TICK * (1 / forHeat(OUTSIDE, file.heat) - 1 / patience(file));
}
/** Whoever lasts at heat 5 earns something, as long as they are really after them (row 329). */
function pays(police: Office, file: File) {
  const { who } = file;
  if (who.helpless) return;
  file.lasts += TICK;
  if (file.lasts < LASTS) return;
  file.lasts -= LASTS;
  police.town.earn(who, PAYS, who.hero.x, who.hero.y);
}
/** Seconds that somebody has to stay out of sight. Whoever leaves a station with a train is rid of them sooner. */
function patience({ who, heat }: File): number {
  return forHeat(HIDES, heat) * (isHall(who.shop) ? IN_STATION : 1);
}
/** How far they are with that. At 1 the police give up. */
export const hiding = (file: File): number => file.hidden / patience(file) + file.slips;
/** They were out of sight for long enough. */
function lost(police: Office, file: File) {
  if (file.car) police.known.set(file.car, police.now + KNOWN);
  if (file.looks) police.faces.set(file.who, police.now + KNOWN);
  clears(file);
}
/** Their page is empty again. What they remember of the car and the face is not on it: that stays as it is. */
export function clears(file: File) {
  Object.assign(file, { heat: 0, more: 0, seen: false, hidden: 0, slips: 0, circle: null, grip: 0 });
  Object.assign(file, { crumbs: [], car: null, looks: false, inside: null, went: false });
}
/** Nobody wants them any more: they were in the hospital, or a new day began. */
export function forgives(police: Office, who: Guest) {
  clears(police.fileOf(who));
  police.faces.delete(who);
  police.sought.delete(who);
  for (const u of [...police.units]) if (u.prisoners.includes(who)) u.loses(who);
}
