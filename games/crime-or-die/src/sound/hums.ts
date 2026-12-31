/**
 * What there is to hear for as long as it goes on: engines, tyres, sirens, fire, the rain, and the place itself. As `ears.ts` it
 * only looks at what the page shows already.
 */
import { speedOf } from "../drive/car";
import { DRIVES } from "../drive/vehicles";
import type { ZoneName } from "../map/settings";
import { armOf } from "../people/arms";
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import { reachOf } from "../play/oil";
import { isDoomed } from "../play/shipwreck";
import type { World } from "../play/world";
import { sortOf } from "../shops/sorts";
import type { Body } from "../traffic/flow";
import { planesAt } from "../traffic/planes";
import { type Here, hearFrom, hereOf, type SkyNow } from "./around";
import type { SoundName } from "./bank";
import { motorOf, mouthOf, type Revs, runs, voicesOf } from "./gears";
import type { Hear, Keeps, Speaker } from "./mixer";

/** Another player, as far as that can be heard. */
export interface Mate {
  id: string;
  x: number;
  y: number;
  shop: number;
  arm: number;
  blow: object | null;
  /** The number of the car they sit in, and whether they lean on its horn. */
  car: number;
  horn?: boolean;
}
/** Every car has a horn of its own, a bit higher or lower. */
export function hornOf({ vehicle: { family, drive }, mass, dice }: Loose): {
  name: SoundName;
  rate: number;
} {
  const rate = 0.9 + dice * 0.2;
  if (family === "boat") return { name: drive === "dinghy" ? "hornSmall" : "hornShip", rate };
  if (family === "bike") return { name: "hornSmall", rate };
  return { name: mass > 4000 ? "hornBig" : "horn", rate };
}
/**
 * The alarm on a ship that everybody has to leave, as it is at sea: seven short blasts and a long one, again and again. `t`: seconds
 * since it began.
 */
export function abandons(t: number): boolean {
  if (t < 0) return false;
  const now = t % (SHORTS + LONG + 1);
  return now < SHORTS ? now % 0.9 < 0.5 : now < SHORTS + LONG;
}
const [SHORTS, LONG] = [7 * 0.9, 2.6] as const;
/** The part of a car that is closest to who hears it. Of a ship that can be fifty metres from its middle. */
function onHull(c: Loose, { x, y }: { x: number; y: number }): { x: number; y: number } {
  const [dx, dy] = [Math.cos(c.dir), Math.sin(c.dir)];
  const half = Math.max(0, (c.long - c.wide) / 2);
  const a = Math.max(-half, Math.min(half, (x - c.x) * dx + (y - c.y) * dy));
  return { x: c.x + dx * a, y: c.y + dy * a };
}
/** Metres from where they can be heard. */
const REACH = {
  ...{ engine: 46, tank: 90, tram: 48, skid: 48, fire: 42 },
  ...{ horn: 80, siren: 150, rotor: 150, jet: 420, train: 130 },
} as const;
/** Seconds before a train is there that it warns who stands on its track, for how long, and until it does so again. */
const WARNS = { ahead: 4, long: 1.3, rests: 2.6 } as const;
/** Engines of others at once: the loudest ones. */
const ENGINES = 5;
/** Seconds a place takes to sound like itself, and between two looks round for the sea and who is there. */
const [SETTLES, LOOKS] = [0.9, 0.5];
/** How much of the street comes in through the windows of a car. */
const WINDOWS = 0.55;
/** Seconds somebody stands behind them before they lean on their horn, for how long, and until anybody does so again. */
const HONKS = { waits: 2.6, long: 0.5, rests: 2.2, near: 13 } as const;

/** Shops full of machines that hope that somebody sits down. */
const BLEEPS: ReadonlySet<string> = new Set([
  ...(["Casino", "Grand casino", "Slot hall", "Backroom gambling", "Arcade"] as const),
]);
/** How much of the city, birds, crickets and wind there is in a zone, from 0 to 1. Between houses nobody hears the wind. */
const ZONES: Readonly<
  Record<ZoneName, readonly [city: number, birds: number, crickets: number, wind: number]>
