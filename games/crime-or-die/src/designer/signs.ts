/** What comes up for a moment: where they are, a door that stays shut, and what they found. */
import type { Because } from "../play/indoors";
import type { Find } from "../shops/finds";

/** What it says when they pick something up. */
export const FOUND: Record<Find, string> = {
  ...{ cash: "Bag of cash", crate: "Crate of cash", health: "First aid", armour: "Armour" },
  ...{ bullets: "Bullets", pistol: "Pistol", smg: "SMG", shotgun: "Shotgun" },
  ...{ molotov: "Molotovs", rocket: "Rockets", flamer: "Flamethrower" },
  ...{ grenade: "Grenades", launcher: "Grenade launcher" },
  ...{ minigun: "Minigun", fireworks: "Fireworks", revolver: "Revolver" },
  ...{ rifle: "Assault rifle", sniper: "Sniper rifle", teddy: "Boom Bear" },
};

/** What it says when a door stays shut for them. */
export const SHUT: Readonly<Record<Because, readonly [what: string, so: string]>> = {
  cheat: ["They know your face. You are not coming in.", "Wear something else, or wait"],
  night: ["It is night. This door stays shut.", "Walk to NEXT DAY when you are ready"],
  shut: ["Closed for today.", "Somebody emptied the till"],
  wary: ["You have heat. No teller takes your cash.", "Lose the police first"],
};
