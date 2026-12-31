/**
 * What everybody in a town feels of the weather. The live page (`draw/view.ts`), the door of the scenes (`scenes/door.ts`) and the
 * owner's device (`room/city.ts`) all call this one, so a scene is played in the weather as the game is.
 */
import { gripOf, type Weather } from "../sky/weather";
import type { Town } from "./town";

/** How the road holds, and the waves. A page does this right before its player moves, in the weather of the picture before this one. */
export function feels(town: Pick<Town, "grip" | "sea">, weather: Weather) {
  town.grip = gripOf(weather);
  town.sea.blows(weather);
}
