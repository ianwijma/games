// Part Q7, the third pull request: fire, driving into buildings, the cars on a ferry, glass and ragdolls. For `../cut-by-subject.mjs`, that
// says what each word means. Driving in and glass make a city and a town for each file, so those are in two and no more.
export default [
  {
    from: "src/features/fire/rules-spread.test.ts",
    into: [
      {
        file: "rules-spread.test.ts",
        about: [
          "/**",
          " * How a fire begins in a building and goes on there, rule by rule and throw by throw, in buildings of paper (`testfire.ts`). Everybody sees",
          " * the fire that the owner's device worked out, and a save goes on with it. So one throw of the dice more, or two that change places, is",
          " * another fire. What it does to what stands beside it, and to other floors: `rules-spread-across.test.ts`. How it ends, and what the street",
          " * sees of it: `rules-spread-out.test.ts`. In a real city: `building.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["something lights the floor", "the last flame of a floor"]],
      },
      {
        file: "rules-spread-across.test.ts",
        about:
          "/** What a fire does to what stands beside it, and how it gets to another floor and another shop. See `rules-spread.test.ts`. */",
        takes: [["what stands beside a flame", "to another floor and another shop"]],
      },
      {
        file: "rules-spread-out.test.ts",
        about:
          "/** How a fire ends: what is left, water, and nobody there. And what the street sees of it. See `rules-spread.test.ts`. */",
        takes: [["when the last flame of a shop is out", "a whole fire, with the dice"]],
      },
    ],
  },
  {
    from: "src/features/fire/rules-hoses.test.ts",
    into: [
      {
        file: "rules-hoses.test.ts",
        about: [
          "/**",
          " * Firefighters with a hose, rule by rule, in buildings of paper (`testhoses.ts`): three whole jobs, who can work, which flame they pick and",
          " * when the water comes. The fire stands still in here, but for what they put out. Which door and which stairs they take:",
          " * `rules-hoses-way.test.ts`. More than one engine, and how they get back: `rules-hoses-team.test.ts`. In a real city: `inside.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["three jobs from the first step", "the water"]],
      },
      {
        file: "rules-hoses-way.test.ts",
        about:
          "/** The way of firefighters into a building: its doors, its stairs and what is in between. See `rules-hoses.test.ts`. */",
        takes: ["on the way in"],
      },
      {
        file: "rules-hoses-team.test.ts",
        about:
          "/** Two engines at one fire, how firefighters get back, and who sees them. See `rules-hoses.test.ts`. */",
        takes: [["two engines at one fire", "the hose has a bend"]],
      },
    ],
  },
  {
    from: "src/features/drivein/rules.test.ts",
    shared: {
      file: "testfronts.ts",
      about:
        "/** For the tests of driving into buildings, `rules*.test.ts`: a town with fronts that are made by hand, and that writes down what it is asked. */",
      make: "frontTown",
      says: "/** A town for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["RED", "TURNS", "PANE", "RIGHT", "LEFT", "GLASS", "DOOR", "WALL"],
    },
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * Going through walls and glass, on the town alone: how fast a car has to be, what of the building breaks, and what is left of its speed.",
          " * The shops here are made by hand, so everything is right before or right behind the point where it begins to count. An explosion before a",
          " * front, upper floors and fences: `rules-through.test.ts`. With real shops and a whole drive: `visit.test.ts` and `play/bites.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["how fast it has to be", "off the street it is the walls"],
          ["a house loses a bite", "where a shop is, or right beside one"],
        ],
      },
      {
        file: "rules-through.test.ts",
        about:
          "/** An explosion before a front, over the low wall of an upper floor, through fences, and two cars in one step. See `rules.test.ts`. */",
        takes: [["an explosion takes a bite too", "what is said first"]],
      },
    ],
  },
  {
    from: "src/features/ferrycars/rules.test.ts",
    tests: ["story"],
    shared: {
      file: "testferryturn.ts",
      about:
        "/** For the tests of the cars that take the ferry, `rules*.test.ts`: one turn of them, and spots at sea. The sea is in `testferrycars.ts`. */",
      still: ["AWAY"],
    },
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * The cars that take the ferry, on a sea of paper: see `testferrycars.ts`. First whole stories, with in `rules.json` what happened and a",
          " * code of every number in every tick. Then who is close enough, and the dice, right before and right behind the point where it begins to",
          " * count. Their ways on the road: `rules-road.test.ts`. On board: `rules-aboard.test.ts`. What has to be true of them in a real city is in",
          " * `crossing.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["a story", "the dice"]],
      },
      {
        file: "rules-road.test.ts",
        about:
          "/** The cars that take the ferry, off the road into the lanes and off the ship into the traffic. See `rules.test.ts`. */",
        takes: [["off the road, into the lanes", "off the ship, into the traffic"]],
      },
      {
        file: "rules-aboard.test.ts",
        about:
          "/** The cars that take the ferry, on board: where each stands, whose it is, and a ship that somebody took. See `rules.test.ts`. */",
        takes: [["on board", "nobody close"]],
      },
    ],
  },
  {
    from: "src/features/glass/rules.test.ts",
    shared: {
      file: "testpanes.ts",
      about:
        "/** For the tests of glass, `rules*.test.ts`: shops with windows that are made by hand, in a town that writes down what it is asked. */",
      make: "paneTown",
      says: "/** A town for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["TURNS", "FRONT", "LEFT", "RIGHT", "BACK"],
    },
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * An explosion and the shop windows round it, on the town alone: which of them break and in what order, how far the glass flies and which",
          " * way, and when a fire on the street goes in through a hole. The shops are made by hand and stand at a slant, so everything is right before",
          " * or right behind the point where it begins to count. Who is cut by it: `rules-hurt.test.ts`. With real shops, and with others who look on:",
          " * `street.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["a window breaks for who did it", "in a shop the glass flies away"],
          ["a fire before a hole", "whatever burns on the street"],
        ],
      },
      {
        file: "rules-hurt.test.ts",
        about:
          "/** Who stands behind a window that breaks: how hard they are cut, which way they are pushed, and who did it. See `rules.test.ts`. */",
        takes: [["who stands behind a window", "a second explosion in the same step"]],
      },
    ],
  },
  {
    from: "src/features/ragdolls/rules.test.ts",
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * Who becomes a ragdoll, on paper: when somebody gets one and loses it, what turns them, and how it is in a shop. What they bump into, and",
          " * where they bleed: `rules-touch.test.ts`. `rules.json` has how they lie in their first second, to a centimetre, for both files. One body by",
          " * itself is in `rules-body.test.ts`, and two pages that see the same one in `together.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["who is one", "a blow that leaves them standing"],
          "in a shop",
          "a step is one step",
        ],
      },
      {
        file: "rules-touch.test.ts",
        about:
          "/** What a ragdoll meets: walls and cars, others under it and over it, and the blood it leaves. See `rules.test.ts`. */",
        takes: [["what stands in their way", "blood"]],
      },
    ],
  },
];
