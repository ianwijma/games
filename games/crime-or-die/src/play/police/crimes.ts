/**
 * What somebody does wrong, and how much the police want them for it: whether anybody saw it, how it adds up, and what becomes worse when they
 * hit one of them or take one of their cars. And how somebody is no longer known. No screen.
 */
import type { Walker } from "../../traffic/walker";
import { placeOf } from "../garage";
import type { Guest } from "../guest";
import { ALL_OUT, ARMY, BARE, CRIMES, MOST_HEAT, ONCE, WAR, WORSE, type Crime } from "../law";
import type { Loose } from "../loose";
import { Patrol } from "../patrol";
import { witness } from "./calls";
import { allEyes, spies } from "./eyes";
import type { Office } from "./office";
import { hears } from "./sending";
import { spots } from "./trail";

/** Seconds from heat 3 to the first spikes on somebody's way. */
const FIRST_STRIP = 8;

  /** Somebody did this, at this spot. `victim`: who it happened to, so somebody else has to call. */
  export function crime(police: Office, by: Guest | null, what: Crime, x: number, y: number, victim: Walker | null = null) {
    if (!police.force || !by || by.police || by.law?.cuffs) return;
    const { heat, loud } = CRIMES[what];
    const file = police.fileOf(by);
    // What happens in a shop stays there. Not what they do out of its window, or to somebody on the street.
    const onStreet = victim !== null && victim.indoors === null;
    if (by.shop !== 0 && !onStreet && file.bare < police.now) return;
    const { hero } = by;
    const saw = allEyes(police).some(
      (e) => spies(police, e, by, loud) || police.sees(e, { x, y }, hero.h, loud),
    );
    if (!saw) {
      if (loud) hears(police, x, y);
      witness(police, file, what, x, y, victim);
      return;
    }
    const before = file.did.get(what) ?? Number.NEGATIVE_INFINITY;
    file.did.set(what, police.now);
    // A whole burst, or one person who is hit three times, is one thing.
    if (police.now - before < ONCE && file.heat >= heat) return;
    police.accuse(by, heat);
  }
  /** They shoot out of the shop they are in. For a moment everybody on the street sees them there. */
  export function bares(police: Office, who: Guest) {
    if (police.force && !who.police) police.fileOf(who).bare = police.now + BARE;
  }
  /** The police want somebody this much, or more than before. They know where they are. */
  export function accuse(police: Office, who: Guest, heat: number) {
    const { force } = police;
    if (!force || who.police || who.law?.cuffs) return;
    const file = police.fileOf(who);
    const before = file.heat;
    const { wait, again } = police.beat(who.hero);
    const next = police.now + force.wait * wait;
    if (before === 0) Object.assign(file, { more: 0, next, crumbs: [] });
    // Somebody they want for shooting does not get worse by taking a car.
    else if (heat === before && heat < WAR) file.more++;
    const worse = file.more >= again ? before + 1 : 0;
    file.heat = Math.min(MOST_HEAT, Math.max(before, heat, worse));
    if (file.heat > before) Object.assign(file, { more: 0, angry: 0, lasts: 0 });
    if (file.heat >= ARMY && before < ARMY) police.army.begins(file, force.wait);
    if (file.heat >= WAR && before < WAR) file.strip = police.now + FIRST_STRIP;
    spots(file);
  }
  /** Somebody hits an officer, shoots at their car or rams it. Nobody has to see that. `car`: which one it was. */
  export function provoked(police: Office, by: Guest | null, car: Loose | null = null) {
    if (!by || by.police) return;
    const unit = car && police.unitOf(car);
    if (unit) unit.foe = by;
    const file = police.fileOf(by);
    if (file.heat < 2) police.accuse(by, 2);
  }
  /** Somebody they want wrecked one of their cars, or put an officer in the hospital. From here on they shoot (row 57). */
  export function enraged(police: Office, by: Guest | null) {
    if (!by || by.police) return;
    const file = police.fileOf(by);
    const { heat } = file;
    const worse = WORSE[heat];
    if (worse === undefined) {
      police.accuse(by, heat < 2 ? 2 : Math.max(heat, WAR));
      return;
    }
    // From heat 3 on it takes more than one.
    file.angry++;
    police.accuse(by, file.angry >= worse ? heat + 1 : heat);
  }
  /** One step more, for who picks up what somebody the police want had on them (rows 119 and 143). The army needs more than that. */
  export function handed(police: Office, to: Guest) {
    const { heat } = police.fileOf(to);
    police.accuse(to, Math.max(heat, Math.min(ALL_OUT, heat + 1)));
  }
  /**
   * Somebody gets into this car. True when it was one of the police: whoever still sat in it gets out and goes after them,
   * and does not run off.
   */
  export function stolen(police: Office, car: Loose, by: Guest): boolean {
    // Out of the garage of a safehouse it is theirs, whatever it is.
    if (!police.force || !police.isTheirs(car.vehicle.name) || placeOf(car.from) >= 0) return false;
    let own = police.units.find((u) => u.car === car);
    // One that was stolen before is just a car.
    if (!own && car.by && !car.by.police) return false;
    if (!own && car.aboard.length > 0) {
      own = new Patrol(police);
      own.adopt(car);
      police.units.push(own);
    }
    own?.leaveCar();
    if (own) own.car = null;
    Object.assign(car, { aboard: [], driven: false });
    police.accuse(by, 2);
    own?.chase(police.fileOf(by));
    return true;
  }
  /** Another colour, so nobody knows it any more. Unless they look at it right now. */
  export function forgets(police: Office, car: Loose) {
    police.known.delete(car);
    for (const file of police.files.values()) if (file.car === car && !file.seen) file.car = null;
  }
  /** The same for somebody with other clothes or other hair (row 344). */
  export function forgetsLooks(police: Office, who: Guest) {
    police.faces.delete(who);
    const file = police.fileOf(who);
    if (!file.seen) file.looks = false;
  }
