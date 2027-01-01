/**
 * At whom the police shoot and how well, and who of them drives into a car. An officer, a patrol car, a boat and the army all ask it here, so they
 * take turns. No screen.
 */
import { between, type Spot } from "../../play/between";
import { carOf, type Guest } from "../../play/guest";
import { crowdOf, WAR } from "../../play/law";
import type { End } from "../../play/lives";
import type { Loose } from "../../play/loose";
import type { Patrol } from "../../play/patrol";
import type { File } from "../../play/policefile";
import type { Premises } from "../../play/premises";
import type { Shot } from "../../play/shove";
import type { Walker } from "../../traffic/walker";
import { bareIn } from "./rules-eyes";
import type { Office } from "./rules-office";

/** Seconds that somebody who aimed still has their turn. */
const TURN = 0.5;

/**
 * One of them shoots at somebody who plays, or at the car they sit in. `shaky`: which part of the usual chance they have.
 * `how`: whether it is the police or the FBI. `own`: the car it comes out of. `floor`: the shop they are both in.
 */
export function fires(
  police: Office,
  from: Spot & { h: number },
  who: Guest,
  shaky: number,
  how: End,
  at: Shot = {},
) {
  const { aims, guns } = police.force ?? { aims: 0, guns: 1 };
  const crowd = crowdOf(police.fileOf(who).guns.size, guns);
  const into = at.floor ? null : bareIn(police, who);
  police.town.shootsAt(from, who, aims * shaky * crowd, how, { ...at, into });
}
/**
 * Whom this officer, or whoever sits in this car, shoots at: the closest one they see whom the police want that much. That
 * does not have to be who they came for (feedback 255). Null: nobody within `reach` metres.
 */
export function targetFor(
  police: Office,
  from: Walker | Loose,
  floor: Premises | null,
  reach: number,
): File | null {
  let [best, least] = [null as File | null, reach];
  for (const file of police.files.values()) {
    const { who } = file;
    const free = !who.gone && !who.helpless && !who.law?.cuffs;
    if (file.heat < WAR || !file.seen || !free) continue;
    // On a train nobody gets at them, and in a shop only who is in there too. Unless they shoot out of the window.
    const into = floor ? null : bareIn(police, who);
    if (!into && ((floor?.id ?? 0) !== who.shop || (who.away && !floor))) continue;
    const at = carOf(who.hero) ?? who.hero;
    const far = between(from, at);
    if (far > least || !(floor ? floor.clear(from, at) : police.clear(from, at, into))) continue;
    [best, least] = [file, far];
  }
  // The more of them aim at somebody, the less each of them hits.
  if (best) {
    for (const [who, until] of best.guns) if (until < police.now) best.guns.delete(who);
    best.guns.set(from, police.now + TURN);
  }
  return best;
}
/** Whether this car drives into theirs now. One of them at a time, and then they leave them alone for a moment. */
export function rams(police: Office, file: File, unit: Patrol): boolean {
  // A riot truck does nothing else.
  if (unit.riot) return true;
  if (file.heat < WAR || police.now < file.ram) return false;
  const other = file.rammer;
  if (other !== unit && other?.file === file && !other.gone && other.car) {
    if (between(other.car, file.who.hero) < between(unit.spot, file.who.hero) + 4) return false;
  }
  file.rammer = unit;
  return true;
}
export function rammed(police: Office, file: File) {
  [file.ram, file.rammer] = [police.now + (police.force?.rams ?? 0), null];
}
