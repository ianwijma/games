/**
 * What the traffic and the people on the street have to stay away from: every loose car, trailer and player, as circles. Once in every step.
 * Who waits for one of those is in `traffic/flow.ts`. No screen.
 */
import { speedOf, type Box } from "../../drive/car";
import { Body } from "../../traffic/body";
import type { Flow } from "../../traffic/flow";
import { carOf, type Guest } from "../guest";
import type { Town } from "../town";



  /** Lets the traffic and the people see what they have to stay away from. */
  export function tell(town: Town) {
    const { flow } = town;
    const list: Flow["others"] = [];
    const put = (b: Box, who: Body, h = 0) => {
      const r = b.wide / 2;
      const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
      const parts = Math.max(1, Math.ceil((b.long - 2 * r) / 1.8));
      for (let k = 0; k <= parts; k++) {
        const a = -b.long / 2 + r + ((b.long - 2 * r) * k) / parts;
        list.push({ x: b.x + c * a, y: b.y + s * a, r, who, h });
      }
    };
    /** Whether the traffic is up there too: on a highway, or on a ferry with its cars. */
    const isAmongThem = (o: { x: number; y: number; h: number }) =>
      flow.highways.carries(o.x, o.y, o.h) || town.systems.ships.ferryUnder(o) !== null;
    for (const c of town.loose) {
      // On a ramp or down in a storm drain nobody on the street minds them.
      if (Math.abs(c.h) > 0.25 && !isAmongThem(c)) continue;
      const driver = town.driverOf(c);
      const who = driver ? shadowOf(town, driver) : new Body(-2e9, "car", c.long, c.wide, 0);
      const v = speedOf(c);
      [who.v, who.loose, who.horns] = [v, c, driver?.horn === true];
      [who.dx, who.dy] = v > 1 ? [c.vx / v, c.vy / v] : [Math.cos(c.dir), Math.sin(c.dir)];
      put(c, who, c.h);
      if (c.trailer) put(c.trailer, who, c.h);
    }
    for (const t of town.trailers) put(t, new Body(-2e9, "car", t.long, t.wide, 0));
    for (const { hero, away } of town.guests) {
      // Drivers brake for them, but no harder than a car can. In the air nobody can do a thing.
      const stands = Math.abs(hero.h) < 0.25 || isAmongThem(hero);
      if (carOf(hero) || away || hero.z > 0 || !stands) continue;
      const who = new Body(-2e9, "car", 0.7, 0.7, 0);
      [who.dx, who.dy, who.v] = [hero.dx, hero.dy, Math.min(4, hero.v)];
      list.push({ x: hero.x, y: hero.y, r: 0.4, who, h: hero.h });
    }
    flow.others = list;
  }
  /** The same one every step, so who waits for them knows them again. */
  function shadowOf(town: Town, g: Guest): Body {
    let own = town.shadows.get(g);
    if (!own) {
      own = new Body(-1e9, "car", 4.5, 1.9, 0);
      town.shadows.set(g, own);
    }
    return own;
  }
