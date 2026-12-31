// The sections of `draw/view.ts` that `part-out.mjs` moves, as functions that get the view first. What is in a plan: the top of that file.
// Part S3 owns this one.
//
// They have no state of their own: that is in the small objects of `draw/viewstate.ts`. `draw()` stays, and not one word of it changes:
// what it calls stays in the class as one line that hands it on. Part S5 cuts that.
import { HELPERS } from "./part-others.mjs";

const VIEW = { from: "draw/view.ts", of: "CityView", as: "functions", others: HELPERS };

export const PLANS = {
  "view-build": {
    ...VIEW,
    to: "draw/viewbuild.ts",
    about: `/**
 * Puts a city on the graphics card, part by part, as the map maker hands it out. Also what is the same for every city, and the metro
 * once somebody looks at it. It fills \`kit\` and \`laid\` of the view, from what is in \`known\`.
 */`,
    names: ["setUp", "layers", "build", "layRails", "fillLand", "pile", "flat", "boxes", "metro"],
    outside: ["boundsOf"],
    // `cli/page.ts` makes a view while it loads, and `setUp` fills the sheet of small pictures. Through a method the guard of the structure
    // sees of that what it saw before.
    stays: { setUp: "", metro: "" },
    others: [
      ...HELPERS,
      [
        "flat",
        "shops/civicplace.ts",
        "const fits = sides.filter((s) => long === high || (s.flat === long > high) !== ends);",
        "whether a side of a thing on a floor plan lies flat, and no view",
      ],
      [
        "metro",
        "sound/hums/places.ts",
        "if (mess.place !== 0) out.metro = 1;",
        "how loud the metro hums, in a list of places, and no view",
      ],
    ],
    head: "  // --- On the graphics card: see `viewbuild.ts` ---",
  },
  "view-rooms": {
    ...VIEW,
    to: "draw/viewrooms.ts",
    about: `/**
 * The shop or the car park building somebody is in: takes the house over their head away, and has the rooms ready before they walk in.
 * It works on \`indoors\` of the view.
 */`,
    names: ["levelOf", "leaveShop", "surround", "park", "enter"],
    outside: ["[AGAIN, SPARES]"],
    stays: { enter: "" },
    head: "  // --- Inside: see `viewrooms.ts` ---",
  },
  "view-patches": {
    ...VIEW,
    to: "draw/viewpatches.ts",
    about: `/**
 * The small things on the street, patch by patch: made when somebody comes near, a few milliseconds in every picture, and thrown away
 * when nobody saw them for a while. It works on \`patches\` of the view.
 */`,
    names: ["dropPatch", "dropThing", "dropThings", "visibleThings"],
    outside: ["KEEP_PATCHES", "[SOON, CLOSE]"],
    stays: { visibleThings: "" },
    head: "  // --- Small things: see `viewpatches.ts` ---",
  },
  "view-camera": {
    ...VIEW,
    to: "draw/viewcamera.ts",
    about: `/**
 * The camera over who plays: how far away and how high it hangs, on which floor, and how big a pixel is. It also lets them move up to
 * the moment of the picture. It works on \`lens\` of the view.
 */`,
    names: ["resize", "changeFloor", "under", "seer", "wakingUp", "runPlay"],
    outside: ["RESTS", "WAKES", "STAYS", "FADE"],
    stays: { resize: "", changeFloor: "", under: "", seer: "", runPlay: "" },
    head: "  // --- The camera: see `viewcamera.ts` ---",
  },
  "view-enliven": {
    ...VIEW,
    to: "draw/enliven.ts",
    about: `/**
 * Lets the streets live up to the moment of a picture, and hands all that lives to the graphics card. **The order counts:** the weather
 * before the traffic goes on, and the ferries after it. It fills \`live\` of the view.
 */`,
    names: ["enliven"],
    outside: ["RIDES", "FAR_HOLES"],
    stays: { enliven: "" },
    head: "  // --- What lives: see `enliven.ts` ---",
  },
};
