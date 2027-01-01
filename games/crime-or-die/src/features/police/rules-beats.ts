/**
 * Officers on foot, two by two, along the busy streets (decision 567): how many there are, and where they come from and go to
 * without anybody seeing it. They belong to nobody's car. What they do when something happens is in `play/patrol/onfoot.ts`. No screen.
 */
import type { ZoneName } from "../../map/settings";
import { CREW, lookOf } from "../../people/folk";
import type { Branch } from "../../play/branch";
import type { Headquarters } from "../../play/headquarters";
import type { Strength } from "../../play/law";
import { Patrol } from "../../play/patrol";

/** How many pairs there are round somebody who plays, by day. Anywhere else there are none. */
const PAIRS: Partial<Record<ZoneName, number>> = {
  ...{ downtown: 4, "leisure-coast": 2, waterfront: 1, airport: 1, "rich-side": 1, "poor-side": 1 },
};
/** By how many police somebody wants in their world. */
const MORE: Record<Strength, number> = { off: 0, low: 0.5, normal: 1, high: 1.5 };
/** Late at night only so many of them are left. */
const NIGHT = 0.5;
/** Seconds between two looks, metres in which those of somebody count, and from everybody where they go again. */
const [EVERY, ROUND, AWAY] = [1.5, 85, 95];
/** Metres from somebody who plays where a new pair begins, at least, and how many more. */
const [FROM, SPREAD] = [46, 34];
/** Spots they try at one time. */
const TRIES = 5;

/** How many pairs walk there at that hour. */
export function pairsIn(zone: ZoneName | null, hour: number, strength: Strength): number {
  const by = hour < 6 || hour >= 23 ? NIGHT : 1;
  return Math.round((zone ? (PAIRS[zone] ?? 0) : 0) * by * MORE[strength]);
}

export class Beats implements Branch {
  private next = Number.NEGATIVE_INFINITY;
  private turn = 0;
  constructor(private readonly police: Headquarters) {}

  tick() {
    const { police } = this;
    const { town, now, units } = police;
    if (now < this.next) return;
    this.next = now + EVERY;
    for (const u of units) if (u.foot && u.idle && police.alone(u.spot, AWAY)) u.vanish();
    const { flow, guests } = town;
    // In a city without people nobody walks a beat.
    if (flow.walkers <= 0) return;
    const g = guests[this.turn++ % Math.max(1, guests.length)];
    if (!g || g.gone || Math.abs(g.hero.h) > 3) return;
    const { x, y } = g.hero;
    const wants = pairsIn(flow.finder.zoneAt(x, y), flow.hour, police.strength);
    const near = units.filter((u) => {
      return u.foot && !u.gone && Math.hypot(u.spot.x - x, u.spot.y - y) < ROUND;
    });
    if (near.length >= wants) return;
    for (let k = 0; k < TRIES; k++) {
      const [way, far] = [police.dice() * Math.PI * 2, FROM + police.dice() * SPREAD];
      const at = { x: x + Math.cos(way) * far, y: y + Math.sin(way) * far };
      if (!police.alone(at, FROM * 0.8)) continue;
      const look = () => lookOf(CREW.officer, Math.floor(police.dice() * 1e6));
      const pair = flow.people.pair(at.x, at.y, [look(), look()], g.hero);
      if (!pair) continue;
      const unit = new Patrol(police);
      unit.foot = true;
      for (const w of pair) unit.enlist(w.look, w);
      units.push(unit);
      return;
    }
  }
}
