/** What something in a shop does for whoever wants to buy it, in a few words (feedback 214). Pure. */
import {
  ARMS,
  type ArmId,
  armOf,
  type Carry,
  type Gear,
  isThrown,
  mostFor,
  NONE,
  numberOfArm,
  takesBullets,
} from "../play/arms";
import { cureOf, FULL, mealOf, PATCH_TIME } from "../play/health";
import type { UpId } from "../play/upgrades";
import type { Goods } from "./kinds";

/** The picture before the words. */
export type UseIcon =
  | ("health" | "armour" | "gun" | "look" | "speed" | "car" | "key" | "fun" | "bag")
  // For everybody on the team.
  | "team";
export interface Use {
  icon: UseIcon;
  text: string;
  /** It would do nothing for them now. */
  idle?: boolean;
}
/** What has to be known about who stands at the till. */
export interface Buyer {
  health: number;
  armour: number;
  gear: Gear;
  carry: Carry;
  /** The car they drove last, by its name, when it is still there. */
  car: string | null;
  /** They wear quick shoes already. */
  shoes: boolean;
}

/** What is special about a weapon, for who does not have it yet. */
const FEELS: Partial<Record<ArmId, string>> = {
  pistol: "Shoots far",
  smg: "Keeps on shooting",
  shotgun: "Strong, but only close by",
  molotov: "The ground burns where it lands",
  grenade: "Throw it, and run",
  rocket: "Blows up what it hits",
  flamer: "Burns all before you",
  minigun: "Hold it: it needs a moment. No running",
  launcher: "Six grenades, as fast as you can",
  fireworks: "Pretty, and it burns",
  revolver: "Slow, but one is enough",
  rifle: "Keeps on shooting, and far",
  sniper: "Further than you can see. Slow",
  teddy: "Throw it, and run far",
};
/** What goes in a weapon. */
const FILLS: Partial<Record<ArmId, string>> = {
  shotgun: "shells",
  molotov: "bottles",
  grenade: "grenades",
  rocket: "rockets",
  flamer: "fuel",
  launcher: "grenades",
  fireworks: "fireworks",
  teddy: "bears",
};
const fill = (id: ArmId) => FILLS[id] ?? "bullets";
const together = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** A weapon, or more of what goes in it. */
function armed(id: ArmId, { gear, carry }: Buyer): Use {
  const number = numberOfArm(id);
  const { gun } = armOf(number);
  const own = gear[number] ?? NONE;
  if (!gun) return { icon: "gun", text: "Something to hit with" };
  if (own < 0) {
    const feels = FEELS[id] ?? "A gun";
    // How many you get of what you throw says its name.
    return { icon: "gun", text: isThrown(gun) ? feels : `${feels}. ${gun.box} ${fill(id)}` };
  }
  const most = mostFor(number, carry);
  if (own >= most) return { icon: "gun", text: `You carry ${own}, and no more fit`, idle: true };
  return { icon: "gun", text: `+${Math.min(gun.box, most - own)} ${fill(id)}. You have ${own}` };
}
/** A box of bullets: some for every gun that shoots them. */
function box({ gear, carry }: Buyer): Use {
  const own = ARMS.flatMap((a, n) =>
    takesBullets(a.gun) && (gear[n] ?? NONE) >= 0 ? [{ a, n }] : [],
  );
  if (own.length === 0) return { icon: "gun", text: "You have no gun for them", idle: true };
  const names = own
    .filter(({ n }) => (gear[n] ?? 0) < mostFor(n, carry))
    .map(({ a }) => (a.id === "smg" ? a.label : a.label.toLowerCase()));
  if (names.length === 0) return { icon: "gun", text: "No more bullets fit", idle: true };
  return { icon: "gun", text: `Bullets for your ${together(names)}` };
}
function heals(much: number, { health }: Buyer): Use {
  const text = `+${Math.round(much)} health`;
  return health >= FULL - 0.5
    ? { icon: "health", text: `${text}. You are fine now`, idle: true }
    : { icon: "health", text };
}

/** The picture before an upgrade. */
const BETTER: Record<UpId, UseIcon> = {
  ...{ body: "health", vest: "armour", aid: "health", bag: "bag" },
  ...{ cars: "car", jobs: "team", damage: "team" },
};

/** What it does for them. Null: the buttons of a lift say it all. */
export function doesFor(
  { does, price, up, tells = "" }: Pick<Goods, "does" | "price" | "up" | "tells">,
  who: Buyer,
): Use | null {
  switch (does) {
    case "upgrade":
      return up ? { icon: BETTER[up.id], text: up.says } : null;
    case "garage":
    case "tyres":
      return { icon: "car", text: tells };
    case "nitro":
      return { icon: "speed", text: tells };
    case "floor":
      return null;
    case "snack":
      // They had their free one a moment ago.
      return tells ? { icon: "health", text: tells, idle: true } : heals(mealOf(price), who);
    case "booze": {
      const { icon, text, idle } = heals(mealOf(price), who);
      const does = "It hurts less, and you sway";
      return idle ? { icon: "fun", text: does } : { icon, text: `${text}. ${does}` };
    }
    case "cure":
      return heals(cureOf(price), who);
    case "patch":
      return { icon: "health", text: `All your health, in ${PATCH_TIME} seconds` };
    case "vest":
      return who.armour >= FULL
        ? { icon: "armour", text: "Your vest is whole", idle: true }
        : { icon: "armour", text: "Full armour, before your health" };
    case "bullets":
      return box(who);
    case "clothes":
    case "trousers":
      return { icon: "look", text: "Any colour. The police forget how you look" };
    case "hair":
      return { icon: "look", text: "Other hair. The police forget how you look" };
    case "shoes":
      return who.shoes
        ? { icon: "speed", text: "You wear quick ones already", idle: true }
        : { icon: "speed", text: "You run 12% faster" };
    case "coffee":
      return { icon: "speed", text: "You run 12% faster, for a minute" };
    case "repair":
      return who.car
        ? { icon: "car", text: `Your ${who.car} is as good as new` }
        : { icon: "car", text: "You have no car", idle: true };
    case "paint":
      return who.car
        ? { icon: "car", text: `Another colour. The police forget your ${who.car}` }
        : { icon: "car", text: "You have no car", idle: true };
    case "plates":
      return who.car
        ? { icon: "car", text: `The police forget your ${who.car}` }
        : { icon: "car", text: "You have no car", idle: true };
    case "room":
      return { icon: "key", text: "The key of a room of your own" };
    case "bag":
      return { icon: "fun", text: "Only for fun" };
    default:
      return armed(does, who);
  }
}
