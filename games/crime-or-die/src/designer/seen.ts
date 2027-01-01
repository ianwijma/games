/** What the screen knows of the game. `look.ts` makes it a few times a second, and the screen draws what is in here. */
import type { TableView } from "../casino/table";
import type { Board } from "../features/transit/types";
import type { Action } from "../play/actions";
import type { DayNow } from "../play/daynow";
import type { HintId } from "../play/hints";
import type { Because } from "../play/indoors";
import type { Sign } from "../play/signpost";
import type { World } from "../play/world";
import type { Fitting } from "../shops/wear";
import type { Plays } from "../sound/dial";
import type { Offered } from "./goods";
import type { Weapons } from "./gunwheel";
import type { LawSeen } from "./law";
import type { CasinoSeen } from "./minded";
import type { Vitals } from "./vitals";

export interface Seen {
  /** The car they sit in, whether somebody else drives it, and whether the wheel is free. */
  car: string | null;
  along: boolean;
  /** What they have on in it. */
  wears: "seatbelt on" | "helmet on" | null;
  /** Everything they can do here: see `play/actions.ts`. */
  actions: Action[];
  /** It lies on its side or its roof. */
  lies: boolean;
  /** How full the tank with nitro of the car they drive is, from 0 to 1. Null: there is none in it. */
  nitro: number | null;
  /** It is a boat. */
  floats: boolean;
  /** It fell in the water, and they still sit in it. */
  sinking: World["sinking"];
  /** It drove over spikes. */
  flat: boolean;
  speed: number;
  /** They sit in a crane. */
  working: boolean;
  /** What their vehicle can do besides driving. */
  special: string | null;
  damage: number;
  /** What somebody pays for it, when it is wanted today. */
  wish: number | null;
  score: number;
  /** That is so much that others see it. */
  loaded: boolean;
  /** How their combo stands. */
  combo: World["combo"];
  /** What the team has, as long as they can pay with that. */
  team: number | null;
  day: DayNow | null;
  /** How late it is in the city. */
  hour: number;
  swims: boolean;
  /** The shop they are in, and what they can buy when they stand at the till. */
  shop: { name: string; slogan: string } | null;
  /** The place or area they came into last. */
  sign: Sign | null;
  /** What the big button does right before a fence that they can climb, or at the edge of an elevated station. */
  fence: "Climb" | "Jump off" | null;
  goods: readonly Offered[];
  /** What they pick the colour of there, or null. */
  fitting: Fitting | null;
  /** The sign of the stop they stand at. */
  board: Board | null;
  /** A door was just kept shut for them, and why. */
  unwanted: Because | null;
  /** In a casino: what they see of who works there, whether they play, and whether they were just thrown out. */
  casino: CasinoSeen;
  law: LawSeen;
  /** The tram or train they are in, and where it stops next. */
  ride: { title: string; next: string; stops: { name: string; seconds: number }[] } | null;
  station: boolean;
  vitals: Vitals;
  /** What is in their hands, everything they have, and whether there is anything to hit here. */
  weapons: Weapons;
  idle: boolean;
  /** They sit in a car and can shoot out of it. */
  leans: boolean;
  /** Bullets left in it, or null when it needs none, and how often it only clicked. */
  left: number | null;
  clicks: number;
  /** In a tank: see `Fight.loads`. */
  loads: number | null;
  /** What they picked up last. */
  found: World["found"];
  /** What was in the last room of a hotel that they went through. */
  haul: World["haul"];
  /** They sit in a casino to play, in this one, and how it stands there. */
  plays: { name: string; table: TableView | null } | null;
  /** What the radio plays, and whether they are at the wheel of something with a horn. */
  radio: Plays;
  horn: boolean;
  /** Those of what they drive, as soon as it gets dark. Null: there is nothing to turn off. */
  lamps: "on" | "off" | null;
  /** What somebody who is new is told now. */
  hint: HintId | null;
}
