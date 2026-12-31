/**
 * The shop or the car park building somebody is in: takes the house over their head away, and has the rooms ready before they walk in.
 * It works on `indoors` of the view.
 */
import { heightAt } from "../map/terrain";
import type { World } from "../play/world";
import type { Inside } from "../shops/inside";
import { nextDoor } from "../shops/nextdoor";
import { garageSolids, nextFloor, rampSolids, shownFloor } from "./garage";
import { dropMesh, makeMesh } from "./gl";
import { restSolids, roomSolids } from "./room";
import type { Solids } from "./solids";
import { SOLID_FIELDS } from "./viewfields";
import type { CityView } from "./view";

/**
 * Seconds between two times that a shop is drawn anew because something broke, and at least so many times what the last time
 * took: a whole mall that burns is a lot of work for a phone.
 */
const [AGAIN, SPARES] = [0.12, 25];

  /** How high the floor of a shop lies: that of its door. */
  export function levelOf(me: CityView, { unit: u, room }: Inside): number {
    return heightAt(me.known.terrain, u.x + room.door * u.ux, u.y + room.door * u.uy);
  }
  export function leaveShop(me: CityView) {
    me.indoors.shop = null;
    [me.indoors.gone, me.indoors.within] = [0, 0];
    for (const { mesh } of me.indoors.rooms.values()) dropMesh(me.gl, mesh);
    me.indoors.rooms.clear();
    surround(me);
  }
  /** Has the dark blocks round the shop they are in ready, without the shops next door that they look into. */
  function surround(me: CityView) {
    const { shop, beside } = me.indoors;
    const of = shop ? [shop, ...beside].map((s) => s.unit.key).join(" ") : null;
    if (of === (me.indoors.rest?.of ?? null)) return;
    if (me.indoors.rest) dropMesh(me.gl, me.indoors.rest.mesh);
    me.indoors.rest = null;
    if (!shop || of === null) return;
    const { house } = shop.unit;
    const design = me.city?.islands[house.island]?.buildingKind[house.index] ?? 0;
    const data = restSolids(shop, beside, design, levelOf(me, shop)).out.done();
    me.indoors.rest = { of, mesh: makeMesh(me.gl, data, SOLID_FIELDS, me.kit.box) };
  }
  export function park(me: CityView, play: World | null) {
    const garage = play?.garage ?? null;
    const { alive } = me.live;
    if (!play || !garage || !alive) {
      for (const mesh of me.indoors.parkParts.values()) dropMesh(me.gl, mesh);
      me.indoors.parkParts.clear();
      me.indoors.parking = null;
      if (alive) alive.garage = null;
      return;
    }
    const { x, y, h, z } = play.hero;
    const floor = shownFloor(garage, x, y, h + z);
    const next = floor < garage.floors ? nextFloor(garage, x, y, h + z) : 0;
    const left = garage.bays.reduce((n, b) => n + (play.taken.has(b.key) ? 1 : 0), 0);
    const land = heightAt(me.known.terrain, garage.house.x, garage.house.y);
    // Who comes up onto a floor stood below its ramp a moment ago: that comes in bit by bit too.
    if (me.indoors.ramp.floor !== floor) {
      const up =
        me.indoors.parking?.garage === garage &&
        floor > me.indoors.ramp.floor &&
        floor < garage.floors;
      me.indoors.ramp = { floor, seen: up ? 0 : 1, since: me.moment };
    }
    if (me.indoors.ramp.seen < 1)
      me.indoors.ramp.seen = Math.min(1, (me.moment - me.indoors.ramp.since) / 0.45);
    const used = new Set<string>();
    const part = (key: string, on: number, seen: number, make: () => Solids) => {
      used.add(key);
      let mesh = me.indoors.parkParts.get(key);
      if (!mesh) {
        mesh = makeMesh(me.gl, make().out.done(), SOLID_FIELDS, me.kit.box);
        me.indoors.parkParts.set(key, mesh);
      }
      return { mesh, on, seen };
    };
    const { parked } = me.detail;
    const own = `${garage.key}:${left}:${parked}`;
    const level = (n: number, seen: number) =>
      part(`${own}:${n}`, n, seen, () => garageSolids(garage, n, land, play.taken, parked));
    const parts = [
      level(floor, 1),
      part(`${garage.key}:ramp:${floor}`, floor, me.indoors.ramp.seen, () =>
        rampSolids(garage, floor, land),
      ),
    ];
    if (next > 0) parts.push(level(floor + 1, next));
    me.indoors.parking = { garage, floor, parts };
    for (const [key, mesh] of me.indoors.parkParts) {
      if (used.has(key)) continue;
      dropMesh(me.gl, mesh);
      me.indoors.parkParts.delete(key);
    }
    alive.garage = garage;
    alive.level = land;
    const top = floor === garage.floors;
    const low = (top ? floor - 1 : floor) * garage.storey;
    // Halfway up you see who is on the next floor.
    const high = low + garage.storey * (next > 0.5 ? 2 : 1) - 0.1;
    alive.storey = { low, high: top ? Infinity : high };
  }

  /** Takes the building over their head away, and has the shops close by ready before they walk in. */
  export function enter(me: CityView, play: Pick<World, "inside" | "hole" | "shops">, passed: number) {
    // One that somebody drove into is open for whoever stands before it too (feedback 187).
    const here = play.inside ?? play.hole;
    if (here && me.indoors.shop !== here) {
      // From floor to floor in a mall the roof stays off.
      if (me.indoors.shop?.unit.house !== here.unit.house) me.indoors.gone = 0;
      me.indoors.shop = here;
    }
    me.indoors.gone = Math.min(
      1,
      Math.max(0, me.indoors.gone + (here ? passed : -passed) / 0.25),
    );
    me.indoors.within = Math.min(
      1,
      Math.max(0, me.indoors.within + (play.inside ? passed : -passed) / 0.25),
    );
    if (me.indoors.gone === 0 && !here) me.indoors.shop = null;
    me.indoors.beside = me.indoors.shop ? nextDoor(me.indoors.shop, play.shops.values()) : [];
    surround(me);
    for (const [key, { mesh }] of me.indoors.rooms) {
      if (play.shops.has(key)) continue;
      dropMesh(me.gl, mesh);
      me.indoors.rooms.delete(key);
    }
    for (const shop of here ? [here, ...play.shops.values()] : play.shops.values()) {
      // One in every picture, and the one they stand in before all others. Where something broke it is made again, but not
      // ten times a second.
      const { key } = shop.unit;
      const old = me.indoors.rooms.get(key);
      const broken = shop.broken.length + shop.scorched.length;
      if (old && (old.broken === broken || me.moment - old.since < old.waits)) continue;
      const began = performance.now();
      const data = roomSolids(shop, levelOf(me, shop)).out.done();
      if (old) dropMesh(me.gl, old.mesh);
      const mesh = makeMesh(me.gl, data, SOLID_FIELDS, me.kit.box);
      const waits = Math.max(AGAIN, ((performance.now() - began) / 1000) * SPARES);
      me.indoors.rooms.set(key, { mesh, broken, since: me.moment, waits });
      break;
    }
  }
