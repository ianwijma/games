// The sections of `Stands` in `play/nearby.ts` that `part-out.mjs` moves, as functions that get the `stands` first. What is in a plan: the
// top of that file. Part Q5 owns this one.
//
// Driving into buildings is a feature that moves to a folder of its own later (part X23), and so is glass and wreckage (X20). So each section
// goes in one piece. What others call keeps its line in the class, and what moved goes on calling that line: tests listen to some of them.
// All state stays a field of `Stands`.
import { HELPERS } from "./part-others.mjs";

const section = ({ seen, ...plan }) => ({
  ...{ from: "play/nearby.ts", of: "Stands", as: "functions", self: "stands", through: seen },
  ...{ others: HELPERS, stays: Object.fromEntries(seen.map((name) => [name, ""])) },
  ...plan,
});

export const PLANS = {
  "nearby-bites": section({
    to: "play/nearby/bites.ts",
    about: `/**
 * Buildings that nobody can walk into, with bites out of them: what is left of their walls, and which bites somebody sees. Where a bite is
 * follows from its name: see \`play/bites.ts\`. No screen.
 */`,
    names: ["blocksOf", "without", "bitesNear"],
    seen: ["blocksOf", "bitesNear"],
    // \`nearby.ts\` takes a \`blocksOf\` from \`play/bites.ts\`, that works it out.
    named: { blocksOf: "blocksOnce" },
    outside: [],
    head: "  // --- Bites out of buildings that nobody can walk into: see `nearby/bites.ts` ---",
  }),
  "nearby-drivenin": section({
    to: "play/nearby/drivenin.ts",
    about: `/**
 * Buildings somebody drove into: which shop is open to the street, what still stands of it and what is in there. See
 * docs/crime-or-die/driving-in.md. No screen.
 */`,
    names: [
      ...["isOpen", "isScorched", "unitOf", "isDen", "isOpenAt", "openAt", "unitsNear", "openNear"],
      ...["roomIn", "boxOf", "hollow", "piecesNear"],
    ],
    seen: [
      ...["isOpen", "isScorched", "unitOf", "isDen", "isOpenAt", "openAt", "unitsNear", "openNear"],
      "roomIn",
    ],
    outside: ["MOST_ROOMS", "offUnit"],
    head: "  // --- Buildings somebody drove into: see `nearby/drivenin.ts` ---",
  }),
};