> = {
  downtown: [1, 0.08, 0, 0],
  waterfront: [0.8, 0.12, 0, 0.08],
  "rich-side": [0.45, 0.6, 0.5, 0],
  "poor-side": [0.8, 0.15, 0.1, 0],
  suburbs: [0.35, 0.8, 0.8, 0],
  industry: [0.7, 0.06, 0.05, 0.1],
  "leisure-coast": [0.5, 0.4, 0.3, 0.12],
  countryside: [0.08, 1, 1, 0.25],
  parks: [0.25, 1, 0.9, 0.04],
  airport: [0.6, 0.15, 0.2, 0.3],
  "ultra-rich": [0.15, 0.9, 0.8, 0.05],
};
const PLACES = [
  ...(["city", "birds", "crickets", "wind", "sea", "harbour", "crowd", "casino", "metro"] as const),
  "uproar" as const,
];
/** How hard rain sounds on them, on the roof of a car, and on that of a building, where nothing is left above so many hertz. */
const RAIN = { open: 0.75, car: 0.6, house: { loud: 0.28, dull: 700 }, pours: 0.55 } as const;
/** Metres from where people who run for their life can be heard together, and how many of them make all the noise there is. */
const UPROAR = { reach: 55, many: 6 } as const;
type Place = (typeof PLACES)[number];

export class Hums {
  private readonly revs = new WeakMap<object, Revs & { v: number }>();
  private readonly ids = new WeakMap<object, string>();
  private last = 0;
  private now = 0;
  private looked = Number.NEGATIVE_INFINITY;
  /** How much there is of everything here, and how much of it they hear by now. */
  private goal: Record<Place, number> = { ...SILENT };
  private readonly level: Record<Place, number> = { ...SILENT };
  private planes: { x: number; y: number; z: number }[] = [];
  private gulls = 6;
  /** Who has been standing behind them, and for how long. Who leans on their horn, and until when. */
  private readonly behind = new Map<object, number>();
  private readonly honking = new Map<Body, { until: number; name: SoundName }>();
  private quiet = 0;
  /** How fast the train they are in goes. */
  private ride = { x: 0, y: 0, v: 0 };

  constructor(
    private readonly out: Speaker,
    private readonly dice: () => number = Math.random,
  ) {}

  private idOf(o: object): string {
    let id = this.ids.get(o);
    if (!id) {
      id = `${++this.last}`;
      this.ids.set(o, id);
    }
    return id;
  }

  /** What goes on now. `dt`: seconds since the last time. */
  listen(world: World, sky: SkyNow, dt: number, mates: readonly Mate[] = []) {
    this.now += dt;
    const here = hereOf(world);
    const all = new Map<string, Keeps>();
    this.wheels(world, dt, all);
    this.traffic(world, here, dt, all);
    this.law(world, here, all);
    this.fire(world, here, mates, all);
    this.horns(world, here, mates, all);
    this.honk(world, here, dt, all);
    this.places(world, here, sky, dt, all);
    this.out.keep(all);
  }

  // --- Wheels ---

