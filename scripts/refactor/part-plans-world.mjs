// The sections of `play/world.ts` that `part-out.mjs` moves. What is in a plan: the top of that file. Part H9 owns this one, then H10.
import { HELPERS } from "./part-others.mjs";

const WORLD = { from: "play/world.ts", of: "World" };
/** What a blow is like, that a player gives somebody: `{ vx, vy, hurts, burns }`. */
const BLOW = "whether whoever is hit burns";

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
    head: "  // --- Nitro: see `world/nitro.ts` ---",
    others: {
      ...HELPERS,
      "lit casino/pusher.test.ts": "how far the meter of a coin pusher is",
      "lit sound/ears.test.ts": "since when a pool of oil burns",
      "burns play/world.ts": BLOW,
      "burns play/blows.ts": BLOW,
      "burns play/shards.ts": BLOW,
      "burns play/station.test.ts": BLOW,
      "wild scenes/road/nitro.ts":
        "`when` writes it, and the line that hands it on gives it to the part",
    },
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
    head: "  // --- A seatbelt and a helmet: see `world/wearing.ts` ---",
    others: HELPERS,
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
    head: "  // --- Tied up, and at anchor: see `world/mooring.ts` ---",
    others: HELPERS,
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
