/**
 * How somebody who plays is doing: their health and armour, what hurts how much, and what happens at zero.
 * Every device knows this about its own player (docs/crime-or-die/weapons.md, "How it fits in"). No screen.
 */

/** As much as there can be, of health and of armour. */
export const FULL = 100;
/** Seconds a friend has to help them up, how long that takes, and how much health they get up with. */
export const [HELP_WINDOW, HELP_TIME, HELPED] = [45, 3, 40];
/** Seconds between giving up and waking up in the hospital. For the last ones it is black, with the bill on it (row 413). */
export const [HOSPITAL, BLACK] = [5.5, 4] as const;
/** What it costs to be patched up there, and how many seconds they lie in a bed for it (row 309). */
export const [PATCH_PRICE, PATCH_TIME] = [40, 10];
/** Seconds without a scratch before it gets better by itself, how much a second, and up to how much. */
const [CALM, MENDS, MENDS_TO] = [8, 5, 50];
/** Health a second for who burns. */
export const BURNS = 5;

/** Metres per second above which something begins to hurt, and what every one above that costs. */
interface Pain {
  from: number;
  each: number;
}
export const PAIN = {
  // Flying hurts nobody. What they run into does, at the moment they do, by how fast they go then.
  /** The bumper itself. With the landing after it, 50 km/h costs half of all they have and 100 all of it. */
  hit: { from: 2.5, each: 3 },
  /** The street, by how fast they go over it when they come down. */
  land: { from: 4, each: 2.2 },
  /** The same, by how fast they come down: 7 metres per second is two and a half metres high. */
  fall: { from: 7, each: 11 },
  /** Against a wall, a car or a tree. Worse than the street: there they slide on. */
  wall: { from: 4, each: 4.5 },
  /** Against somebody else, who feels it as well. */
  body: { from: 5, each: 1.5 },
  /** Their own car runs into something. */
  crash: { from: 9, each: 2.5 },
} satisfies Record<string, Pain>;
export const painOf = (what: keyof typeof PAIN, speed: number): number =>
  Math.max(0, speed - PAIN[what].from) * PAIN[what].each;

/**
 * An explosion: right beside it nobody stands up again, at the edge it only throws them over. How they land
 * comes on top.
 */
export const painOfBlast = (far: number, reach: number): number =>
  far >= reach ? 0 : 3 + 88 * (1 - far / reach);
/** Their own car explodes with them in it. Only armour gets you through that. */
export const OWN_BLAST = 120;
/** Barbed wire. */
export const BARBED = 4;
/**
 * Health a second without air, in a car below the water. So whoever is whole has eight seconds, and with the seven that a car floats
 * that makes the fifteen that the owner picked (row 566).
 */
export const DROWNS = 12.5;

/** How much a snack does, and something from the chemist. The expensive ones are bigger. */
export const mealOf = (price: number): number => Math.min(60, 8 + price * 4);
export const cureOf = (price: number): number => Math.min(FULL, 30 + price * 1.5);

/**
 * - up: on their feet, or at least able to get there.
 * - down: cannot get up without help.
 * - gone: on the way to the hospital.
 */
export type Condition = "up" | "down" | "gone";

export class Health {
  health = FULL;
  armour = 0;
  condition: Condition = "up";
  /** Seconds left for help, or until they wake up. */
  left = 0;
  /** What it was the last time they got hurt, for who shows it: a number that only grows. */
  blows = 0;
  private calm = Number.POSITIVE_INFINITY;
  /** So many times as much as others they can take, and their vest too: see `upgrades.ts`. */
  tough = 1;
  thick = 1;
  /** What never runs out. Only a cheat sets it: see `designer/cheats.tsx`. */
  readonly endless = { health: false, armour: false };
  /** Nothing throws them over: no blast, blow, car or fall. Only a cheat sets it too. */
  steady = false;

  /** Something hurts them. True when that was the last bit. `bare`: no vest helps against it. */
  hurt(much: number, bare = false): boolean {
    if (this.condition !== "up" || this.health <= 0 || much <= 0) return false;
    this.calm = 0;
    if (much >= 1) this.blows++;
    // Armour goes first.
    const caught = bare ? 0 : Math.min(this.armour, much / this.thick);
    this.armour -= caught;
    this.health = Math.max(0, this.health - (much - caught * this.thick) / this.tough);
    if (this.endless.armour) this.armour = FULL;
    if (this.endless.health) this.health = FULL;
    return this.health <= 0;
  }
  /** Better, but never more than whole. False when they were whole already. */
  heal(much: number): boolean {
    if (this.condition !== "up" || this.health >= FULL) return false;
    this.health = Math.min(FULL, this.health + much);
    return true;
  }
  protect() {
    this.armour = FULL;
  }
  /** They were here before. Coming back does not make anybody better, nor sooner. */
  resume(health: number, armour: number) {
    Object.assign(this, { health, armour, calm: 0 });
    if (health <= 0) this.drop();
  }

  /** They cannot get up any more. `left`: seconds somebody has to help them. */
  drop(left = HELP_WINDOW) {
    Object.assign(this, { health: 0, condition: "down", left });
  }
  /** Nobody came, or they did not want to wait. `well`: nothing is wrong with them, they were caught. */
  leave(well = false) {
    const health = well ? this.health : 0;
    Object.assign(this, { health, condition: "gone", left: HOSPITAL });
  }
  /** Somebody helped them up. */
  rise() {
    Object.assign(this, { health: HELPED, condition: "up", left: 0, calm: 0 });
  }
  /** They wake up in the hospital, as good as new. */
  wake() {
    const armour = this.endless.armour ? FULL : 0;
    Object.assign(this, { health: FULL, armour, condition: "up", left: 0 });
    this.calm = Number.POSITIVE_INFINITY;
  }

  /** Lets time pass. True at the moment that somebody's time is up. */
  step(dt: number): boolean {
    if (this.condition !== "up") {
      const before = this.left;
      this.left = Math.max(0, before - dt);
      return before > 0 && this.left === 0;
    }
    this.calm += dt;
    if (this.calm > CALM && this.health < MENDS_TO) {
      this.health = Math.min(MENDS_TO, this.health + MENDS * dt);
    }
    return false;
  }
}

/** Another player, for who could help them. */
export interface Friend {
  id: string;
  name: string;
  x: number;
  y: number;
  h: number;
  /** The shop they are in, as a number, or 0. */
  shop: number;
  /** "down" when they need help: see `PoseState`. */
  state: string;
  /** They have cash on them. */
  cash?: boolean;
  /** What they hold, by its number in `ARMS`. */
  arm?: number;
  /** Which way they look, and how fast they go over the ground: for their ragdoll. */
  dir?: number;
  vx?: number;
  vy?: number;
  /** Metres per second, for their steps. */
  v?: number;
}
/** Metres from somebody who needs help to who can give it. */
export const BESIDE = 1.8;
