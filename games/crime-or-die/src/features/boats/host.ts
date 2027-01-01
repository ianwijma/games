/** What they do with a boat. */
import { ROPE } from "../../drive/drift";
import { isBoat } from "../../drive/vehicles";
import { isShip } from "../../play/vessel";
import type { Handlers } from "../../room/handler";
import { BELIEVED, REACH } from "../../room/reach";

export const BOATS = {
  moor(host, v, r) {
    const { town } = host;
    const boat = host.find(v, r[1]);
    const [, , rope, x, y] = r;
    // Where it lay on their page. Somebody else can sail it by now.
    const mine = boat && (town.driverOf(boat) ?? v) === v;
    if (!boat || !mine || !isBoat(boat) || isShip(boat)) return;
    if (Math.hypot(boat.x - x, boat.y - y) > BELIEVED) return;
    if (rope >= 0) Object.assign(boat, { x, y, vx: 0, vy: 0, spin: 0 });
    town.moors(v, boat, rope < 0 ? null : { x, y, rope: Math.min(rope, ROPE) });
  },
  boards(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, key] = r;
    // Only when nobody was first: by then it can be at sea.
    const k = v.near.kerbs.find((o) => o.key === key && o.what === "car");
    if (k && !town.stands.taken.has(key) && Math.hypot(k.x - hero.x, k.y - hero.y) < REACH) {
      town.boards(k);
    }
  },
} satisfies Partial<Handlers>;
