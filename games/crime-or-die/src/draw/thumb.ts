/**
 * A small picture of a vehicle from above, for a list on the phone. It is made of the same boxes as in the city, laid on top of
 * each other from low to high, so no picture has to be loaded and every new vehicle has one.
 */
import type { Rgb, Vehicle } from "../drive/vehicles";
import { SOLID_BYTES, Solids } from "./solids";
import { drawVehicle } from "./vehicles";

interface Piece {
  ends: [number, number, number, number];
  wide: number;
  top: number;
  colour: string;
}
function piecesOf(vehicle: Vehicle, colour: Rgb): Piece[] {
  const s = new Solids();
  drawVehicle(s.at(0, 0), vehicle, { colour, dice: 0.4 });
  const all = s.out.done();
  const view = new DataView(all.buffer, all.byteOffset, all.byteLength);
  return Array.from({ length: Math.floor(all.byteLength / SOLID_BYTES) }, (_, k): Piece => {
    const at = k * SOLID_BYTES;
    const f = (n: number) => view.getFloat32(at + n * 4, true);
    const paint = [0, 1, 2].map((n) => view.getUint8(at + 40 + n));
    return {
      ends: [f(0), f(1), f(2), f(3)],
      top: Math.max(f(5), f(7)),
      wide: f(8),
      colour: `rgb(${paint.join(" ")})`,
    };
  }).sort((a, b) => a.top - b.top);
}

/** With its nose to the right, as big as fits. */
export function carPicture(
  c: CanvasRenderingContext2D,
  vehicle: Vehicle,
  colour: Rgb,
  [wide, high]: readonly [number, number],
) {
  c.clearRect(0, 0, wide, high);
  c.save();
  c.translate(wide / 2, high / 2);
  const k = Math.min((wide * 0.94) / vehicle.long, (high * 0.88) / vehicle.wide);
  c.scale(k, k);
  for (const { ends, wide: across, colour: paint } of piecesOf(vehicle, colour)) {
    const [x0, y0, x1, y1] = ends;
    c.save();
    c.translate((x0 + x1) / 2, (y0 + y1) / 2);
    c.rotate(Math.atan2(y1 - y0, x1 - x0));
    c.fillStyle = paint;
    // A hair bigger, or the street shines through between two boxes.
    const long = Math.hypot(x1 - x0, y1 - y0) + 0.02;
    c.fillRect(-long / 2, -across / 2 - 0.01, long, across + 0.02);
    c.restore();
  }
  c.restore();
}
