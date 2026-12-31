/** What comes up for a moment: where they are, a door that stays shut, and what they found. */
import type { Because } from "../play/indoors";
import type { Find } from "../shops/finds";
import { minded } from "./casinoeyes";
import type { HudNow } from "./hudnow";
import { speaks } from "./law";

/** What it says when they pick something up. */
const FOUND: Record<Find, string> = {
  ...{ cash: "Bag of cash", crate: "Crate of cash", health: "First aid", armour: "Armour" },
  ...{ bullets: "Bullets", pistol: "Pistol", smg: "SMG", shotgun: "Shotgun" },
  ...{ molotov: "Molotovs", rocket: "Rockets", flamer: "Flamethrower" },
  ...{ grenade: "Grenades", launcher: "Grenade launcher" },
  ...{ minigun: "Minigun", fireworks: "Fireworks", revolver: "Revolver" },
  ...{ rifle: "Assault rifle", sniper: "Sniper rifle", teddy: "Boom Bear" },
};

/** What it says when a door stays shut for them. */
const SHUT: Readonly<Record<Because, readonly [what: string, so: string]>> = {
  cheat: ["They know your face. You are not coming in.", "Wear something else, or wait"],
  night: ["It is night. This door stays shut.", "Walk to NEXT DAY when you are ready"],
  shut: ["Closed for today.", "Somebody emptied the till"],
  wary: ["You have heat. No teller takes your cash.", "Lose the police first"],
};

/** The place they came into. */
export function EnterSign({ seen }: HudNow) {
  const { sign } = seen;
  if (!sign || seen.sinking || speaks(seen.law) || minded(seen.casino)) return null;
  return (
    // Another place is another label, so it comes up again.
    <p
      className={sign.small ? "cod-play-enter cod-play-room" : "cod-play-enter"}
      key={sign.key}
      role="status"
    >
      {!sign.small && <small>{sign.over}</small>}
      <strong>{sign.name}</strong>
      {sign.under && <span>{sign.under}</span>}
    </p>
  );
}

export function ShutDoor({ seen: { unwanted } }: HudNow) {
  if (!unwanted) return null;
  return (
    <p className="cod-play-refused" role="alert">
      <strong>{SHUT[unwanted][0]}</strong>
      <span>{SHUT[unwanted][1]}</span>
    </p>
  );
}

export function FoundThing({ seen: { found } }: HudNow) {
  if (!found) return null;
  return (
    <p className="cod-play-found" key={`found ${found.times}`} role="status">
      + {FOUND[found.what]}
    </p>
  );
}

/** What was in a room of a hotel. */
export function RoomHaul({ seen: { haul } }: HudNow) {
  if (!haul) return null;
  return (
    <p className="cod-play-found" data-haul key={`haul ${haul.times}`} role="status">
      {haul.text}
    </p>
  );
}
