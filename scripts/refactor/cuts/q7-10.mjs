// Part Q7, the tenth pull request: what somebody can do in a building, explosions, and what flies for a while. For `../cut-by-subject.mjs`,
// that says what each word means. `draw/viewsteps` in the same pull request is cut by hand: it is one `test.each` over an imported list.
export default [
  {
    from: "src/play/indoors.test.ts",
    shared: {
      file: "testindoors.ts",
      about:
        "/** For the tests of what somebody can do in a building, `indoors*.test.ts`: a small city with its shops, a hotel and a casino looked up in it. */",
      make: "indoorCity",
      says: "/** A city for one test file: call it once, at the top. `start` puts somebody new on the street. */",
      // Each looks for one building in the list of all of them.
      reads: ["TOWERS", "HOTEL", "FLOORS", "FLOOR", "LOCK"],
    },
    into: [
      {
        file: "indoors.test.ts",
        about: [
          "/**",
          " * What somebody can do in a building, and when they cannot: in a room of a hotel, in a lift and on an escalator, at a door and through a hole",
          " * in a wall. And what the screen shows of it. Mostly without a single step, so it is quick. What they buy: `indoors-buying.test.ts`. In bed and",
          " * at home: `indoors-beds.test.ts`. On a stool, in a casino and at a till that changes: `indoors-casino.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["a room of a hotel", "between two floors"],
          "a till, a door and a chain",
          ["through the hole in a wall", "the closest of every kind of hotel"],
        ],
      },
      {
        file: "indoors-buying.test.ts",
        about:
          "/** What is for sale in a building and when, who pays for it and how much, and what they get. See `indoors.test.ts`. */",
        takes: [
          ["what is for sale", "buying"],
          ["who pays, and how much", "what they bought"],
        ],
      },
      {
        file: "indoors-beds.test.ts",
        about:
          "/** In a bed of a hospital or a cell, where they wake up, and at home in a safehouse. See `indoors.test.ts`. */",
        takes: ["beds", "at home"],
      },
      {
        file: "indoors-casino.test.ts",
        about:
          "/** On a stool, in a casino, and at a till that changes while they stand there. See `indoors.test.ts`. */",
        takes: [["a stool", "a till that changes"]],
      },
    ],
  },
  {
    from: "src/play/town/blasts.test.ts",
    shared: {
      file: "testblasts.ts",
      about:
        "/** For the tests of explosions, `blasts*.test.ts`: a town where all that stands around is made by hand, and that writes down what it is asked. */",
      make: "blastTown",
      says: "/** A town for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["RED", "AT", "TURNS", "BANG", "MERROW", "TANK", "VAN", "BIKE", "BOAT", "SHIP"],
      reads: ["BOX"],
    },
    into: [
      {
        file: "blasts.test.ts",
        about: [
          "/**",
          " * Shots and explosions, on the town alone: how far one reaches, what it does to shops, the street, the traffic and people, and who gets the",
          " * blame. All of that is made by hand and stands right before or right behind the point where it begins to count. What it does to loose cars,",
          " * and a car that burns: `blasts-cars.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["a shot: the police", "what was parked or drove by"],
          ["whoever still sat in it", "from a bridge it also reaches"],
        ],
      },
      {
        file: "blasts-cars.test.ts",
        about: [
          "/**",
          " * What an explosion does to loose cars, how they fly and what breaks, and a car that burns until it explodes itself. How something with springs",
          " * flies is in `drive/heft.test.ts`: here the same is done to a copy, and the town has to come to the same. See `blasts.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["what has springs goes up", "what the army shoots leaves its own cars"],
          ["from 85 on it burns", "the cars of a tram explode"],
        ],
      },
    ],
  },
  {
    from: "src/features/shells/rules.test.ts",
    shared: {
      file: "testthrown.ts",
      about:
        "/** For the tests of what flies for a while, `rules*.test.ts`: somebody who throws and shoots from the middle of a street of paper. */",
      still: ["EAST"],
    },
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * What flies for a while, on a street of paper: how it gets there, what stops it and what does not, and what the town is asked when it lands.",
          " * Everything stands right before or right behind the point where it begins to count, and of nearly everything there are two. The fire of a",
          " * bottle, and who burns in it: `rules-fire.test.ts`. Each weapon one by one: `play/weapons.test.ts`. On a page: `page.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["on its way", "what changes in the middle of a step"]],
      },
      {
        file: "rules-fire.test.ts",
        about:
          "/** The fire of a bottle on a street of paper, how long it burns, and who burns in it. See `rules.test.ts`. */",
        takes: [["a fire on the street", "who stands in a fire"]],
      },
    ],
  },
];
