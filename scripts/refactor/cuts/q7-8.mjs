// Part Q7, the eighth pull request: the three biggest tests of the police. For `../cut-by-subject.mjs`, that says what each word means. Each
// of them makes a city for each file, so they are in two and no more.
export default [
  {
    from: "src/play/policelists.test.ts",
    shared: {
      file: "testlists.ts",
      about:
        "/** For the tests of who of the police there is, `policelists*.test.ts`: a street with police who know nothing yet, and who of them is sent. */",
      make: "policeStreet",
      says: "/** A street for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["RED"],
    },
    into: [
      {
        file: "policelists.test.ts",
        about: [
          "/**",
          " * Who of the police there is, and what they drive: which car comes at which heat, how many of them and in which order, the army, and how much",
          " * of a blow each car feels. One look at a time, so it says exactly when something comes. Who has their turn first, what they forget, and whose",
          " * car it is: `policelists-look.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["which car comes", "the army"], "what they drive"],
      },
      {
        file: "policelists-look.test.ts",
        about: [
          "/**",
          " * One look of the police: who of them has their turn first, what they forget and when, who has somebody and who sees them, and whose car it",
          " * is. See `policelists.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["a look of the police", "whose car it is"]],
      },
    ],
  },
  {
    from: "src/play/patrolfoot.test.ts",
    shared: {
      file: "testafoot.ts",
      about:
        "/** For the tests of an officer on their feet, `patrolfoot*.test.ts`: officers out of their car, on a street on which nothing stands. */",
      make: "onTheirFeet",
      says: "/** A street for one test file: call it once, at the top. */",
      still: ["SPRINT", "TIRED", "JOG", "TROT", "STROLL"],
    },
    into: [
      {
        file: "patrolfoot.test.ts",
        about: [
          "/**",
          " * An officer on their feet, one look at a time: what they do first, whom they run after and how fast, where they look around, and how they get",
          " * back to their car. Each look is a tenth of a second, so somebody who runs is 76 centimetres further on. With guns, two of them, and past",
          " * what stands in between: `patrolfoot-guns.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["after somebody they see", "back to their car"]],
      },
      {
        file: "patrolfoot-guns.test.ts",
        about: [
          "/**",
          " * Officers on their feet from heat 3 on, when they shoot, two of them of whom only one can, and how they get past what stands in between. See",
          " * `patrolfoot.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["from heat 3 on", "what stands in between"]],
      },
    ],
  },
  {
    from: "src/features/police/rules-crimes.test.ts",
    shared: {
      file: "testcrimes.ts",
      about:
        "/** For the tests of what the police want somebody for, `rules-crimes*.test.ts`: who does something in front of an officer. */",
      make: "beforeTheirEyes",
      says: "/** A street for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["WEST"],
    },
    into: [
      {
        file: "rules-crimes.test.ts",
        about: [
          "/**",
          " * What the police want somebody for, one moment at a time: what counts as seen, and what makes it worse. Who calls them about it and how long",
          " * that takes, and who comes out of a station after somebody: `rules-crimes-calls.test.ts`. How it looks from the street is in `rules.test.ts`.",
          " */",
        ].join("\n"),
        takes: [
          ["what somebody does before their eyes", "how badly they want somebody"],
          ["what others can ask of the police", "their dice are a row of their own"],
        ],
      },
      {
        file: "rules-crimes-calls.test.ts",
        about: [
          "/**",
          " * Who calls the police about something and how long that takes, what they do after a hold-up, and who comes out of a station after somebody.",
          " * See `rules-crimes.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["who calls them", "out of a station"]],
      },
    ],
  },
];
