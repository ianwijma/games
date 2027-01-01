// Part Q7, the ninth pull request: two slow files of a room, and trips by tram, train and ferry. For `../cut-by-subject.mjs`, that says what
// each word means.
export default [
  {
    from: "src/room/room.test.ts",
    shared: {
      file: "testtogether.ts",
      about:
        "/** For the tests of several players in one city, `room*.test.ts`: all of them on one road, and a car that one of them takes. */",
      make: "onOneRoad",
      says: "/** A city for one test file: call it once, at the top. */",
    },
    into: [
      {
        file: "room.test.ts",
        about:
          "/** Several players in one city: what one of them does is true for the others. When a connection breaks: `room-break.test.ts`. */",
        takes: ["a room"],
      },
      {
        file: "room-break.test.ts",
        about:
          "/** Several players in one city when a connection breaks, and when the owner's page loads again. See `room.test.ts`. */",
        takes: ["when a connection breaks"],
      },
    ],
  },
  {
    from: "src/room/workday.test.ts",
    into: [
      {
        file: "workday.test.ts",
        about:
          "/** What there is to do in a day on the whole runtime. What a save keeps: `workday-save.test.ts`. */",
        takes: [
          {
            of: "the days and the quota",
            takes: [["a friend who is new on a later day", "at night the team gets all"]],
          },
        ],
      },
      {
        file: "workday-save.test.ts",
        about:
          "/** What a save keeps on the whole runtime, and which cities a world with Random goes to. See `workday.test.ts`. */",
        takes: [
          "the seeds of a world with Random",
          { of: "the days and the quota", takes: ["a save goes on in the middle"] },
          "a save",
        ],
      },
    ],
  },
  {
    from: "src/room/quota.test.ts",
    into: [
      {
        file: "quota.test.ts",
        about:
          "/** The days on the whole runtime: how one begins, and the cash that counts in it. How one ends, and the night: `quota-night.test.ts`. */",
        takes: [
          {
            of: "the days and the quota",
            takes: [
              ["the day begins when the first one", "cash counts once"],
              "whoever leaves in the middle",
            ],
          },
        ],
      },
      {
        file: "quota-night.test.ts",
        about:
          "/** How a day on the whole runtime ends, the night after it, and the next day in the same city or in another one. See `quota.test.ts`. */",
        takes: [
          {
            of: "the days and the quota",
            takes: [["once the quota is there", "without the quota it ends"]],
          },
        ],
      },
    ],
  },
  {
    from: "src/features/transit/rules-plan.test.ts",
    shared: {
      file: "testplans.ts",
      about:
        "/** For the tests of what the phone says on a trip, `rules-plan*.test.ts`: somebody on their way over the lines of `testtransit.ts`. */",
      make: "onTheWay",
      says: "/** Lines on paper for one test file: call it once, at the top. */",
    },
    into: [
      {
        file: "rules-plan.test.ts",
        about: [
          "/**",
          " * What the phone says to two who travel over lines on paper: see `testtransit.ts`. One walks away from a plan while the other follows",
          " * theirs, and they stand at two sides of one stop. On board, and with the ferry: `rules-plan-aboard.test.ts`. In a real city:",
          " * `planincity.test.ts` and `ferrytrip.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["whoever does what it says", "before they get on"], "when it thinks again"],
      },
      {
        file: "rules-plan-aboard.test.ts",
        about:
          "/** What the phone says to somebody on board, and on a trip with the ferry. See `rules-plan.test.ts`. */",
        takes: ["on board", "with the ferry"],
      },
    ],
  },
];
