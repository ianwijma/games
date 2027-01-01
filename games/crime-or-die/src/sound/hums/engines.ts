/** What drives and sails: engines, wheels, tyres, and the tram. */
import { speedOf } from "../../drive/car";
import { DRIVES } from "../../drive/vehicles/drives";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Body } from "../../traffic/body";
import { hearFrom } from "../around";
import { motorOf, mouthOf, type Revs, runs, voicesOf } from "../gears";
import type { Hear } from "../mixer";
import type { Hum, Humming } from "../part";

/** Metres from where they can be heard. */
const REACH = { engine: 46, tank: 90, tram: 48, skid: 48 } as const;
/** Engines of others at once: the loudest ones. */
const ENGINES = 5;

/** Their own and those of others are one part: whoever gets out still hears the same engine. */
export const engines = (): Hum => {
  const all = new WeakMap<object, Revs & { v: number }>();
  const rev = (
    o: object,
    drive: keyof typeof DRIVES,
    v: number,
    gas: number | null,
    dt: number,
  ) => {
    const motor = motorOf(drive);
    if (!motor) return null;
    const was = all.get(o);
    // Who drives it knows how hard they push. Of others it shows in how much faster they get.
    const faster = (v - (was?.v ?? v)) / Math.max(0.01, dt);
    const foot = gas ?? (v < 0.6 ? 0 : Math.min(1, Math.max(0.12, faster * 0.3 + 0.2)));
    const revs = { ...runs(was, motor, drive, v, foot, dt), v };
    all.set(o, revs);
    return { revs, motor };
  };
  return {
    listen(at) {
      wheels(at, rev);
      traffic(at, rev);
    },
  };
};
type Rev = (
  o: object,
  drive: keyof typeof DRIVES,
  v: number,
  gas: number | null,
  dt: number,
) => { revs: Revs; motor: NonNullable<ReturnType<typeof motorOf>> } | null;

/** What they sit in themselves. */
function wheels(at: Humming, rev: Rev) {
  const { world, dt, all } = at;
  const { hero, foot } = world;
  const car = carOf(hero);
  if (!car || car.damage >= 100) return;
  const v = speedOf(car);
  const { family, drive } = car.vehicle;
  const made = rev(car, drive, v, hero.car ? foot : null, dt);
  const id = at.idOf(car);
  // Off a wave the propeller has no water to push, so the engine screams.
  const flies = (car.float?.air ?? 0) > 0.06;
  if (made) {
    for (const { name, loud, rate } of voicesOf(made.motor, made.revs)) {
      const dull = mouthOf(made.revs);
      all.set(`${id}:${name}`, { name, loud, rate: flies ? rate * 1.35 : rate, dull });
    }
  }
  const part = v / DRIVES[drive].top;
  if (family === "boat") {
    const loud = flies ? 0 : Math.min(1, part * 1.2);
    all.set("wash", { name: "wash", loud, rate: 0.8 + part * 0.4 });
    return;
  }
  all.set("rolls", { name: "rolls", loud: Math.min(1, (v / 34) ** 1.6), rate: 0.7 + v / 45 });
  tyres(at, car, v, {});
}
function tyres({ all, idOf }: Humming, car: Loose, v: number, how: Hear) {
  const id = idOf(car);
  const { loud = 1 } = how;
  if (car.marks && v > 3) {
    const much = Math.min(1, 0.35 + Math.abs(car.slide) * 1.1) * Math.min(1, v / 9);
    const rate = 0.86 + Math.min(0.3, v / 90) + (car.dice - 0.5) * 0.12;
    all.set(`${id}:skid`, { ...how, name: "skid", loud: loud * much, rate });
  }
  if (car.flat && v > 1.5 && car.vehicle.family !== "boat") {
    const much = loud * Math.min(1, v / 12);
    all.set(`${id}:rims`, { ...how, name: "rims", loud: much, rate: 0.7 + v / 30 });
  }
  if (car.burst) all.set(`${id}:nitro`, { ...how, name: "nitro", loud });
}
/** What drives round them: the loudest few of it. */
function traffic(at: Humming, rev: Rev) {
  const { world, here, dt, all } = at;
  const { loose, flow, hero } = world;
  const own = carOf(hero);
  const near: { o: Body | Loose; v: number; how: Hear; drive: keyof typeof DRIVES }[] = [];
  const hear = (o: Body | Loose, v: number, drive: keyof typeof DRIVES) => {
    const reach = drive === "tank" || drive === "tracks" ? REACH.tank : REACH.engine;
    const how = hearFrom(here, o, reach);
    if (how) near.push({ o, v, how, drive });
  };
  for (const c of loose) {
    if (c === own || c.damage >= 100) continue;
    const v = speedOf(c);
    const how = v > 1 || c.driven ? hearFrom(here, c, REACH.skid) : null;
    if (how) tyres(at, c, v, how);
    // Nobody left it running.
    if (v > 0.6 || c.driven) hear(c, v, c.vehicle.drive);
  }
  let tram: { b: Body; how: Hear } | null = null;
  for (const b of flow.bodies) {
    if (b.kind === "tram") {
      const how = b.v > 0.5 ? hearFrom(here, b, REACH.tram) : null;
      if (how && (how.loud ?? 0) > (tram?.how.loud ?? 0)) tram = { b, how };
    } else hear(b, b.v, b.vehicle?.drive ?? "bus");
  }
  if (tram) all.set("tram", { ...tram.how, name: "rails", rate: 0.5 + tram.b.v / 16 });
  near.sort((a, b) => (b.how.loud ?? 0) - (a.how.loud ?? 0));
  for (const { o, v, how, drive } of near.slice(0, ENGINES)) {
    const made = rev(o, drive, v, null, dt);
    const [best] = made ? voicesOf(made.motor, made.revs).sort((a, b) => b.loud - a.loud) : [];
    if (!best) continue;
    const loud = (how.loud ?? 0) * best.loud * 0.8;
    all.set(`${at.idOf(o)}:motor`, { ...how, name: best.name, loud, rate: best.rate });
  }
}
