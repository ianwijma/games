/** What a place sounds like: the city, birds, the sea, a crowd. And the gulls, that only come where the sea is. */
import type { ZoneName } from "../../map/settings";
import { carOf } from "../../play/guest";
import type { World } from "../../play/world";
import { sortOf } from "../../shops/sorts";
import type { SkyNow } from "../around";
import type { Hum } from "../parts";

/** Seconds a place takes to sound like itself, and between two looks round for the sea and who is there. */
const SETTLES = 0.9;
export const LOOKS = 0.5;
/** How much of the street comes in through the windows of a car. */
export const WINDOWS = 0.55;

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
/** Metres from where people who run for their life can be heard together, and how many of them make all the noise there is. */
const UPROAR = { reach: 55, many: 6 } as const;
type Place = (typeof PLACES)[number];
const SILENT: Readonly<Record<Place, number>> = {
  ...{ city: 0, birds: 0, crickets: 0, wind: 0, sea: 0, harbour: 0, crowd: 0, casino: 0, metro: 0 },
  uproar: 0,
};

export const places = (): Hum => {
  let looked = Number.NEGATIVE_INFINITY;
  /** How much there is of everything here, and how much of it they hear by now. */
  let goal: Record<Place, number> = { ...SILENT };
  const levels: Record<Place, number> = { ...SILENT };
  let gulls = 6;
  return {
    listen({ world, here, sky, dt, now, out, dice, all }) {
      if (now - looked > LOOKS) {
        looked = now;
        goal = look(world, sky);
      }
      const drives = carOf(world.hero) !== null;
      const part = 1 - Math.exp(-dt / SETTLES);
      for (const name of PLACES) {
        const level = levels[name] + (goal[name] - levels[name]) * part;
        levels[name] = level;
        if (level > 0.02) all.set(name, { name, loud: level * (drives ? WINDOWS : 1) });
      }

      if (levels.sea < 0.25 || here.indoors || sky.hour < 6 || sky.hour > 20) return;
      gulls -= dt;
      if (gulls > 0) return;
      gulls = 6 + dice() * 16;
      const how = { loud: 0.4 + dice() * 0.6, side: dice() * 1.6 - 0.8, dull: 4000 };
      out.play("gull", { ...how, rate: 0.9 + dice() * 0.25 });
    },
  };
};
function look(world: World, { hour, weather }: SkyNow): Record<Place, number> {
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
