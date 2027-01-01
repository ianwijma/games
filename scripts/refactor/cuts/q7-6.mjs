// Part Q7, the sixth pull request: the marks on the maps, the jobs on the screen, and where the jobs of a hit list are. For
// `../cut-by-subject.mjs`, that says what each word means.
export default [
  {
    from: "src/designer/marks.test.tsx",
    shared: {
      file: "testmarks.ts",
      about:
        "/** For the tests of what the maps point out, `marks*.test.tsx`: a made-up city where everything stands at a round number of metres. */",
      still: [
        ...["BUYER", "HOME", "SAIL", "FOAM", "VAULT", "SACK", "TODO", "AIM", "WAY"],
        ...["LAW", "ARMY", "SPIKES", "SHUT", "HELP", "LINE", "BUOY", "RIVAL", "WHITE", "HULL"],
        ...["PRICE", "ME"],
      ],
      make: "marked",
      says: "/** What lies there, new for each test file: call it once, at the top. */",
    },
    into: [
      {
        file: "marks.test.tsx",
        about: [
          "/**",
          " * What the small map points out: which marks, where, in which colour, and in which order. The last one lies on top. It is drawn as in the",
          " * game, in a made-up city where everything stands at a round number of metres from whoever plays. The big map: `marks-big.test.tsx`.",
          " *",
          " * **The two maps differ on purpose,** and each difference has a line in one of these. What a mark looks like is in `draw/maps.test.ts`.",
          " */",
        ].join("\n"),
        takes: ["the small map"],
      },
      {
        file: "marks-big.test.tsx",
        about:
          "/** What the big map points out: which marks, where, in which colour, and in which order. See `marks.test.tsx`. */",
        takes: ["the big map"],
      },
    ],
  },
  {
    from: "src/features/jobs/screen.test.tsx",
    shared: {
      file: "testdeck.ts",
      about:
        "/** For the tests of the jobs on the screen, `screen*.test.tsx`: a job, a board, a round and a page that are made by hand. */",
      still: ["PENNY", "NO_CALL"],
      make: "deck",
      says: "/** What somebody can ask for there, new for each test file: call it once, at the top. */",
    },
    into: [
      {
        file: "screen.test.tsx",
        about: [
          "/**",
          " * The jobs of the group on the screen, word by word: what somebody says about theirs, the line at the top, and how it went. What each job",
          " * says at every step of it is stored in `screen.json`. The app, and where a job begins: `screen-app.test.tsx`. The rules behind it are in",
          " * `cards.test.ts` and `rules.test.ts`, and where all this stands on the screen in `room/board.test.tsx`.",
          " */",
        ].join("\n"),
        takes: [["%s", "passed, or not"]],
      },
      {
        file: "screen-app.test.tsx",
        about:
          "/** The app of the jobs of the group, and the place where a job begins, word by word. See `screen.test.tsx`. */",
        takes: [["the app", "where a job begins"]],
      },
    ],
  },
  {
    from: "src/features/hitlist/host.test.ts",
    shared: {
      file: "testhits.ts",
      about:
        "/** For the tests of a hit list, `host*.test.ts`: dice that throw what the test says, a job made by hand, and where somebody stands. */",
      twice: ["SETTINGS"],
    },
    into: [
      {
        file: "host.test.ts",
        about: [
          "/**",
          " * Where the jobs of a hit list are. All of it in a real city, with the town and the shops of the game: that city is made once, and a list",
          " * takes milliseconds. Where something has to count exactly, a test says which houses, piers or roads there are, and every rule stays that of",
          " * the game. From one door to another one and over the water, and what became of a job: `host-ways.test.ts`. A round around it:",
          " * `round.test.ts`. The long way, with two pages: `room/workday.test.ts`.",
          " *",
          " * `host.json` has where the jobs are for a row of dice. Another map gives other ones: then look whether they still make sense.",
          " */",
        ].join("\n"),
        takes: [
          ["where a job is", "a shop to hold up"],
          ["what there is to know about somebody", "a car that somebody drove away"],
        ],
      },
      {
        file: "host-ways.test.ts",
        about:
          "/** The jobs of a hit list from one door to another one and over the water, and what became of each kind. See `host.test.ts`. */",
        takes: [["from one door to another one", "what became of it"]],
      },
    ],
  },
];
