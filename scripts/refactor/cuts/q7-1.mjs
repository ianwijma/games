// Part Q7, the first pull request: driving into things, and the map. For `../cut-by-subject.mjs`, that says what each word means.
export default [
  {
    from: "src/play/town/crashing.test.ts",
    shared: {
      file: "testcrash.ts",
      about: [
        "/**",
        " * For the tests of driving into things, `crashing*.test.ts`: a town where all that stands around is made by hand, and that writes down what",
        " * it is asked.",
        " */",
      ].join("\n"),
      make: "crashTown",
      says: "/** A town for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["RED", "TURNS", "OTHER"],
    },
    into: [
      {
        file: "crashing.test.ts",
        about: [
          "/**",
          " * Driving into things, on the town alone: what one blow does to a car and to whoever sits in it, and into a wall. All that stands around is",
          " * made by hand, so everything is right before or right behind the point where it begins to count. How two boxes push each other away is in",
          " * `drive/car.test.ts`: here the same sum is made on a copy, and the town has to come to the same. Into what stands on the street and other",
          " * loose cars: `crashing-things.test.ts`. Into the traffic and people: `crashing-traffic.test.ts`. What two cars do to each other:",
          " * `crashing-cars.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["what a blow costs a car", "shops and fences are for what drives"],
          ["a train takes a car along", "who is hit and stays up shouts"],
        ],
      },
      {
        file: "crashing-things.test.ts",
        about:
          "/** Driving into what stands on the street, loose cars and machines in a yard: when it is touched, and what it costs. See `crashing.test.ts`. */",
        takes: [["lunch is over", "a machine in a yard comes loose"]],
      },
      {
        file: "crashing-traffic.test.ts",
        about:
          "/** Driving into the traffic, a tram, a field, a trailer and people, and the order in which all of it is asked. See `crashing.test.ts`. */",
        takes: [["a car in the traffic comes loose", "first a shop, then walls"]],
      },
      {
        file: "crashing-cars.test.ts",
        about:
          "/** Two cars or two boats that hit each other: who is pushed, who pays, who falls off and what tips over. See `crashing.test.ts`. */",
        takes: [["two cars push each other away", "who is on deck feels how hard"]],
      },
    ],
  },
  {
    from: "src/map/map.test.ts",
    into: [
      {
        file: "map.test.ts",
        about:
          "/** The map: its numbers, its link, and the codes of whole cities. What is in a city: `zones.test.ts` and `variety.test.ts`. */",
        takes: [
          ["numbers", "island by island"],
          {
            of: "the city",
            takes: [["the same settings give the same city", "a new city of an older link"]],
          },
        ],
      },
      {
        file: "zones.test.ts",
        about:
          "/** The land of a city: its zones, lots, alleys, parks, farmland and trees, and how a shape is cut along a line. */",
        takes: [
          { of: "the city", takes: [["every zone is there", "the fields of one park"]] },
          ["farmland", "cutting shapes along a line"],
        ],
      },
      {
        file: "variety.test.ts",
        about:
          "/** How much in a city differs: its designs, bridges, beaches and piers, and how much stands on its streets. */",
        takes: [["cars and people", "street things"]],
      },
    ],
  },
];
