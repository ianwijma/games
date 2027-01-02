/**
 * The shop or the car park somebody is in, over the street that stays round it, and then the rain, that only falls outside. The rooms
 * themselves are made in `viewrooms.ts`. In which order these go is in `passes.ts`.
 */
import type { Inside } from "../shops/inside";
import type { Pass } from "./frame";
import { roofOf, roofOver } from "./garage";
import type { Mesh } from "./gl";
import type { Viewed } from "./viewstate";

/** The shop they are in, as it is on the card. */
function roomIn(me: Viewed): Mesh | undefined {
  const { shop } = me.indoors;
  return shop && me.indoors.gone > 0 ? me.indoors.rooms.get(shop.unit.key)?.mesh : undefined;
}

/** A shop, with those next door that they look into. After this no bang and no fire of the street lights up anything any more. */
export const shop: Pass = (me, f) => {
  const { gl } = me;
  const { shop } = me.indoors;
  // From here on it is inside.
  f.tells.flares = [];
  const room = roomIn(me);
  if (shop && room) {
    gl.disable(gl.BLEND);
    // Only their own building could stand over the shop, and that is gone. So the shop wins from all.
    if (me.indoors.gone >= 1) gl.clear(gl.DEPTH_BUFFER_BIT);
    // A safehouse lies below the street, so round it there is nothing to see. Not even while they come in.
    if (shop.unit.mall?.den) {
      gl.clearColor(0.03, 0.02, 0.05, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    // It has light of its own, and no weather.
    const p = f.begin(me.kit.programs.solid);
    const lit = ({ unit }: Inside) => gl.uniform3f(p.at("uTint"), ...unit.kind.light);
    gl.uniform1f(p.at("uDark"), 0.7);
    gl.uniform1f(p.at("uSat"), 1);
    // On an escalator it gets dark between two floors.
    gl.uniform1f(p.at("uDim"), me.play?.between?.light ?? 1);
    gl.uniform1f(p.at("uCover"), 0);
    gl.uniform2f(p.at("uWall"), -0.22, -0.14);
    gl.uniform4f(p.at("uWet"), 0, 0, 0, 0);
    gl.uniform4f(p.at("uFog"), 0, 0, 1, 2);
    gl.uniform3f(p.at("uHoleSize"), 0, 0, 0);
    for (const s of me.indoors.beside) {
      const mesh = me.indoors.rooms.get(s.unit.key)?.mesh;
      if (!mesh) continue;
      lit(s);
      f.copies(mesh, me.kit.box.count);
    }
    lit(shop);
    if (me.indoors.rest) f.copies(me.indoors.rest.mesh, me.kit.box.count);
    f.copies(room, me.kit.box.count);
    f.copies(me.live.inner, me.kit.box.count);
    // A car in there leans and jumps as on the street.
    f.copies(me.live.tipped.inner, me.kit.wholeBox.count);
  }
};

/**
 * A car park building: the floor they are on, and more of the next one the higher they are on the ramp. **It counts on `shop` before it:**
 * that one empties `flares` also when nobody is in a shop, or a bang on the street would light up what is in here.
 */
export const carPark: Pass = (me, f) => {
  const { gl } = me;
  const room = roomIn(me);
  if (me.indoors.parking && !room) {
    const { garage, floor, parts } = me.indoors.parking;
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const lit = (own: number) => {
      const p = f.begin(me.kit.programs.solid);
      // On the roof the sky does the light. Below it hang lamps, day and night the same.
      if (own < garage.floors) {
        gl.uniform3f(p.at("uTint"), 0.82, 0.8, 0.78);
        gl.uniform1f(p.at("uDark"), 0.75);
        gl.uniform4f(p.at("uWet"), 0, 0, 0, 0);
        gl.uniform4f(p.at("uFog"), 0, 0, 1, 2);
        gl.uniform1f(p.at("uCover"), 0);
      }
      gl.uniform3f(p.at("uHoleSize"), 0, 0, 0);
      f.seesThrough(p, null);
      return p;
    };
    for (const { mesh, on, seen } of parts) {
      if (seen <= 0) continue;
      gl.uniform1f(lit(on).at("uThin"), 1 - seen);
      f.copies(mesh, me.kit.box.count);
    }
    const p = lit(floor);
    gl.uniform1f(p.at("uThin"), 0);
    gl.uniform1f(p.at("uCover"), 0);
    f.copies(me.live.inner, me.kit.box.count);
    f.copies(me.live.tipped.inner, me.kit.wholeBox.count);
  }
};

/** Rain and snow, over everything. Not under a roof they are below. */
export const rain: Pass = (me, f) => {
  const { gl, sky } = me;
  const { shop } = me.indoors;
  const covered = me.indoors.parking && me.indoors.parking.floor < me.indoors.parking.garage.floors;
  const roof = shop && (me.indoors.beside.length > 0 ? roofOver(shop.unit.house) : shop.unit);
  const dry =
    roof && me.indoors.gone > 0 ? roof : covered ? roofOf(me.indoors.parking?.garage) : null;
  // No rain below the street, in the dark round a safehouse.
  const sunk = me.indoors.gone > 0 && shop?.unit.mall?.den;
  const { drop, programs } = me.kit;
  const { width, height } = me.lens;
  const drops = sunk ? 0 : sky.fall(gl, programs.fall, drop, f.above, width, height, dry, f.middle);
  if (drops > 0) {
    me.stats.calls++;
    me.stats.triangles += drops * 2;
  }
};
