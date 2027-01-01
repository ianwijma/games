/** What others know of the cars that somebody wants today: the list, and one car on it. */
import type { Rgb } from "../../drive/vehicles";

export interface WantedCar {
  /** The model, as `Vehicle.name`, and the colour of the one that is parked. */
  name: string;
  colour: Rgb;
  /** For one without a scratch. */
  price: number;
  /** The middle of the circle it is parked in, in whole metres, and what that part of town is called. */
  x: number;
  y: number;
  area: string;
  sold: boolean;
}
export interface Wanted {
  /** The day this is the list of. Who roams free gets a new one when all of it is sold. */
  nr: number;
  cars: readonly WantedCar[];
}
