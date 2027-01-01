/**
 * How the player of a page stands, sits or flies, in one word for everybody else. They can be more than one at once, and the first that counts
 * is the one that is said: so the order of these lines is what the others see.
 */
import type { World } from "../../play/world";
import type { Pose } from "../wire/pose";

/** What somebody looks like from outside. */
export function poseOf(w: World): Pose["state"] {
  const { hero, travels } = w;
  if (hero.car) return "drive";
  if (hero.rides) return "along";
  if (w.machines.run) return "crane";
  // While they still fly they cannot be helped.
  const moves = hero.z > 0 || hero.vz > 0 || Math.hypot(hero.vx, hero.vy) > 2;
  if (w.vitals.condition === "down" && !moves) return "down";
  if (w.arrested && !moves) return "caught";
  if (travels?.now) return travels.now.kind;
  if (w.tending) return "help";
  if (w.inBed) return w.gown === "suit" ? "bunk" : "bed";
  if (w.seat) return w.seat.place.stands ? "bets" : "plays";
  if (w.inside) return w.gown ?? (w.hauls ? "hauls" : "inside");
  if (w.binned) return "bin";
  if (w.climbPart !== null) return "climb";
  const { z, vz, down, vx, vy, flails, v, swims } = hero;
  if (z > 0 || vz > 0 || (down > 0 && Math.hypot(vx, vy) > 2)) return flails ? "flail" : "fly";
  if (down > 0) return "lie";
  if (swims) return "swim";
  if (w.hauls) return "hauls";
  return v > 5.5 ? "run" : v > 0.2 ? "walk" : "stand";
}
