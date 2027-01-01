// Part Q7, the twelfth pull request: the kit of the scenes, the slowest test file on CI. For `../cut-by-subject.mjs`, that says what each word
// means. "the files" stays in `scenes.test.ts`: `LOOKS` of `scripts/tests-to-run.mjs` knows it by that name.
export default [
  {
    from: "src/scenes/scenes.test.ts",
    shared: {
      file: "testscenes.ts",
      about:
        "/** For the tests of the kit, `scenes*.test.ts`: the smallest scene that there is, and how to read what it kept. */",
      // Each test that wants another one takes a copy: `{ ...WALK, … }`.
      still: ["WALK"],
    },
    into: [
      {
        file: "scenes.test.ts",
        about: [
          "/**",
          " * The kit itself: a scene is the same twice, what differs is told, and only the door knows the game. What a page has of it, also when its",
          " * connection breaks: `scenes-page.test.ts`. That nothing that changes stays hidden: `scenes-fingerprint.test.ts`.",
          " */",
        ].join("\n"),
        takes: ["a scene", "a difference", "the files"],
      },
      {
        file: "scenes-page.test.ts",
        about:
          "/** The kit of the scenes: a connection that breaks, the weather of a page, and what the game works out for a city. See `scenes.test.ts`. */",
        takes: [
          "a connection that breaks",
          "the weather of a page",
          "the hour, the weather, the traffic and the people",
          "what the game works out for a city",
        ],
      },
      {
        file: "scenes-fingerprint.test.ts",
        about:
          "/** The kit of the scenes: nothing that changes in the town or on a page stays hidden from a fingerprint. See `scenes.test.ts`. */",
        takes: ["a fingerprint"],
      },
    ],
  },
];
