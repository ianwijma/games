/**
 * TRY-OUT for task 12, never merged. Plays in a field town without a browser: the host and two pages, as the tests of the game do it.
 * One of them drives out of a gate into the field. `node try-field/run.mjs play`
 */
import { vehicleOf } from "../src/drive/vehicles";
import { makeCity } from "../src/map/generate";
import { withQuays } from "../src/map/quays";
import type { City } from "../src/map/types";
import { homesOf } from "../src/play/homes";
import { type Page, TestRoom } from "../src/room/testroom";
import { Roads } from "../src/traffic/roads";
import { townOf } from "./towns";

/** What is under somebody in and round the town, from 100 m inside the line to 2 km outside it. */
function under(room: TestRoom, city: City) {
  const { ground } = room.live.town;
  const [town] = city.islands;
  if (!town) throw new Error("no town");
  const count = { water: 0, soft: 0, road: 0 };
  for (let i = 0; i < town.shore.length; i += 16) {
    const [x, y] = [town.shore[i] as number, town.shore[i + 1] as number];
    const far = Math.hypot(x - town.x, y - town.y) || 1;
    const [ox, oy] = [(x - town.x) / far, (y - town.y) / far];
    for (const d of [-100, -60, -30, -5, 5, 60, 400, 2000]) {
      const u = ground.at(x + ox * d, y + oy * d);
      if (u.water) count.water++;
      else if (u.drag > 1) count.soft++;
      else count.road++;
    }
  }
  return count;
}

/** Metres of street in the town, and how many of those no traffic comes by, because they end nowhere. */
function empty(city: City) {
  const [town] = city.islands;
  if (!town) throw new Error("no town");
  const { nodes, edges } = town.streets;
  const all: [x: number, y: number, long: number][] = [];
  for (let e = 0; e < edges.length; e += 3) {
    const [a, b] = [(edges[e] as number) * 2, (edges[e + 1] as number) * 2];
    const [ax, ay, bx, by] = [nodes[a], nodes[a + 1], nodes[b], nodes[b + 1]] as [number, number, number, number];
    all.push([(ax + bx) / 2, (ay + by) / 2, Math.hypot(bx - ax, by - ay)]);
  }
  const roads = new Roads(city);
  let [long, bare] = [0, 0];
  for (const [x, y, metres] of all) {
    long += metres;
    const near = roads.stretchesIn(x - 40, y - 40, x + 40, y + 40);
    if (!near.some((s) => s.line.nearest(x, y).off < s.half + 3)) bare += metres;
  }
  return { km: +(long / 1000).toFixed(1), withoutTraffic: `${((bare / long) * 100).toFixed(1)}%` };
}

function play(way: string, seed: string) {
  const settings = { ...townOf(5.5, seed, way), traffic: 30, walkers: 20, weather: "clear" };
  const city = withQuays(makeCity(settings));
  const [town] = city.islands;
  const gate = town?.field?.gates[0];
  if (!town || !gate) throw new Error("no gate");
  const room = new TestRoom(city, settings, 2);
  const homes = homesOf(city).length;
  room.run(4);
  const begin = room.pages.map((p) => ({ x: Math.round(p.me.hero.x), y: Math.round(p.me.hero.y) }));
  const bodies = room.live.flow.bodies.length;

  // To 60 m inside the gate, in a car with its nose out of the town.
  const far = Math.hypot(gate.x - town.x, gate.y - town.y);
  const [ox, oy] = [(gate.x - town.x) / far, (gate.y - town.y) / far];
  const at = { x: gate.x - ox * 60, y: gate.y - oy * 60 };
  const [me, guest] = [room.pages[0] as Page, room.live.guests.get("p0")];
  for (const hero of [me.me.hero, guest?.hero]) if (hero) Object.assign(hero, at, { vx: 0, vy: 0 });
  room.run(1);
  const car = room.live.town.free(vehicleOf("merrow"), [9, 9, 9], 0.4, me.me.hero.x + 1.6, me.me.hero.y, Math.atan2(oy, ox));
  car.driven = false;
  room.run(0.6);
  me.me.use();
  room.run(0.5);
  const isIn = me.me.hero.car !== null;
  me.wish = { gas: 1 };
  const way_: string[] = [];
  let wet = 0;
  for (let k = 0; k < 24; k++) {
    room.run(1);
    const { x, y } = me.me.hero;
    if (room.live.town.ground.at(x, y).water) wet++;
    if (k % 6 === 5) way_.push(`${Math.round(Math.hypot(x - gate.x, y - gate.y) * Math.sign((x - gate.x) * ox + (y - gate.y) * oy))} m`);
  }
  me.wish = {};
  const away = (car.x - gate.x) * ox + (car.y - gate.y) * oy;
  return {
    ...{ way, seed, homes, begin: JSON.stringify(begin), bodies, isIn, pastTheGate: way_.join(" "), carPast: Math.round(away), wet },
    ...{ under: JSON.stringify(under(room, city)), streets: JSON.stringify(empty(city)) },
  };
}

for (const way of ["ring", "open"]) {
  for (const seed of ["field-1", "field-4"]) {
    try {
      console.log(JSON.stringify(play(way, seed), null, 1));
    } catch (error) {
      console.log(way, seed, "FAILED", String((error as Error).stack).slice(0, 900));
    }
  }
}
process.exit(0);
