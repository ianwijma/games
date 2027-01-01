/** The cars of the team that stand in a safehouse. The place itself, with its three doors, is drawn by `draw/den.ts`. */
import { denIn } from "../../draw/indoors";
import type { Drawer, Street } from "../../draw/part";
import type { Colour, Solids } from "../../draw/solids";
import { drawVehicle } from "../../draw/vehicles";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { floats, type Garage } from "../../play/garage";
import { inBay, noseOf } from "../../shops/den";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

const BEAM: Colour = [138, 100, 66];

/** The cars that stand in there now. A wreck is black, and has seen better days. */
export function drawGarage(s: Solids, unit: Unit, garage: Garage) {
  for (const [k, own] of garage.entries()) {
    if (!own || own.stands === "out") continue;
    const vehicle = vehicleOf(own.name);
    const r = inBay(unit, k, vehicle);
    const [x, y] = onMapOf(unit, (r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2);
    const wreck = own.stands === "wreck";
    const colour: Rgb = wreck ? [58, 54, 56] : own.colour;
    const nose = noseOf(unit);
    const [dx, dy] = [unit.ux * nose, unit.uy * nose];
    // A boat stands on two beams that are wider than it is.
    const up = floats(own.name) ? 0.3 : 0;
    const [under, half] = [s.at(x, y, dx, dy), vehicle.wide / 2 + 0.25];
    for (const a of up > 0 ? [-2, 1.2] : []) {
      under.box([a - 0.2, a + 0.2], [-half, half], [0, up], BEAM);
    }
    drawVehicle(s.at(x, y, dx, dy, up), vehicle, {
      ...{ colour, dice: 0.4, damage: wreck ? 100 : 0 },
    });
  }
}
/** The cars in a safehouse. */
function drawKept({ life, world, indoors }: Street) {
  const den = denIn(indoors);
  const { garage } = world.town;
  if (den && garage) drawGarage(life.inner, den, garage.places);
}
export const GARAGE = { street: drawKept } satisfies Drawer;
