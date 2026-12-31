// The sections of `play/world.ts` that `part-out.mjs` moves. What is in a plan: the top of that file. Part H9 owns this one, then H10.

const WORLD = { from: "play/world.ts", of: "World" };
/** What some tests do with any player. After the move of each section these tests were played, and they do the same. */
const ANYBODY = {
  "? draw/testworlds.ts": "it only shows other values, and what draws asks the player for them",
  "? play/blasts.test.ts": "somebody beside them who only stands there and is hit",
  "? play/blows.test.ts": "somebody beside them who only stands there and is hit",
};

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
      ...ANYBODY,
      "lit casino/pusher.test.ts": "how far the meter of a coin pusher is",
      "lit sound/ears.test.ts": "since when a pool of oil burns",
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
    field: "wears",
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
    others: ANYBODY,
  },
  mooring: {
    ...WORLD,
    to: "play/world/mooring.ts",
    part: "Mooring",
    about: `/**
 * Tying a boat up and dropping its anchor (row 479): which boat they can do that with, and where they left theirs, for the maps. No screen.
 */`,
    field: "mooring",
    after: "wears",
    says: "/** The boat that they tied up, or left at its anchor. */",
    names: ["berth", "ownBoat", "moorable", "canMoor", "moors"],
    outside: ["MOORS"],
    stays: { ownBoat: "", canMoor: "", moors: "" },
    head: "  // --- Tied up, and at anchor: see `world/mooring.ts` ---",
    others: ANYBODY,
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