  private rev(o: object, drive: keyof typeof DRIVES, v: number, gas: number | null, dt: number) {
    const motor = motorOf(drive);
    if (!motor) return null;
    const was = this.revs.get(o);
    // Who drives it knows how hard they push. Of others it shows in how much faster they get.
    const faster = (v - (was?.v ?? v)) / Math.max(0.01, dt);
    const foot = gas ?? (v < 0.6 ? 0 : Math.min(1, Math.max(0.12, faster * 0.3 + 0.2)));
    const revs = { ...runs(was, motor, drive, v, foot, dt), v };
    this.revs.set(o, revs);
    return { revs, motor };
  }
  /** What they sit in themselves. */
  private wheels(world: World, dt: number, all: Map<string, Keeps>) {
    const { hero, foot } = world;
    const car = carOf(hero);
    if (!car || car.damage >= 100) return;
    const v = speedOf(car);
    const { family, drive } = car.vehicle;
    const made = this.rev(car, drive, v, hero.car ? foot : null, dt);
    const id = this.idOf(car);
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
    this.tyres(car, v, {}, all);
  }
  private tyres(car: Loose, v: number, how: Hear, all: Map<string, Keeps>) {
    const id = this.idOf(car);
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
  private traffic(world: World, here: Here, dt: number, all: Map<string, Keeps>) {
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
      if (how) this.tyres(c, v, how, all);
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
      const made = this.rev(o, drive, v, null, dt);
      const [best] = made ? voicesOf(made.motor, made.revs).sort((a, b) => b.loud - a.loud) : [];
      if (!best) continue;
      const loud = (how.loud ?? 0) * best.loud * 0.8;
      all.set(`${this.idOf(o)}:motor`, { ...how, name: best.name, loud, rate: best.rate });
    }
  }

  /** Whoever plays leans on their horn, and so do their friends. */
  private horns(world: World, here: Here, mates: readonly Mate[], all: Map<string, Keeps>) {
    const { hero, horn, loose } = world;
    if (horn && hero.car) all.set("horn", hornOf(hero.car));
    for (const m of mates) {
      if (!m.horn) continue;
      const how = hearFrom(here, m, REACH.horn);
      const car = loose.find((c) => c.id === m.car);
      const own = car ? hornOf(car) : { name: "horn" as const };
      if (how) all.set(`horn:${m.id}`, { ...how, ...own });
    }
    // A ship that burns tells everybody to leave it.
    for (const c of loose) {
      if (!isDoomed(c) || !abandons(world.town.spills.burnsFor(c))) continue;
      const how = hearFrom(here, onHull(c, here), REACH.horn * 2.5, 1, true);
      if (how) all.set(`horn:${this.idOf(c)}`, { ...how, ...hornOf(c) });
    }
  }
  /** Somebody drives behind them who has seen enough of them. */
  private honk(world: World, here: Here, dt: number, all: Map<string, Keeps>) {
    const { hero, flow, shop } = world;
    const own = carOf(hero);
    const blocks = shop === 0 && !world.away && hero.h > -1 && (own ? speedOf(own) < 1.5 : true);
    for (const b of flow.bodies) {
      const [dx, dy] = [hero.x - b.x, hero.y - b.y];
      const far = dx * b.dx + dy * b.dy - b.long / 2;
      const aside = Math.abs(dy * b.dx - dx * b.dy);
      const waits =
        blocks && b.v < 0.4 && b.stop === null && far > -1 && far < HONKS.near && aside < 1.7;
      if (!waits) {
        this.behind.delete(b);
        continue;
      }
      const t = (this.behind.get(b) ?? 0) + dt;
      this.behind.set(b, t);
      if (t < HONKS.waits + b.dice * 2 || this.now < this.quiet) continue;
      this.behind.set(b, HONKS.waits * (0.2 - b.dice * 0.8));
      this.quiet = this.now + HONKS.rests * (0.6 + this.dice());
      const heavy = b.kind !== "car" || b.long > 6.5;
      const name = heavy ? "hornBig" : b.dice < 0.3 ? "hornSmall" : "horn";
      this.honking.set(b, { until: this.now + HONKS.long * (0.5 + this.dice() * 1.5), name });
    }
    for (const [b, { until, name }] of this.honking) {
      const how = until > this.now ? hearFrom(here, b, REACH.horn) : null;
      if (!how) this.honking.delete(b);
      else all.set(`${this.idOf(b)}:horn`, { ...how, name, rate: 0.92 + b.dice * 0.16 });
    }
    if (this.behind.size > 40) this.behind.clear();
  }

  // --- Sirens, and what flies ---

