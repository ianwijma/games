/** What a kind of person is, and what one of them looks like. Who there are is in `folk.ts`. */
import type { Rgb } from "../drive/vehicles";
import type { ZoneName } from "../map/settings";

export type Head =
  | "hair"
  | "long"
  | "bun"
  | "bald"
  | "cap"
  | "sunhat"
  | "hardhat"
  | "beanie"
  | "chef"
  | "helmet"
  | "party"
  | "band"
  | "hood"
  | "drivercap"
  | "firehelmet"
  | "patrolcap"
  | "fbicap"
  | "armyhelmet"
  | "medichelmet"
  | "ghillie"
  // Only in a hospital.
  | "bandage"
  | "pan"
  | "cone"
  // Only on who plays: the suit of `play/boiler.ts`.
  | "boiler";
export type Item =
  | "none"
  | "case"
  | "phone"
  | "backpack"
  | "bags"
  | "stick"
  | "wheelchair"
  | "cane"
  | "dog"
  | "dogs"
  | "pram"
  | "board"
  | "cup"
  | "plank"
  | "broom"
  | "boxes"
  | "foodbag"
  | "tray"
  | "rope"
  | "map"
  | "towel"
  | "surfboard"
  | "icecream"
  | "golfbag"
  | "guitar"
  | "suitcase"
  | "umbrella"
  | "flag"
  | "camera"
  | "skates"
  | "medkit"
  | "airtank"
  | "badge"
  | "fbi"
  | "webbing"
  | "redcross"
  // Only in a hospital: a drip on wheels, a bed with somebody in it, a trolley, a cage with laundry, flowers, balloons.
  | "drip"
  | "sickbed"
  | "trolley"
  | "cage"
  | "flowers"
  | "balloons";

export interface Kind {
  name: string;
  label: string;
  /** Metres per second. 0 stands still. */
  pace: number;
  zones: Partial<Record<ZoneName, number>>;
  /** How often in the morning, by day, in the evening and at night. */
  hours: readonly [number, number, number, number];
  tops: Rgb[];
  legs: Rgb[];
  heads: Head[];
  item: Item;
  /** How many walk together. */
  group: number;
  /** Runs, with bent arms. */
  runs?: boolean;
  /** Stops now and then: seconds, and how often per minute. */
  stops?: readonly [seconds: number, often: number];
  /** Always gets away from a car. */
  nimble?: boolean;
  /** How fast they notice a car, jump aside and run, compared with most people. */
  quick?: number;
  /** Only comes out in the rain. */
  rain?: boolean;
}

/** One person's looks. */
export interface Look {
  kind: Kind;
  skin: Rgb;
  hair: Rgb;
  top: Rgb;
  legs: Rgb;
  head: Head;
  item: Item;
  /** Colour of what they carry. */
  thing: Rgb;
  /** 0.88 to 1.12. */
  size: number;
  dice: number;
}
