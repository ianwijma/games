// Part Q7, the eleventh pull request: the last two files of a room that take over a minute on CI. For `../cut-by-subject.mjs`, that says what
// each word means. What the tests of a room share is in `testtogether.ts` already.
export default [
  {
    from: "src/room/room.test.ts",
    into: [
      {
        file: "room.test.ts",
        about: [
          "/**",
          " * Several players in one city: what one of them does is true for the others. Here where they walk, and the cars that they take and hit. The",
          " * traffic, trams and explosions: `room-traffic.test.ts`. When a connection breaks: `room-break.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          {
            of: "a room",
            takes: [
              ["everybody sees where the others walk", "a car you hit head-on"],
              "two who want the same car",
              "a car you drive that somebody else puts out",
            ],
          },
        ],
      },
      {
        file: "room-traffic.test.ts",
        about:
          "/** Several players in one city with the traffic, trams and explosions around them, and what of a crowd fits on the wire. See `room.test.ts`. */",
        takes: [
          {
            of: "a room",
            takes: [
              "a car out of the traffic that you hit",
              ["an explosion throws everybody", "in a crowd everybody gets drawn"],
            ],
          },
        ],
      },
    ],
  },
  {
    from: "src/room/runtime.test.ts",
    into: [
      {
        file: "runtime.test.ts",
        about:
          "/** The game on the whole runtime: who comes in, and what they get of the city. What the owner does and says: `runtime-owner.test.ts`. */",
        takes: [
          {
            of: "the runtime",
            takes: [
              ["everybody gets the map", "who comes in later hears"],
              ["what does not stand there", "who comes in while nothing is gone"],
            ],
          },
        ],
      },
      {
        file: "runtime-owner.test.ts",
        about:
          "/** The game on the whole runtime: where who roams free comes in, what the owner does and says, and what a page may say. See `runtime.test.ts`. */",
        takes: [
          {
            of: "the runtime",
            takes: [
              "who roams free says where they come in",
              ["the owner is away for a moment", "the head stays small"],
            ],
          },
          "what a page says",
        ],
      },
    ],
  },
];