  private law({ town, flow, loose, hero }: World, here: Here, all: Map<string, Keeps>) {
    const best = new Map<SoundName, Hear>();
    const hears = (name: SoundName, o: { x: number; y: number }) => {
      const how = hearFrom(here, o, REACH.siren);
      if (how && (how.loud ?? 0) > (best.get(name)?.loud ?? 0)) best.set(name, how);
    };
    const police = (o: { x: number; y: number }) =>
      hears(Math.hypot(o.x - hero.x, o.y - hero.y) < 32 ? "yelp" : "police", o);
    for (const c of loose) if (town.hasSiren(c)) police(c);
    for (const b of flow.bodies) {
      if (b.stop === null || !b.vehicle) continue;
      const { name } = b.vehicle;
      if (name.startsWith("patrol")) police(b);
      else if (b.vehicle.drive === "ambulance") hears("ambulance", b);
      else if (b.vehicle.drive === "fire") hears("brigade", b);
    }
    // One of the two of the police is enough.
    if ((best.get("yelp")?.loud ?? 0) > 0) best.delete("police");
    for (const [name, how] of best) all.set(`siren:${name}`, { ...how, name });

    const { flying } = town;
    const air = flying && hearFrom(here, flying, REACH.rotor);
    if (flying && air) {
      const name = flying.army ? "gunship" : "rotor";
      all.set("rotor", { ...air, name, rate: flying.falls ? 0.7 : 1 });
      if (flying.falls) all.set("falls", { ...air, name: "nitro", rate: 0.6 });
    }
    let [loud, jet] = [0, null as { x: number; y: number } | null];
    for (const p of this.planes) {
      const near = 1 - Math.hypot(p.x - here.x, p.y - here.y, p.z) / REACH.jet;
      if (near > loud) [loud, jet] = [near, p];
    }
    const how = jet && hearFrom(here, jet, REACH.jet);
    if (how) all.set("jet", { ...how, name: "jet", loud: loud ** 2 * (here.indoors ? 0.4 : 1) });
  }

  // --- Fire ---

  private fire(world: World, here: Here, mates: readonly Mate[], all: Map<string, Keeps>) {
    const { hero, fight, loose, town, shop, mess } = world;
    let near: Hear | null = null;
    const burns = (o: { x: number; y: number }, much: number, inside = false) => {
      const how = hearFrom(here, o, REACH.fire, much, inside);
      if (how && (how.loud ?? 0) > (near?.loud ?? 0)) near = how;
    };
    if (shop === 0) for (const f of town.fires) burns(f, 1);
    for (const p of town.flames) if (p.shop === shop) burns(p, 0.9, true);
    for (const c of loose) if (c.damage >= 85 && c.fuse > -1.5) burns(onHull(c, here), 1);
    // And oil on the sea, from its edge.
    for (const p of town.spills.oil.all) {
      if (p.lit < 0.4 || shop !== 0) continue;
      const far = Math.max(0.1, Math.hypot(here.x - p.x, here.y - p.y));
      const part = Math.min(1, reachOf(p) / far);
      burns({ x: p.x + (here.x - p.x) * part, y: p.y + (here.y - p.y) * part }, 1);
    }
    if (mess.burns(hero)) burns(hero, 1, true);
    if (near) all.set("burning", { ...(near as Hear), name: "burning" });
    // Water out of the closest hose of the fire brigade.
    let wet: Hear | null = null;
    for (const { line, spray } of town.hosesFor(world)) {
      const end = line.at(-1);
      const how = spray && end ? hearFrom(here, end, REACH.fire, 0.9, true) : null;
      if (how && (how.loud ?? 0) > (wet?.loud ?? 0)) wet = how;
    }
    if (wet) all.set("hose", { ...wet, name: "wash", rate: 1.5 });

    const { gun, spins } = fight.arm;
    if (gun?.shot === "flame" && fight.blow) all.set("flame", { name: "flame" });
    for (const m of mates) {
      if (!m.blow || m.shop !== shop || armOf(m.arm).gun?.shot !== "flame") continue;
      const how = hearFrom(here, m, REACH.fire, 1, true);
      if (how) all.set(`flame:${m.id}`, { ...how, name: "flame" });
    }
    if (spins && fight.spun > 0) {
      const part = Math.min(1, fight.spun / spins);
      all.set("barrels", { name: "barrels", loud: part, rate: 0.4 + part * 0.7 });
    }
  }

