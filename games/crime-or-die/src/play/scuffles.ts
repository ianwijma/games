/**
 * What it costs whoever plays when somebody in a shop hits back or shoots (decisions 561 to 563): a customer, who works there, or
 * a guard. Who does that, and when, is in `shops/nerves.ts`. Only the page of who plays there knows where those people stand. No
 * screen.
 */
import { hash, unit } from "../map/index";
import { numberOfArm } from "../people/arms";
import { BRAWLS } from "../people/temper";
import type { Inside, Person } from "../shops/inside";
import { chanceOf } from "./law";
import { shooterOf } from "./lives";
import type { World } from "./world";

/** What is left of a blow of a guard: it has to hurt, but not every one of them as much as that of somebody who is furious. */
const TRAINED = 0.75;
/** How well a guard shoots, compared with somebody who only happens to have a gun. */
const PRACTISED = 1.15;

export class Scuffles {
  /** How many shots that were already, for the dice. */
  private shots = 0;
  constructor(private readonly me: World) {}

  /** Everybody in there who hit or shot in this step. */
  step(inside: Inside) {
    const { blows } = inside.nerves;
    if (blows.length === 0) return;
    for (const p of blows.splice(0)) {
      // A friend gets it on their own page.
      if (p.nerve?.foe?.mine) this.lands(inside, p);
    }
  }
  private lands(inside: Inside, p: Person) {
    const { me } = this;
    const { hero } = me;
    const { nerve, guard } = p;
    if (!nerve || me.vitals.condition !== "up") return;
    const { tool } = nerve;
    const { hurts, push, aims } = BRAWLS[tool];
    const [x, y] = inside.toMap(p.a, p.b);
    const far = Math.hypot(hero.x - x, hero.y - y) || 1;
    const how = guard ? "guard" : shooterOf(p.look.kind.name);
    if (aims === undefined) {
      const [c, s] = [(hero.x - x) / far, (hero.y - y) / far];
      me.mess.noise(tool === "bat" ? "whack" : "punch", hero.x, hero.y);
      me.fight.beaten(hurts * (guard ? TRAINED : 1), c * push, s * push, how);
      return;
    }
    const [a, b] = [0, 1].map((k) => unit(hash(this.shots, k, 29, 97))) as [number, number];
    this.shots++;
    const hits = a < chanceOf(aims * (guard ? PRACTISED : 1), far, hero.v, false);
    const off = hits ? 0 : (b < 0.5 ? -1 : 1) * Math.atan2(0.8 + b * 1.8, Math.max(2, far));
    const dir = Math.atan2(hero.y - y, hero.x - x) + off;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const arm = numberOfArm(tool === "shotgun" ? "shotgun" : "pistol");
    me.fight.seen({ x: x + c * 0.6, y: y + s * 0.6, h: hero.h, dir }, arm);
    // And everybody else in there hears that too.
    inside.panic(p, "shot");
    if (hits) me.fight.beaten(hurts, c * push, s * push, how);
  }
}
