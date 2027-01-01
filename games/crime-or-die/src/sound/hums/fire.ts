/** Fire, the water on it, and the weapons that go on for as long as somebody holds them. */
import { armOf } from "../../people/arms";
import { reachOf } from "../../play/slick";
import { hearFrom } from "../around";
import type { Hear } from "../mixer";
import type { Hum } from "../part";
import { onHull } from "./hull";

/** Metres from where it can be heard. */
const REACH = 42;

export const burning = (): Hum => ({
  listen({ world, here, all }) {
    const { hero, loose, town, shop, mess } = world;
    let near: Hear | null = null;
    const burns = (o: { x: number; y: number }, much: number, inside = false) => {
      const how = hearFrom(here, o, REACH, much, inside);
      if (how && (how.loud ?? 0) > (near?.loud ?? 0)) near = how;
    };
    if (shop === 0) for (const f of town.systems.fire.all) burns(f, 1);
    for (const p of town.flames) if (p.shop === shop) burns(p, 0.9, true);
    for (const c of loose) if (c.damage >= 85 && c.fuse > -1.5) burns(onHull(c, here), 1);
    // And oil on the sea, from its edge.
    for (const p of town.systems.oil.all) {
      if (p.lit < 0.4 || shop !== 0) continue;
      const far = Math.max(0.1, Math.hypot(here.x - p.x, here.y - p.y));
      const part = Math.min(1, reachOf(p) / far);
      burns({ x: p.x + (here.x - p.x) * part, y: p.y + (here.y - p.y) * part }, 1);
    }
    if (mess.burns(hero)) burns(hero, 1, true);
    if (near) all.set("burning", { ...(near as Hear), name: "burning" });
  },
});
/** Water out of the closest hose of the fire brigade. */
export const hoses = (): Hum => ({
  listen({ world, here, all }) {
    let wet: Hear | null = null;
    for (const { line, spray } of world.town.systems.fire.hosesFor(world)) {
      const end = line.at(-1);
      const how = spray && end ? hearFrom(here, end, REACH, 0.9, true) : null;
      if (how && (how.loud ?? 0) > (wet?.loud ?? 0)) wet = how;
    }
    if (wet) all.set("hose", { ...wet, name: "wash", rate: 1.5 });
  },
});
/** Flamethrowers, their own and those of friends. */
export const flamers = (): Hum => ({
  listen({ world, here, mates, all }) {
    const { fight, shop } = world;
    if (fight.arm.gun?.shot === "flame" && fight.blow) all.set("flame", { name: "flame" });
    for (const m of mates) {
      if (!m.blow || m.shop !== shop || armOf(m.arm).gun?.shot !== "flame") continue;
      const how = hearFrom(here, m, REACH, 1, true);
      if (how) all.set(`flame:${m.id}`, { ...how, name: "flame" });
    }
  },
});
/** Of a minigun, that turn before it shoots. */
export const barrels = (): Hum => ({
  listen({ world, all }) {
    const { fight } = world;
    const { spins } = fight.arm;
    if (!spins || fight.spun <= 0) return;
    const part = Math.min(1, fight.spun / spins);
    all.set("barrels", { name: "barrels", loud: part, rate: 0.4 + part * 0.7 });
  },
});
