/** Who is on a boat that somebody of the game steers (feedback 303): the skipper at the wheel, and others on deck. */
import type { Float } from "../drive/boat";
import { deckOf, seatOf } from "../drive/boatseats";
import type { Vehicle } from "../drive/vehicles";
import { mateOf, skipper } from "../play/riders";
import type { Look } from "../traffic/folk";
import { drawPerson } from "./folk";
import type { Solids } from "./solids";
import { seatOn } from "./water";

/** How high somebody sits in a boat, in metres above the floor. */
export const STOOL = 0.44;
/** Closed boats: whoever steers one of these is inside. */
const INSIDE = new Set(["pushover", "reel-deal", "ferrywell", "dead-weight"]);

interface Place {
  x: number;
  y: number;
  dir: number;
}
interface Crew {
  dice: number;
  clock: number;
  /** Somebody of the game has the wheel. */
  steers: boolean;
  /** How many there are on deck. */
  mates: number;
}
/** `lies`: how the boat lies on the water. */
export function drawCrew(
  s: Solids,
  boat: Place,
  v: Pick<Vehicle, "name">,
  { dice, clock, steers, mates }: Crew,
  lies: Pick<Float, "z" | "pitch" | "roll">,
) {
  const [dx, dy] = [Math.cos(boat.dir), Math.sin(boat.dir)];
  const put = (look: Look, a: number, b: number, z: number, state: "sit" | "stand" | "sun") => {
    // Who stands looks out over the side they stand at.
    const out = Math.sign(b || 1);
    const way = state === "stand" ? { dx: -dy * out, dy: dx * out } : { dx, dy };
    const at = seatOn(boat, lies, [a, b, z]);
    drawPerson(s, look, { ...at, ...way, steps: 0, pace: 0, clock, state });
  };
  if (steers && !INSIDE.has(v.name)) {
    const { a, b, high } = seatOf(v, 0);
    put(skipper(dice), a, b, high - STOOL, "sit");
  }
  for (const [n, { a, b, z, does }] of deckOf(v).slice(0, mates).entries()) {
    put(mateOf(dice, n), a, b, does === "sit" ? z - STOOL : z, does);
  }
}
