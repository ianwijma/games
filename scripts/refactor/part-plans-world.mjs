// The sections of `play/world.ts` that `part-out.mjs` moves. What is in a plan: the top of that file. Part H9 owns this one, then H10.
import { HELPERS, PLAYERS } from "./part-others.mjs";

const WORLD = { from: "play/world.ts", of: "World" };
const USUAL = [...HELPERS, ...PLAYERS];
/** What a blow is like, that a player gives somebody: `{ vx, vy, hurts, burns }`. */
const BLOW = "whether whoever is hit burns, and no name of a player";
const CHEAT = "a scene writes it, and the line that hands it on gives it to the part";

export const PLANS = {
  nitro: {
    ...WORLD,
    to: "play/world/nitro.ts",
    part: "Nitro",
    about: `/**
 * The nitro in what they drive: whether there is any, letting go of it, what it does in a step, and how that wears off. What a tank is
 * and what a step of it costs: \`tuning.ts\`. No screen.
 */`,
    field: "bottles",
    after: "climbs",
    says: "/** The nitro of what they drive. */",
    names: ["tanks", "lit", "tankOf", "wild", "nitro", "boosts", "burns", "fades"],
    outside: ["FADES"],
    stays: { wild: "boolean", nitro: "", boosts: "" },
    // The tests of the screen in `designer/` put another one over a player, by a name that only runs there: `is({ nitro })`.
    through: ["nitro"],
    head: "  // --- Nitro: see `world/nitro.ts` ---",
    others: [
      ...USUAL,
      [
        "lit",
        "casino/pusher.test.ts",
        "Object.assign(own, { lit: METER * EACH - 1, blue: BLUE.length });",
        "how far the meter of a coin pusher is",
      ],
      ["lit", "sound/ears.test.ts", "patch.lit = 60;", "since when a pool of oil burns"],
      [
        "burns",
        "play/world.ts",
        "town.brawl(company, n, 100, { ...blow, burns: far < reach / 2 }, this);",
        BLOW,
      ],
      [
        "burns",
        "play/blows.ts",
        "town.cut(place, n, 100, { ...blow, hurts: true, burns: far < force / 3 }, by);",
        BLOW,
      ],
      [
        "burns",
        "play/shards.ts",
        "if (felt >= FEELS) town.cut(place, n, felt, { vx, vy, hurts: true, burns: false }, by);",
        BLOW,
      ],
      [
        "burns",
        "play/station.test.ts",
        "town.brawl(s, n, 40, { vx: 2, vy: 0, hurts: false, burns: false }, world);",
        BLOW,
      ],
      [
        "burns",
        "play/station.test.ts",
        "world.town.brawl(s, n, 100, { vx: 4, vy: 0, hurts: false, burns: false }, world);",
        BLOW,
      ],
      [
        "burns",
        "play/station.test.ts",
        "world.town.brawl(s, n, 100, { vx: 4, vy: 0, hurts: true, burns: false }, world);",
        BLOW,
      ],
      [
        "wild",
        "scenes/road/nitro.ts",
        'ifs(on, nitro, [["on foot with the cheat", me, { wild: true }, NONE]]);',
        CHEAT,
      ],
      [
        "wild",
        "scenes/road/nitro.ts",
        'ifs(on, boosts, [["on foot with the cheat", me, { wild: true }, false]]);',
        CHEAT,
      ],
    ],
  },
  wearing: {
    ...WORLD,
    to: "play/world/wearing.ts",
    part: "Wearing",
    about: `/**
 * The seatbelt and the helmet: what they can put on now, and what a fall costs them with it. Which vehicle has which: \`safety.ts\`. No
 * screen.
 */`,
    field: "belts",
    after: "bottles",
    says: "/** Their seatbelt and their helmet. */",
    names: ["belt", "belted", "helmet", "helmetsLost", "canWear", "wear", "aches"],
    outside: [],
    stays: {
      belted: "",
      helmet: "boolean",
      helmetsLost: { reads: "number" },
      canWear: "",
      wear: "",
      aches: "",
    },
    through: ["belted", "helmet"],
    head: "  // --- A seatbelt and a helmet: see `world/wearing.ts` ---",
    others: USUAL,
  },
  mooring: {
    ...WORLD,
    to: "play/world/mooring.ts",
    part: "Mooring",
    about: `/**
 * Tying a boat up and dropping its anchor (row 479): which boat they can do that with, and where they left theirs, for the maps. No screen.
 */`,
    field: "mooring",
    after: "belts",
    says: "/** The boat that they tied up, or left at its anchor. */",
    names: ["berth", "ownBoat", "moorable", "canMoor", "moors"],
    outside: ["MOORS"],
    stays: { ownBoat: "", canMoor: "", moors: "" },
    through: ["canMoor"],
    head: "  // --- Tied up, and at anchor: see `world/mooring.ts` ---",
    others: USUAL,
  },
  climbing: {
    from: "play/world.ts",
    of: "World",
    to: "play/world/climbing.ts",
    part: "Climbing",
    about: `/**
 * Over a fence on foot, and off the edge of an elevated station down to the street (feedback 181). How a fence stops them is here too.
 * No screen.
 */`,
    field: "climbs",
    after: "hideout",
    says: "/** The fence they are on, or the edge they jumped off. */",
    names: [
      ...["climbing", "fenced", "panelsAt", "fenceAhead", "canClimb", "ledge", "canLeap", "leapt"],
      ...["leap", "climbOver", "climbPart", "above", "climb"],
    ],
    outside: ["LEAP"],
    stays: { canClimb: "", canLeap: "", climbOver: "", climbPart: "", above: "number" },
    head: "  // --- Climbing: see `world/climbing.ts` ---",
  },
};
