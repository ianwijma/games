/**
 * A container ship in the picture: far away on its round, close by with its lamps, with holes in it, on fire, and in two halves. What it looks
 * like is in `draw-hull.ts`, and what comes of one that is lost in `draw-wreck.ts`. Its line: `draw/hulls.ts`.
 */
import type { HullPart } from "../../draw/hullpart";
import { bubbles } from "../../draw/sinks";
import { colourOf, vehicleOf } from "../../drive/vehicles";
import { isBroken, LEAKS } from "../../play/shipwreck";
import { leftOf, SHIP, stacksOf } from "../../play/vessel";
import { drawShip, LAMPS } from "./draw-hull";
import { drawDeckFires, drawHalves, drawHoles, sootOf } from "./draw-wreck";

const BOXSHIP = vehicleOf(SHIP.name);

export const SHIPS = {
  plain(o, dice) {
    // From this far you do not see its railing. Close by it is a real one.
    drawShip(o, { colour: colourOf(BOXSHIP, dice), dice, plain: true });
  },
  lost({ life, layer, car, colour, gone, clock }) {
    if (!isBroken(car)) return false;
    drawHalves(life, layer, car, { colour, gone, clock }, (half) => bubbles(layer, half, clock));
    return true;
  },
  afloat(o, { life, car, town, colour, gone, clock }) {
    const { spills } = town.systems.ships;
    const { dice } = car;
    const open = spills.burnsFor(car) >= 0;
    o.soot = sootOf(car);
    drawShip(o, { colour, dice, left: leftOf(stacksOf(dice), gone), open });
    [o.soot, o.covered] = [0, null];
    if (open) drawDeckFires(life, spills, car, clock);
    else if (car.damage >= LEAKS) drawHoles(life, car, clock);
    if (life.dark < 0.2 || car.dim || open) return;
    const [dx, dy] = [Math.cos(car.dir), Math.sin(car.dir)];
    for (const [a, b, size] of LAMPS) {
      const [x, y] = [car.x + dx * a - dy * b, car.y + dy * a + dx * b];
      life.glow(x, y, size, [255, 226, 176, 150 * life.dark], SHIP.deck);
    }
  },
} satisfies HullPart;
