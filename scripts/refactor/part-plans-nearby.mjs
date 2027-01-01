// The sections of `Stands` in `play/nearby.ts` that `part-out.mjs` moves, as functions that get the `stands` first. What is in a plan: the
// top of that file. Part Q5 owns this one.
//
// Driving into buildings is a feature that moves to a folder of its own later (part X23), and so is glass and wreckage (X20). So each section
// goes in one piece. What others call keeps its line in the class, and what moved goes on calling that line: tests listen to some of them.
// All state stays a field of `Stands`.
import { HELPERS } from "./part-others.mjs";

/** The names it is called with stand in those same tests. Of a `Stands` that is only `bringBack`, and that stays where it is. */
const HEARD = "listens to things of a page, and of its `stands` only to `bringBack`, that stays";
/** Lines that `part-out.mjs` stops at for both sections. */
const OTHERS = [
  ...HELPERS,
  [
    "?",
    "draw/testview.ts",
    "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
    "puts back numbers and words in fields of the traffic: only state, and no `Stands` is in there",
  ],
  [
    "?",
    "room/round/hits.ts",
    "own[id] = list;",
    "the list of one player in the head of a round, by who they are",
  ],
  ...["room/pagehears.test.ts", "room/pagebreaks.test.ts"].flatMap((test) => [
    ["?", test, "Object.defineProperty(o, name, {", HEARD],
    [
      "?",
      test,
      "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {",
      HEARD,
    ],
  ]),
  [
    "?",
    "room/pagebreaks.test.ts",
    "Object.defineProperty(o, name, { configurable: true, value: list });",
    HEARD,
  ],
];

const section = ({ seen, others = [], ...plan }) => ({
  ...{ from: "play/nearby.ts", of: "Stands", as: "functions", self: "stands", through: seen },
  ...{ others: [...OTHERS, ...others] },
  stays: Object.fromEntries(seen.map((name) => [name, ""])),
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
    others: [
      [
        "without",
        "slots/card/machine.ts",
        'if ("without" in need) return !need.without.some((sign) => line.includes(sign));',
        "what a line of a slot machine needs, in `packages/wheels`",
      ],
    ],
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