  // --- What a place sounds like ---

  private places(world: World, here: Here, sky: SkyNow, dt: number, all: Map<string, Keeps>) {
    if (this.now - this.looked > LOOKS) {
      this.looked = this.now;
      this.goal = this.look(world, sky);
      const [x, y, r] = [here.x, here.y, REACH.jet];
      this.planes = planesAt(world.flow.city, world.time, [x - r, y - r, x + r, y + r]).filter(
        (p) => p.what !== "parked" && p.what !== "push",
      );
    }
    const drives = carOf(world.hero) !== null;
    const part = 1 - Math.exp(-dt / SETTLES);
    for (const name of PLACES) {
      const level = this.level[name] + (this.goal[name] - this.level[name]) * part;
      this.level[name] = level;
      if (level > 0.02) all.set(name, { name, loud: level * (drives ? WINDOWS : 1) });
    }
    const { wind } = sky.weather;
    this.rain(world, here, sky.weather.rain, all);
    const blows = Math.min(1, Math.max(0, Math.hypot(wind[0], wind[1]) - 3) / 4);
    if (blows > 0.02 && !here.indoors) {
      const loud = blows * (drives ? WINDOWS : 1);
      all.set("storm", { name: "wind", loud, rate: 0.9 + blows * 0.4 });
    }
    this.rails(world, dt, all);
    this.train(world, here, all);

    if (this.level.sea < 0.25 || here.indoors || sky.hour < 6 || sky.hour > 20) return;
    this.gulls -= dt;
    if (this.gulls > 0) return;
    this.gulls = 6 + this.dice() * 16;
    const how = { loud: 0.4 + this.dice() * 0.6, side: this.dice() * 1.6 - 0.8, dull: 4000 };
    this.out.play("gull", { ...how, rate: 0.9 + this.dice() * 0.25 });
  }
  /** Drops round them, or on the roof they sit under. */
  private rain({ hero, mess }: World, here: Here, much: number, all: Map<string, Keeps>) {
    if (much < 0.02 || mess.place !== 0) return;
    const { family } = carOf(hero)?.vehicle ?? {};
    if (here.indoors) {
      const { loud, dull } = RAIN.house;
      all.set("rain", { name: "roof", loud: loud * much, dull });
      return;
    }
    if (family && family !== "bike" && family !== "boat") {
      all.set("rain", { name: "roof", loud: RAIN.car * (0.35 + 0.65 * much) });
      return;
    }
    all.set("rain", { name: "rain", loud: RAIN.open * (0.35 + 0.65 * much) });
    // When it pours there are more drops, and bigger ones: not the same drops, but louder.
    const more = (much - 0.5) * 2;
    if (more > 0) all.set("pours", { name: "rain", loud: RAIN.pours * more, rate: 0.74 });
  }
  /** In a tram or a train. */
  private rails({ hero, travels }: World, dt: number, all: Map<string, Keeps>) {
    const { ride } = this;
    const v = Math.min(40, Math.hypot(hero.x - ride.x, hero.y - ride.y) / Math.max(0.005, dt));
    const rides = travels?.now?.kind === "ride";
    const smooth = ride.v + (v - ride.v) * Math.min(1, dt * 3);
    this.ride = { x: hero.x, y: hero.y, v: rides ? smooth : 0 };
    if (!rides) return;
    const part = Math.min(1, this.ride.v / 22);
    const how = { rate: 0.45 + part * 0.8, dull: 1200 + part * 2500 };
    all.set("train", { name: "rails", loud: 0.25 + part * 0.75, ...how });
  }
  /** A train that drives by. It does not brake for who stands before it, so it leans on its horn. */
  private train({ hero, travels, time }: World, here: Here, all: Map<string, Keeps>) {
    const it = travels?.drivesBy(here, REACH.train, time);
    if (!it || !travels || it.v < 0.5) return;
    // In a station there is no wall between them.
    const inside = travels.now !== null;
    const how = hearFrom(here, it, REACH.train, 1, inside);
    if (!how) return;
    const part = Math.min(1, it.v / 34);
    const loud = (how.loud ?? 0) * (0.35 + 0.65 * part);
    all.set("train", { ...how, name: "rails", loud, rate: 0.45 + part * 0.8 });
    const comes = travels.comesAt(it.id, hero, time, REACH.train);
    if (comes !== null && comes < it.v * WARNS.ahead && this.now > this.warns + WARNS.rests) {
      this.warns = this.now;
    }
    if (this.now - this.warns > WARNS.long) return;
    const horn = hearFrom(here, it, REACH.train * 1.4, 1, inside);
    if (horn) all.set("train:horn", { ...horn, name: "hornBig", rate: 1.45 });
  }
  private warns = Number.NEGATIVE_INFINITY;

