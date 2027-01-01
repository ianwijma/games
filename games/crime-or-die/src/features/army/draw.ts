/** The red lines of the army: of a sharpshooter who aims, and of a tank that holds still. They say that a shot comes, and where from. */
import type { Layers } from "../../draw/layers";
import type { Drawer, Drawing } from "../../draw/part";
import { PATTERN } from "../../draw/solids";
import { shooterFor } from "../../play/army";
import { outOf, trace } from "../../play/shots";
import type { World } from "../../play/world";

/**
 * The red line of a sharpshooter who aims (feedback 232): it says that a shot comes, and where from. It stops at the first wall,
 * and at whoever stands in it.
 */
function drawLasers(life: Layers, world: World, clock: number) {
  const { flow, hero, shop } = world;
  const { far } = shooterFor("sharpshooter");
  for (const w of flow.people.walkers) {
    const aims = w.state === "fight" && w.kind.name === "sharpshooter";
    if (!aims || (w.indoors?.id ?? 0) !== shop) continue;
    const dir = Math.atan2(w.dy, w.dx);
    const [c, s] = [w.dx, w.dy];
    const from = { x: w.x + c * 1.7, y: w.y + s * 1.7, h: w.low, dir };
    const stop = w.indoors ? far * 0.3 : trace(world, from, far, [hero]).far;
    // It trembles a bit, and the end of it is a spot.
    const thick = 0.06 + Math.sin(clock * 23) * 0.012;
    const o = life.roomAt(flow, from.x, from.y, from.h).at(from.x, from.y, c, s, from.h);
    o.box([0, stop], [-thick, thick], [1.18, 1.21], [255, 44, 40], PATTERN.light);
    o.box([stop - 0.2, stop + 0.1], [-0.16, 0.16], [1.95, 2.02], [255, 90, 80], PATTERN.light);
  }
  // The same for a tank (feedback 230): wider, and only while its turret holds still, because then a shell comes.
  if (shop !== 0) return;
  for (const c of world.loose) {
    if (!c.locks) continue;
    const dir = c.dir + (c.arm ?? 0);
    const from = outOf(c, { x: c.x, y: c.y, h: c.h, dir }, 40);
    const stop = trace(world, from, from.far, [hero], c).far;
    const o = life.roomAt(flow, from.x, from.y, c.h);
    o.at(from.x, from.y, Math.cos(dir), Math.sin(dir), c.h);
    const wide = 0.13 + Math.sin(clock * 30) * 0.05;
    o.box([0, stop], [-wide, wide], [1.86, 1.9], [255, 52, 40], PATTERN.light);
  }
}

export const ARMY = {
  street: ({ life, world, clock }: Drawing) => drawLasers(life, world, clock),
} satisfies Drawer;
