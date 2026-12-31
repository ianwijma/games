/** Into a car or a boat and out of it, its wheel, what they wear in there, and its trailer. */
import { speedOf } from "../../drive/car";
import type { ActionPart } from "../actionpart";
import { carOf } from "../guest";
import { fellIn } from "../sinking";
import { isShip } from "../vessel";
import { JUMP } from "../world";

export const takesWheel: ActionPart<"wheel"> = (me) => {
  if (!me.canTakeWheel()) return null;
  const says = { label: "Take the wheel", short: "Drive", key: "arms" } as const;
  return { place: "machine", sign: "wheel", ...says, act: () => me.takeWheel() };
};

export const getsOut: ActionPart<"out"> = (me) => {
  const car = carOf(me.hero);
  if (!car) return null;
  // Out of a car that drives it hurts. From the wheel of a ship they only step on its deck.
  const ship = isShip(car);
  const rare = speedOf(car) > JUMP && !ship && !fellIn(car);
  const label = ship ? "Let go" : rare ? "Jump out" : "Get out";
  const own = { label, short: label, rare };
  return { place: "vehicle", sign: "out", ...own, key: "use", act: () => me.leave() };
};

export const wears: ActionPart<"belt" | "helmet"> = (me, look) => {
  const now = me.canWear();
  // Where they pick something up when they are on their feet. In a car there is nothing to pick up.
  if (!now || look.before.some((a) => a.place === "pick up")) return null;
  const { what, on } = now;
  const belt = what === "belt";
  const off = belt ? "Take your seatbelt off" : "Take your helmet off";
  const label = on ? off : belt ? "Put your seatbelt on" : "Put a helmet on";
  const short = belt ? (on ? "Belt off" : "Seatbelt") : on ? "Helmet off" : "Helmet";
  // Nobody takes it off by accident.
  const own = { sign: what, label, short, key: "wear", rare: on } as const;
  return { place: "pick up", ...own, act: () => me.wear() };
};

export const getsIn: ActionPart<"wheel" | "seat" | "car"> = (me) => {
  const door = me.within();
  if (!door) return null;
  const short = door.helm ? "Steer" : door.along ? "Ride along" : door.ours ? "Get in" : "Steal";
  // Nobody steals what the team paid for.
  const to = door.along ? "Ride along in" : door.ours ? "Get in your" : "Steal";
  const what = `${to} ${door.label}`;
  const label = door.helm ? "Take the wheel" : what;
  const sign = door.helm ? "wheel" : door.along ? "seat" : "car";
  return { place: "vehicle", sign, label, short, key: "use", act: () => me.getIn() };
};

export const dropsTrailer: ActionPart<"trailer"> = (me) => {
  const { hero } = me;
  if (hero.car?.trailer && speedOf(hero.car) < 2) {
    const own = { label: "Drop the trailer", short: "Trailer", rare: true };
    return { place: "machine", sign: "trailer", ...own, key: "arms", act: () => me.drop() };
  }
  return null;
};
