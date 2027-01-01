/** Who sits in a car of the traffic. The first one drives. Always the same people for the same car. */
import { deckOf } from "../drive/boatseats";
import type { Vehicle } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import type { ZoneName } from "../map/settings";
import { CREW, FOLK, kindFor, lookOf } from "../people/folk";
import type { Kind, Look } from "../people/look";
import type { Body } from "../traffic/body";
import { CARRIER, ofArmy, SQUAD } from "./army";

const PASSER = FOLK.find((k) => k.name === "walker") as Kind;
const FARMER = FOLK.find((k) => k.name === "farmer") as Kind;

/** How many sit in it, with the driver. */
function seats(v: Vehicle, dice: number): number {
  if (v.name === "citybus" || v.family === "coach") return 5 + Math.floor(dice * 8);
  if (v.name === "patrol-van") return 4;
  if (v.name === CARRIER) return SQUAD.length;
  if (v.family === "emergency") return 2;
  const alone = ["bike", "truck", "lorry", "service", "farm", "van"].includes(v.family);
  if (alone) return dice < 0.8 || v.family !== "van" ? 1 : 2;
  const two = v.family === "sporty" || v.long < 3.2;
  return dice < 0.5 ? 1 : dice < 0.8 || two ? 2 : dice < 0.93 ? 3 : 4;
}

/** Who works in it, each in clothes of their own. `seat`: in a carrier of the army everybody has a job of their own. */
function crewOf({ name, family }: Vehicle, seat: number): Kind {
  if (family !== "emergency") return CREW.driver;
  if (name === CARRIER) return CREW[SQUAD[seat] ?? "soldier"];
  if (ofArmy(name)) return CREW.soldier;
  if (name === "ambulance") return CREW.medic;
  if (name === "fire-engine") return CREW.firefighter;
  return name === "patrol" ? CREW.officer : CREW.agent;
}

/** `part`: which car of a tram. Its driver sits in the first one. */
export function ridersOf(
  b: Pick<Body, "id" | "dice" | "vehicle">,
  zone: ZoneName,
  hour: number,
  vehicle = b.vehicle,
  part = 0,
): Look[] {
  if (!vehicle) return [];
  const seed = hash(Math.abs(Math.round(b.id)), Math.floor(b.dice * 1e6), 31 + part, 7);
  const count = seats(vehicle, unit(hash(seed, 1, 0, 0)));
  const uniform = vehicle.name === "citybus" || ["emergency", "coach"].includes(vehicle.family);
  return Array.from({ length: count }, (_, k) => {
    const own = hash(seed, 2, k, 0);
    const works = uniform && ((k === 0 && part === 0) || vehicle.family === "emergency");
    const kind = works ? crewOf(vehicle, k) : (kindFor(zone, hour, 0, own) ?? PASSER);
    // A pram or five dogs do not fit through the door of a car.
    const small = works || ["case", "phone", "camera", "none", "cup"].includes(kind.item);
    return lookOf(small && kind.pace > 0 && kind.group === 1 ? kind : PASSER, own);
  });
}

export const farmer = (dice: number): Look => lookOf(FARMER, Math.floor(dice * 1e6));
/** At the wheel of a boat that sails its round. */
export const skipper = (dice: number): Look => lookOf(PASSER, Math.floor(dice * 1e6));
/** Somebody who came along on a boat: the one in this place of `deckOf`. */
export const mateOf = (dice: number, n: number): Look =>
  lookOf(PASSER, hash(Math.floor(dice * 1e6), n, 5, 303));
/** How many came along on a boat that somebody of the game steers, besides the skipper. On a quarter of them nobody did. */
export function matesOn(v: Pick<Vehicle, "name">, dice: number): number {
  const part = unit(hash(Math.floor(dice * 1e6), 3, 9, 303)) * 1.33 - 0.33;
  return part <= 0 ? 0 : Math.ceil(part * deckOf(v).length);
}
