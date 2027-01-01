/**
 * Two cars that touch on a page. Their own one drives into something, and what it hits flies off here at once: the town hears of it, and does
 * it over. When another player drives that one, both pages see the blow, each a bit later than the other. So it counts once, on whichever page it
 * was seen first, and the other page hears what it did. How two cars bounce is a rule of the town: `play/town/crashing.ts`.
 */
import { knocked } from "../../drive/boat";
import { crashTips } from "../../drive/heft";
import { isBoat } from "../../drive/vehicles";
import type { Loose } from "../../play/loose";
import type { TownEvent } from "../wire/events";
import { type CarPage, nothing, OWN, PUSH, passesOn } from "./cars";

/** Seconds that a car of another player moves by itself after a blow, and from how hard a blow on, in metres per second. */
const [REELS, RAMS] = [0.5, 1.5];
/** Only when a blow changes its speed by this part or more. */
const THROWN = 0.35;
/** Seconds after which it has to show again what the other player really does with it, such as braking. */
const LONGEST = 1.5;
/** Seconds in which a blow between two players counts once, on whichever page it was seen first. */
const ONE_BLOW = 0.8;
/** Seconds until a blow that another page told about can be seen here too. */
const IN_SIGHT = 0.6;

/** How hard it was, and how heavy the other one is. */
type Hurt = (hard: number, other: number) => void;

/** `rule`: what the town makes of it when these two touch. It says how hard it was while it runs, or nothing when they did not. */
export function meets(page: CarPage, a: Loose, b: Loose, hurt: Hurt, rule: (hurt: Hurt) => void) {
  const { x, y, dir, vx, vy, spin } = a;
  const other = { x: b.x, y: b.y, dir: b.dir, vx: b.vx, vy: b.vy, spin: b.spin };
  let hard = 0;
  rule((much, other) => {
    hard = much;
    hurt(much, other);
  });
  const f = page.cars.get(b);
  if (hard <= 0 || !f || page.me?.hero.car !== a) return;
  if (f.driver !== null) {
    // They felt this blow already, when the other page said so. Here it only comes into sight now, and all it
    // still does is keep the two apart.
    const known = page.now - f.warned < IN_SIGHT;
    if (hard >= RAMS && known) Object.assign(a, { vx, vy, spin });
    // What another player drives also reels for a moment. Otherwise it would drive on right through them, until
    // the news comes that it was hit.
    if (hard >= RAMS && !known) f.rammed = page.now;
    // As long as they touch it keeps what it got. Back at the speed it had, it would get the same push twice.
    // A lorry hardly feels it. It drives on, so here it goes on following whoever drives it.
    const thrown = Math.hypot(b.vx - other.vx, b.vy - other.vy);
    const reels = f.own > page.shownAt;
    if (!reels) f.reeled = page.now;
    const light = reels || thrown > THROWN * Math.hypot(other.vx, other.vy);
    if (light && page.now - f.reeled < LONGEST) page.hand(f, REELS);
    // They are the one who is pushed. What that does to the other, the other page says. A real blow is always
    // news, whoever pushed until now.
    if (page.now - f.told < ONE_BLOW && (known || hard < RAMS)) return;
    const { give } = f;
    give.dvx += b.vx - other.vx;
    give.dvy += b.vy - other.vy;
    give.dspin += b.spin - other.spin;
    give.hard = Math.max(give.hard, hard);
    if (hard >= 3) passesOn(page, b, f);
    return;
  }
  page.hand(f, OWN);
  const again = page.now - f.pushed;
  if (again < PUSH && hard < 3) return;
  f.pushed = page.now;
  const turned = (d: number) => d % (Math.PI * 200);
  const { x: ox, y: oy, vx: ovx, vy: ovy, spin: ospin } = other;
  page.send([
    ...(["hit", page.refTo(b), x, y, turned(dir), vx, vy, spin] as const),
    // This page is a bit behind the town, so there the other one is further on already. The town does it over
    // with both where they were here, at that moment.
    ...([page.shownAt, ox, oy, turned(other.dir), ovx, ovy, ospin] as const),
  ]);
}

/** On the page of another player they were hit. When they did not feel it here, they do now. */
export function felt(
  page: CarPage,
  { car, dvx, dvy, dspin, hard }: Extract<TownEvent, { k: "ram" }>,
) {
  const { me } = page;
  const own = me?.hero.car;
  const other = page.byId.get(car);
  const f = other && page.cars.get(other);
  if (!me || !own || !f || page.now - f.rammed < ONE_BLOW) return;
  // Only a real blow, so not every piece of a long push.
  if (hard >= RAMS) f.warned = page.now;
  f.told = page.now;
  f.give = nothing();
  Object.assign(own, { vx: own.vx + dvx, vy: own.vy + dvy, spin: own.spin + dspin });
  crashTips(own, dvx, dvy);
  if (own.float && isBoat(other)) knocked(own.float, hard, other.mass / (own.mass + other.mass));
  me.rammed(hard);
}
