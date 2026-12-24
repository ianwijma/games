/**
 * Every way into a building from outside: the doors of shops, malls and hotels, and the way into a car park.
 * For whoever puts something before them. The map does not know them, because which shop opens where is only
 * worked out afterwards.
 */
import { type City, finderOf, type House } from "../map/index";
import { garagesOf } from "../play/garages";
import { levelsOf, towerOf } from "./floors";
import { hotelDoor } from "./hotel";
import { doorOf } from "./layout";
import { exitsOf } from "./mall";
import { around } from "./sides";
import { onMapOf, unitsOf } from "./units";

export interface Entrance {
  what: "shop" | "mall" | "hotel" | "garage";
  /** Its middle, and the way out of the building. */
  x: number;
  y: number;
  nx: number;
  ny: number;
  /** Half as wide as what has to get through. */
  half: number;
  /** Metres from the door to where the way is open: the street, or the alley it lies at. */
  way: number;
}

/** Room for somebody on both sides of a door, and for a car that turns in. */
const [WALK, DRIVE] = [0.5, 0.8];
/** The furthest a building lies from its street. */
const FAR = 14;

const known = new WeakMap<City, Map<string, Entrance[]>>();
export function entrancesOf(city: City, house: House): Entrance[] {
  let own = known.get(city);
  if (!own) {
    own = new Map();
    known.set(city, own);
  }
  const key = `${house.island}:${house.index}`;
  let list = own.get(key);
  if (!list) {
    list = find(city, house);
    own.set(key, list);
  }
  return list;
}

function find(city: City, house: House): Entrance[] {
  const out: Entrance[] = [];
  const add = (
    what: Entrance["what"],
    [x, y]: readonly [number, number],
    nx: number,
    ny: number,
    half: number,
  ) => out.push({ what, x, y, nx, ny, half, way: wayOf(city, x, y, nx, ny) });
  for (const u of unitsOf(city, house)) {
    const { door, half } = doorOf(u.kind, u.wide, u.seed);
    add("shop", onMapOf(u, door, 0), u.uy, -u.ux, half + WALK);
  }
  const tower = towerOf(city, house);
  const ground = tower && levelsOf(tower)[0];
  if (tower && ground) {
    const { ux, uy, wide, deep } = ground;
    const exits = tower.hotel ? [hotelDoor(tower.hotel.site)] : exitsOf(wide, deep);
    for (const { a, b, da, db, half } of exits) {
      const what = tower.hotel ? "hotel" : "mall";
      add(what, onMapOf(ground, a, b), da * ux - db * uy, da * uy + db * ux, half + WALK);
    }
  }
  const garage = garagesOf(city).byKey(house.island, house.index);
  if (garage) {
    const [a0, a1] = garage.door;
    const half = (a1 - a0) / 2 + DRIVE;
    add("garage", garage.toMap((a0 + a1) / 2, 0), house.uy, -house.ux, half);
  }
  return out;
}

/** How far it is from a door to where everybody walks. What lies past that is not in the way. */
function wayOf(city: City, x: number, y: number, nx: number, ny: number): number {
  const [finder, town] = [finderOf(city), around(city)];
  for (let d = 0.5; d < FAR; d += 0.5) {
    const [px, py] = [x + nx * d, y + ny * d];
    // Whatever stands along the edge of the pavement is in the way too.
    if (!finder.blockAt(px, py)) return d + 1;
    if (town.inAlley(px, py)) return d + 0.3;
  }
  return FAR;
}

/** Whether a spot lies on the way from an entrance to the street. */
export function onWay(e: Entrance, x: number, y: number): boolean {
  const [dx, dy] = [x - e.x, y - e.y];
  const out = dx * e.nx + dy * e.ny;
  return out > -0.6 && out < e.way && Math.abs(dx * e.ny - dy * e.nx) < e.half;
}
