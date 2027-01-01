// The sections of `shops/inside.ts` that `part-out.mjs` moves, as functions that get the shop first. What is in a plan: the top of that
// file. Part X22 owns this one.
//
// **All state stays a field of `Inside`:** `scenes/door.ts` names those fields, for the fingerprint of every scene. And no piece knows
// `Inside`: it gets a `ThisShop`, see `shops/inside/shop.ts`.
//
// In this order: what a later one calls of an earlier one keeps its line in the class, such as `calm` and `look`.
import { HELPERS } from "./part-others.mjs";

const SHOP = {
  ...{ from: "shops/inside.ts", of: "Inside", as: "functions", self: "inside", outside: [] },
  ...{ host: { name: "ThisShop", from: "shops/inside/shop" }, others: HELPERS },
};
/** They keep their line in the class: these names, and no type is needed for a method or a getter. */
const keeps = (...names) => Object.fromEntries(names.map((name) => [name, ""]));

export const PLANS = {
  "shop-violence": {
    ...SHOP,
    to: "shops/inside/violence.ts",
    about: `/**
 * When somebody gets violent in a shop: who goes down, lies there and gets up again, who hears it, and who ran out of which door. What each
 * of them does about it is in \`nerves.ts\` and \`comings.ts\`, and for who has work to do in \`shift.ts\`. No screen.
 */`,
    names: ["floor", "lay", "stagger", "panic", "hear", "leavers", "lies"],
    outside: ["BESIDE"],
    stays: keeps("floor", "lay", "stagger", "panic", "leavers"),
    head: "  // --- When somebody gets violent: see `inside/violence.ts` ---",
  },
  "shop-holdup": {
    ...SHOP,
    to: "shops/inside/holdup.ts",
    about:
      "/** Who works at a till, when somebody points a gun at them: see `features/holdups/player.ts`. No screen. */",
    names: ["clerkAt", "handsUp"],
    outside: ["CLERK"],
    stays: keeps("clerkAt", "handsUp"),
    head: "  // --- A hold-up: see `inside/holdup.ts` ---",
  },
  "shop-station": {
    ...SHOP,
    to: "shops/inside/station.ts",
    about: `/**
 * Officers in a station, who go after somebody, hold on to them or shoot. The guards of a hospital do the first of those too: see
 * \`guards.ts\`. How each of them walks is in \`shift.ts\`, and what a shot does to whoever plays in \`play/world/caught.ts\`. No screen.
 */`,
    names: ["alert", "holdsOn", "shoots", "lowers", "calm", "apart"],
    outside: ["NOTICES", "ELBOWS"],
    stays: keeps("alert", "holdsOn", "shoots", "lowers", "calm"),
    head: "  // --- In a station: see `inside/station.ts` ---",
  },
  "shop-guards": {
    ...SHOP,
    to: "shops/inside/guards.ts",
    about:
      "/** The guards of a hospital: who of them is on their feet, hits, or comes to help. When they do is in `play/security.ts`. No screen. */",
    names: ["security", "guards", "strikes", "callsHelp", "dismiss"],
    outside: ["isReserve"],
    stays: keeps("guards", "strikes", "callsHelp", "dismiss"),
    head: "  // --- The guards of a hospital: see `inside/guards.ts` ---",
  },
  "shop-breaks": {
    ...SHOP,
    to: "shops/inside/breaks.ts",
    about: `/**
 * What of a shop is broken, burned or open to the street, and what still stands (feedback 187, 188, 204 and 209). Which pieces there are
 * is in \`pieces.ts\`, and the squares of the floor in \`squares.ts\`. No screen.
 */`,
    names: [
      ...["look", "scorched", "shut", "pieces", "broken", "strewn", "news", "open", "wears"],
      ...["piecesAt", "paneKey", "isBroken", "panesNear"],
    ],
    stays: {
      ...keeps("look", "scorched", "shut", "pieces", "broken", "strewn", "news", "open", "wears"),
      ...{ piecesAt: { takes: ["at", "reach"] } },
      ...keeps("paneKey", "isBroken", "panesNear"),
    },
    head: "  // --- What breaks: see `inside/breaks.ts` ---",
  },
  "shop-where": {
    ...SHOP,
    to: "shops/inside/where.ts",
    about: `/**
 * Where in a shop somebody is: at a till, a rack or a locked door, on an escalator, in the lift, in a doorway, in a hole in the wall, or
 * outside. No screen.
 */`,
    names: [
      ...["isOpen", "lockAt", "inCabin", "tillAt", "rackAt", "placeAt", "shopAt", "liftAt"],
      ...["holds", "gap", "doorway", "within"],
    ],
    stays: keeps(
      ...["isOpen", "lockAt", "inCabin", "tillAt", "rackAt", "placeAt", "shopAt", "liftAt"],
      ...["holds", "within"],
    ),
    head: "  // --- Where somebody is: see `inside/where.ts` ---",
  },
};
