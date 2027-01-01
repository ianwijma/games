/** The bags with cash: somebody puts theirs down or loses it, picks one up, or takes what a friend has who lies there. */
import { BESIDE } from "../../people/health";
import type { Handlers } from "../../room/handler";
import type { Host } from "../../room/part";
import type { Visitor } from "../../room/visitor";

/** All they have on them lies there now, in a bag. */
function empty({ town }: Host, v: Visitor, { x, y }: { x: number; y: number }, lost: boolean) {
  town.systems.finds.leaveBag(v, v.money, x, y);
  if (lost) v.tally.lost += Math.round(v.money);
  v.money = 0;
}

export const FINDS = {
  bag(host, v, r) {
    const { hero } = v;
    const [, x, y, lost] = r;
    // From where they are, and no further than they can throw it out of a car.
    const near = Math.hypot(x - hero.x, y - hero.y) < host.armOf(v);
    empty(host, v, near ? { x, y } : hero, lost);
  },
  grab({ town }, v, r) {
    town.systems.finds.grab(v, r[1]);
  },
  rob(host, v, r) {
    const { hero } = v;
    const o = host.guests.get(r[1]);
    // Only of who cannot do a thing about it, and it is not theirs yet: it falls between the two of them.
    if (!o || o === v || o.pose?.state !== "down" || o.shop !== v.shop) return;
    if (Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) > BESIDE * 2) return;
    empty(host, o, { x: (o.hero.x + hero.x) / 2, y: (o.hero.y + hero.y) / 2 }, true);
  },
} satisfies Partial<Handlers>;
