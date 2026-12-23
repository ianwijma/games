/**
 * Where the tests of the game begin: an ordinary street of the default city, with parked cars and room to
 * drive. When the map changes this can become a square or a river. Then try another one here.
 */
import type { City } from "../map/index";

const [DX, DY] = [500, 600];
export const testSpot = (city: City): { x: number; y: number } => {
  const hub = city.islands[0] as City["islands"][0];
  return { x: hub.x + DX, y: hub.y + DY };
};