  private look(world: World, { hour, weather }: SkyNow): Record<Place, number> {
    const { hero, flow, company, inside, hall, mess } = world;
    const out = { ...SILENT };
    if (mess.place !== 0) out.metro = 1;
    if (company) {
      const { x, y } = hero;
      const at = company.toRoom(x, y);
      const near = company.people.filter((p) => Math.hypot(p.a - at.a, p.b - at.b) < 16);
      const runs = near.filter((p) => p.rush > 0).length;
      out.crowd = Math.min(1, (near.length - runs) / 14);
      out.uproar = Math.min(1, runs / UPROAR.many);
      const sort = inside && sortOf(inside.shopAt(inside.toRoom(x, y)));
      if (sort && BLEEPS.has(sort)) out.casino = 1;
      if (inside || hall?.deep) return out;
    }
    if (world.aboard) return out;
    let runs = 0;
    for (const w of world.shop === 0 ? flow.people.walkers : []) {
      if (w.state !== "flee") continue;
      runs += Math.max(0, 1 - Math.hypot(w.x - hero.x, w.y - hero.y) / UPROAR.reach);
    }
    out.uproar = Math.min(1, runs / UPROAR.many);
    const zone = flow.finder.areaAt(hero.x, hero.y, true)?.zone;
    const [city, birds, crickets, wind] = zone ? ZONES[zone] : [0.05, 0, 0, 0.6];
    const night = hour < 5.5 || hour > 20.5;
    const dry = 1 - Math.min(1, weather.rain * 1.6);
    out.city = city * (night ? 0.6 : 1);
    out.birds = night ? 0 : birds * dry * (weather.snow > 0.2 ? 0.2 : 1);
    out.crickets = night && weather.snow < 0.1 ? crickets * dry : 0;
    out.wind = wind;
    let wet = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      for (const far of [22, 60]) {
        const [x, y] = [hero.x + Math.cos(a) * far, hero.y + Math.sin(a) * far];
        if (world.ground(x, y).water) wet += far < 40 ? 1.4 : 0.6;
      }
    }
    out.sea = Math.min(1, wet / 7);
    if (zone === "industry") out.harbour = Math.min(1, 0.35 + out.sea);
    else if (zone === "waterfront") out.harbour = out.sea * 0.6;
    return out;
  }
}
const SILENT: Readonly<Record<Place, number>> = {
  ...{ city: 0, birds: 0, crickets: 0, wind: 0, sea: 0, harbour: 0, crowd: 0, casino: 0, metro: 0 },
  uproar: 0,
};
