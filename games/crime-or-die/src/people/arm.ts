/**
 * What one weapon is, for the rules, the shops and the words on the screen. Only types, and it knows none of them: the list is in `arms.ts`.
 * All numbers are a first guess, to be tuned by playing: docs/crime-or-die/weapons.md.
 *
 * **A new weapon** is a file in `arms/`, and a line at the end of the list. Then the compiler asks for an entry in each of these:
 *
 * 1. What it looks like and how it is held: `LOOKS` in `draw/armlooks.ts`.
 * 2. Its picture on the button: `designer/hit.tsx`.
 * 3. What it sounds like, when it shoots bullets: `sound/ears/shots.ts`.
 * 4. Only when it has a new word for what flies: how that looks on its way and what it sounds like, `FLIES` in `features/shells/draw.ts` and
 *    `LAUNCH` in `features/shells/sound.ts`.
 *
 * And the pins want to know it: `room/lists.json` and `room/bigguns.test.ts`, because its number on the network means something from then on,
 * `shops/kinds.json`, and `weapons.test.ts` of `play`, `shops`, `draw`, `sound` and `designer`. How to store those again:
 * `map/testpins.ts`. Of the older weapons no line may change, but for its slice of the wheel, the gun shop, and what lies on the street.
 *
 * What does nothing else than these can say, such as another way to hit, is code in `play/fight/` or `features/shells/rules.ts`.
 *
 * - **Only numbers, words and types in those files.** Every step and every picture asks them, and so does a page that draws no weapon.
 * - **What there is nothing of is written out as `null`.** So nobody forgets that a weapon can lie on the street or stand in a shop.
 * - **A field that it may go without stands on its own, and never in `...{ }`.** In there the compiler says nothing of a typing mistake:
 *   `swing: true` would just be gone.
 */

/** The slices of the weapon wheel: see `play/groups.ts`. */
export type GroupId =
  | ("hands" | "pistols" | "smg" | "shotgun")
  | ("rifles" | "sniper" | "heavy" | "throw");

/** What something does that goes off: see `Bang` in `play/bang.ts`. It pays nothing itself, only for what explodes after it. */
export interface Blast {
  /** Metres within which it wrecks everything, and within which it throws all over. */
  wrecks: number;
  pushes: number;
  /** Made to go through armour: so many times as much gets through. */
  pierces?: number;
}
/** What flies for a while before it does something: see `play/flying.ts`. */
export interface Flight {
  /** Metres per second. */
  speed: number;
  /**
   * `thrown`: by hand, in a high bow. It makes no noise on its way, and goes when they let go of the button. `lobbed`: out of a tube, in a
   * flatter one. Both come down where they point. `straight`: on and on, until something stops it.
   */
  goes: "thrown" | "lobbed" | "straight";
  /** How high it flies, when it goes straight on. */
  high?: number;
  /** Seconds that it lies there before it goes off. Without it: it goes off where it lands. */
  fuse?: number;
  /** Null: it does not go off. The ground burns where it lands. */
  bang: Blast | null;
  /** How far that reaches between the walls of a shop, when it is not as far as usual: see `BOOM` in `play/bang.ts`. */
  inside?: number;
}

/** What all have that shoot, throw or burn. */
export interface Loaded {
  /** Bullets that one shot sends off, and how far to each side they can go, in radians. */
  pellets: number;
  spread: number;
  /** Bullets that come with it and out of a box, and the most somebody can carry. */
  box: number;
  most: number;
  /** What is special about it, for who sees it in a shop, and what goes in it. */
  feels: string;
  fills: string;
  /** It uses the bullets of this one: whoever has both has one pocket for them (feedback 240). */
  eats?: string;
  /** What the gun shop sells to who has it already. Without this a box of bullets does it. */
  again?: { name: string; price: number };
  /** Nothing that somebody on the street wears stops it, also not what a soldier has on: see `paddingOf`. */
  pierces?: true;
}
/** Bullets are there at once, and a flame is a cone in front of you. */
interface Shoots extends Loaded {
  shot: "bullets" | "flame";
  flies?: never;
}
/**
 * What flies has a word of its own for that: who sees it fly does not know what it came out of. So no two weapons have the same one, or the
 * last of them would say how both fly. And it is never `bullets` or `flame`. `arms.test.ts` is red then.
 */
interface Sends extends Loaded {
  shot: string;
  flies: Flight;
}
export type GunDef = Shoots | Sends;

export interface ArmDef {
  id: string;
  label: string;
  /** What the button says. */
  verb: string;
  /** Null: nobody carries it. Within its slice a new one comes last: `play/groups.ts` can say otherwise. */
  group: GroupId | null;
  /** Seconds from one blow to the next, and from the button until it lands. */
  every: number;
  lands: number;
  /**
   * Metres from the middle of who hits, and how far to each side, in radians. For a gun that is how far a thumb
   * can be off and still hit somebody.
   */
  reach: number;
  wide: number;
  /** How many people one blow takes. */
  most: number;
  /** What it does to somebody on the street, who goes down at 100. For a gun: every bullet. */
  people: number;
  /** To another player, of the 100 they have, and to a car, of 100 too. */
  player: number;
  car: number;
  /**
   * Metres per second whoever goes down flies off with. At 2 they fall over where they stand, at 3 they lie a
   * bit more than a metre further on, and at 9 almost nine metres: that is for cars, not for a bat (row 125).
   */
  push: number;
  /** Whoever goes down needs an ambulance. */
  hurts: boolean;
  /** Things on the street, wooden fences and food carts break. */
  breaks: boolean;
  /**
   * They can find it, and hear what it is: `name`, when that is not its label. `often`: how often it lies on the street, compared with all
   * the others, and 0 for never. **The dice there are thrown over all of them together, so one more changes what lies everywhere.**
   */
  found: { name?: string; often: number } | null;
  /** The gun shop has it. `name`: what it is called there, when that is not its label. `den`: a safehouse has it too. */
  sold: { name?: string; price: number; den?: true } | null;
  gun?: GunDef;
  /** They swing it with both hands, and do not punch with it. It is drawn as a bat: see `batter` in `draw/folk/armed.ts`. */
  swings?: boolean;
  /** So heavy that they only walk with it, and this much slower than usual. */
  slow?: number;
  /** Seconds they hold the button before the first bullet comes: its barrels have to turn. */
  spins?: number;
  /** In a shop it breaks everything low on its way, and not only the last thing. */
  tears?: boolean;
  /** It is part of what they drive. Nobody carries it, buys it or finds it, and it never runs out. */
  mounted?: boolean;
}
