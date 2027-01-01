// Part Q7, the second pull request: the slow files. For `../cut-by-subject.mjs`, that says what each word means.
// The seconds are of CI, run 53146966186.
export default [
  {
    // 72 s: two towns and a second city 33 s, and what rides there 39 s.
    from: "src/map/transit.test.ts",
    into: [
      {
        file: "transit.test.ts",
        about: "/** Buses, trams and the metro: their lines, stops and stations. */",
        takes: ["roads and transit"],
      },
      {
        file: "towns.test.ts",
        about: "/** A second city with a downtown of its own, and a town out of the city. */",
        takes: ["towns and a second city"],
      },
    ],
  },
  {
    // 62 s: the airport 32 s, and the hills 29 s.
    from: "src/map/airport.test.ts",
    into: [
      {
        file: "airport.test.ts",
        about: "/** The kinds of airport, how big one is, and where its planes stand. */",
        takes: ["the airport"],
      },
      {
        file: "hills.test.ts",
        about: "/** The hills: where the map stays flat, how high and how steep it gets. */",
        takes: ["hills"],
      },
    ],
  },
  {
    // 54 s: the bridges and downtown 39 s, and the coast 16 s.
    from: "src/map/coast.test.ts",
    into: [
      {
        file: "coast.test.ts",
        about: "/** The coast: the strip along the water, its beach, its harbour and its quays. */",
        takes: ["the coast"],
      },
      {
        file: "downtown.test.ts",
        about: "/** Where the bridges come into the city, and where downtown lies. */",
        takes: ["the city"],
      },
    ],
  },
  {
    // 60 s, and 50 s of that is one test that makes the city of every preset.
    from: "src/play/beaches.test.ts",
    into: [
      {
        file: "beaches.test.ts",
        takes: [
          {
            of: "which beach lies where",
            takes: [["the same city always has the same ones", "the land behind them"]],
          },
          "what lies there",
        ],
      },
      {
        file: "beaches-presets.test.ts",
        about:
          "/** The kinds of beach in the city of every preset. That takes long, so it has a file of its own. The rest: `beaches.test.ts`. */",
        takes: [{ of: "which beach lies where", takes: ["a city with five beaches"] }],
      },
    ],
  },
  {
    // 65 s: a race with every kind of boat 26 s, the other races 24 s, against the clock 10 s.
    from: "src/features/races/sailing.test.ts",
    shared: {
      file: "testsailing.ts",
      about:
        "/** For the tests that really sail a race, `sailing*.test.ts`: a small city with its course, and somebody in the ring who knows the way. */",
      make: "sailingIn",
      says: "/** A city for one test file: call it once, at the top. */",
      still: ["RACING"],
    },
    into: [
      {
        file: "sailing.test.ts",
        about:
          "/** Boat races (row 471): the lap, the start, the finish, and what it pays. With every kind of boat: `sailing-boats.test.ts`. */",
        takes: [
          "the lap",
          {
            of: "a race",
            takes: [
              ["begins in the ring with a boat", "whoever takes it easy"],
              "somebody who gives up",
            ],
          },
          "whoever plays",
        ],
      },
      {
        file: "sailing-boats.test.ts",
        about:
          "/** Boat races with every kind of boat: those of the game find their way round, and somebody who knows the way gets gold. */",
        takes: [{ of: "a race", takes: ["the boats of the game find"] }, "against the clock"],
      },
    ],
  },
  {
    // 69 s, in five parts that take as long.
    from: "cli/inspect.test.ts",
    into: [
      {
        file: "inspect.test.ts",
        about:
          "/** What `inspect` finds in the city of every preset. Half of them: the others are in `inspect-more.test.ts`. */",
        takes: [{ each: "nothing stands in a wall", rows: [0, 1, 2] }],
      },
      {
        file: "inspect-more.test.ts",
        about: "/** The other half of the presets of `inspect.test.ts`. */",
        takes: [{ each: "nothing stands in a wall", rows: [3, 4] }],
      },
    ],
  },
];
