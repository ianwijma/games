/**
 * Somebody calls the police: who on the street does that and how long it takes, who ran out of a shop, who was told to by who works in one, and
 * where a car has to go then. Who stops them in time stops the call. No screen.
 */
import type { Walker } from "../../traffic/walker";
import { between } from "../between";
import type { Guest } from "../guest";
import { CALL, CRIMES, FULL_BAG, type Crime } from "../law";
import type { Place } from "../patrol";
import { TICK } from "../patroltick";
import { spies } from "./eyes";
import type { Office } from "./office";
import type { Eye, File } from "../policefile";

/** Seconds until somebody calls for the same player again. */
const QUIET = 6;
/** The most seconds that somebody waits for a quiet moment to call, and among how many of those who saw it they are. */
const [HURRY, CLOSEST] = [14, 4];
/** Two calls about spots this close to each other are one. */
const SAME = 70;
/**
 * After a hold-up: seconds until somebody in there called, how long they look for who did it, how many metres round the shop,
 * and how badly they want them then.
 */
const HELD = { calls: 3, lasts: 60, far: 90, heat: 2 } as const;
/** Who never calls: they see nothing, or are made of stone. */
const NOT_THEM = new Set(["cane", "statue"]);

  /** Somebody on the street saw it, and wants to call. Not everybody does. */
  export function witness(police: Office, file: File, what: Crime, x: number, y: number, victim: Walker | null) {
    const { force, now } = police;
    const { call, heat } = CRIMES[what];
    if (!force || call === 0 || now < file.quiet) return;
    file.quiet = now + QUIET;
    const calls = file.who.flashy ? 1 : force.calls * police.beat({ x, y }).calls;
    if (police.dice() >= calls || police.calls.some((c) => c.about === file.who)) return;
    // Somebody is on their way there already.
    if (police.jobs.some(({ place }) => between(place, { x, y }) < SAME)) return;
    if (police.units.some((u) => u.place && between(u.place, { x, y }) < SAME)) return;
    const able = police.town.flow.people.walkers.filter((w) => {
      if (w === victim || w.duty || w.hurt || w.foe || NOT_THEM.has(w.kind.name)) return false;
      if (["fly", "lie", "work", "fight", "call"].includes(w.state)) return false;
      return Math.hypot(w.x - x, w.y - y) < call && police.clear(w, { x, y });
    });
    // One of those who stood close, so there is a chance to stop them.
    const near = able.sort((p, q) => between(p, { x, y }) - between(q, { x, y })).slice(0, CLOSEST);
    const w = near[Math.floor(police.dice() * near.length)];
    const long = file.who.flashy ? FULL_BAG.call : CALL;
    if (w) police.calls.push({ w, about: file.who, heavy: heat > 1, x, y, since: now, t: 0, long });
  }
  /**
   * People ran out of a shop there because of `who`, and this one of them calls as soon as they have their breath back. Nobody
   * does when the police are on their way there already. Whether they call. Whoever stops them in time stops the call too.
   */
  export function ranOut(police: Office, who: Guest, w: Walker, x: number, y: number): boolean {
    const { force, now } = police;
    if (!force || who.police || police.calls.some((c) => c.about === who)) return false;
    if (police.jobs.some(({ place }) => between(place, { x, y }) < SAME)) return false;
    if (police.units.some((u) => u.place && between(u.place, { x, y }) < SAME)) return false;
    police.fileOf(who).quiet = now + QUIET;
    const about = { about: who, heavy: true, x, y };
    police.calls.push({ w, ...about, since: now, t: 0, long: CALL, ran: true });
    return true;
  }
  export function phones(police: Office) {
    const { flow } = police.town;
    const { people } = flow;
    for (const c of [...police.calls]) {
      const { w } = c;
      const down = w.hurt || ["fly", "lie", "fight"].includes(w.state);
      if (down || !people.walkers.includes(w) || police.now - c.since > HURRY) {
        police.calls.splice(police.calls.indexOf(c), 1);
        if (w.state === "call") people.hangUp(w);
        continue;
      }
      if (w.state === "call") {
        c.t += TICK;
        if (c.t < c.long) continue;
        police.calls.splice(police.calls.indexOf(c), 1);
        people.hangUp(w);
        police.reported(c, c.heavy);
        continue;
      }
      const calm = w.state === "walk" || w.state === "stand" || (c.ran && w.state === "back");
      if (calm && !w.dazed) {
        // Whoever was scared in between begins again.
        c.t = 0;
        people.phones(w, c.about.hero);
      }
    }
  }
  /** Somebody told the police that something happened there. They send a car to look around (row 324). */
  export function reported(police: Office, { x, y }: Place, heavy: boolean) {
    if (!police.force) return;
    const left = police.force.sent + (heavy ? 1 : 0);
    const next = police.now + police.force.wait * police.beat({ x, y }).wait;
    police.jobs.push({ place: { x, y }, left, next });
  }
  /**
   * Somebody points a gun at who works in a shop with its door there. That one calls, and tells what they look like. Only who
   * is still around when the police come is wanted for it (row 324).
   */
  export function heldUp(police: Office, who: Guest, x: number, y: number) {
    if (!police.force || who.police) return;
    const at = police.now + HELD.calls;
    police.sought.set(who, { x, y, at, told: false, until: at + HELD.lasts });
  }
  export function seeks(police: Office, eyes: readonly Eye[]) {
    for (const [who, s] of police.sought) {
      if (police.now > s.until || !police.town.guests.includes(who)) {
        police.sought.delete(who);
        continue;
      }
      if (police.now < s.at) continue;
      if (!s.told) police.reported(s, true);
      s.told = true;
      const { hero } = who;
      if (who.away || who.gone || between(hero, s) > HELD.far) continue;
      if (!eyes.some((e) => spies(police, e, who))) continue;
      police.sought.delete(who);
      police.accuse(who, HELD.heat);
    }
  }
