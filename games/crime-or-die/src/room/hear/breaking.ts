/** What breaks on the street and in a building. */
import type { Handlers } from "../handler";
import { CUTS, PANES } from "../reach";

/** What flies around when a piece with a name that begins like this breaks. Everything else is stone. */
const MADE_OF: Readonly<Record<string, string>> = { glass: "glass", stuff: "boards" };

export const BREAKING = {
  smash(host, v, r) {
    const { town } = host;
    // Only what really stands there, or a broken page could fill the list of what is gone. So no tree of a land either: that one stays.
    const k = v.near.kerbs.find((o) => o.key === r[1] && o.what !== "car" && !o.stays);
    if (k) town.smash(k, r[2], r[3], v);
  },
  cart(host, v, r) {
    const { town } = host;
    const c = v.near.carts.find((o) => o.key === r[1]);
    if (c) town.trample(c, r[2], r[3], v);
  },
  panel(host, v, r) {
    const { town } = host;
    const { hero } = v;
    if (r[1].startsWith("pier:")) {
      // Only out of a boat, and right where that is.
      const plank = town.ground.planks.of(r[1]);
      const { rafts } = town.systems;
      const { car } = hero;
      if (!plank || !car) return;
      // It can have floated away from its pier.
      const [x, y] = rafts.of(r[1])?.toMap(plank.x, plank.y) ?? [plank.x, plank.y];
      const far = Math.hypot(x - car.x, y - car.y);
      if (far < car.long + 25) rafts.splinter(plank, r[2], r[3], v);
      return;
    }
    const p = v.near.panels.find((o) => o.key === r[1]);
    if (p) town.tearDown(p.key, p.x, p.y, r[2], r[3], p.kind.name, v);
  },
  glass(host, v, r) {
    const { town } = host;
    const { hero } = v;
    // Which panes and pieces there are only the pages know. Close to them it has to be, and each breaks once.
    const [, key, x, y, vx, vy] = r;
    if (town.stands.taken.has(key) || Math.hypot(x - hero.x, y - hero.y) > PANES) return;
    const made = MADE_OF[key.slice(0, 5)] ?? "wall";
    town.tearDown(key, x, y, vx, vy, made, v);
    if (/^(?:front|bite):/.test(key)) town.police.crime(v, "wreck", x, y);
    if (v.shop === 0) town.flow.people.alarm(x, y, made === "glass" ? 9 : 16, 0, "blow");
  },
  path({ town }, { hero }, [, x, y, wide]) {
    if (Math.hypot(x - hero.x, y - hero.y) < CUTS) town.paths.cut(x, y, wide);
  },
} satisfies Partial<Handlers>;
