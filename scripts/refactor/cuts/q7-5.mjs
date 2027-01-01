// Part Q7, the fifth pull request: getting in and out, on foot, people who are hit, trouble in a shop, and the dome. For
// `../cut-by-subject.mjs`, that says what each word means. The first three make a city for each file, so those are in two and no more.
export default [
  {
    from: "src/play/getin.test.ts",
    shared: {
      file: "testgetin.ts",
      about:
        "/** For the tests of getting in and out, `getin*.test.ts`: somebody in an empty street, with what they can get in beside them. */",
      make: "besideThem",
      says: "/** A street for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["REACH", "LEAPS"],
    },
    into: [
      {
        file: "getin.test.ts",
        about: [
          "/**",
          " * Getting in: what somebody could get into from where they stand, a loose car, a boat, a crane, and what is not loose yet. Everything stands",
          " * on a street, and the town only writes down what it is asked. The wheel, where they come out, and the one key: `getin-out.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["a loose car beside them", "a crane"]],
      },
      {
        file: "getin-out.test.ts",
        about: [
          "/**",
          " * Who gets the wheel, where somebody comes out of what they were in, and what the one key does first when there is more than one thing for",
          " * it. See `getin.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["the wheel", "the street stays empty"]],
      },
    ],
  },
  {
    from: "src/play/onfoot.test.ts",
    shared: {
      file: "testonfoot.ts",
      about:
        "/** For the tests of somebody on foot, `onfoot*.test.ts`: an empty street, where the test puts what stands in their way. */",
      make: "onFoot",
      says: "/** A street for one test file: call it once, at the top. `start` puts it back for each test. */",
      still: ["HANDS"],
    },
    into: [
      {
        file: "onfoot.test.ts",
        about: [
          "/**",
          " * One step on foot: how fast, which way, and what stops them, in the open and in the water. Everything here is made up and stands on an",
          " * empty floor. Who drives into them, and in a shop: `onfoot-pushed.test.ts`. Real streets, houses and stairs: `world.test.ts`,",
          " * `height.test.ts` and `shore.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["which way they want", "every box that they can stand against"]],
      },
      {
        file: "onfoot-pushed.test.ts",
        about:
          "/** Who drives into somebody on foot, and how they walk in a shop. See `onfoot.test.ts`. */",
        takes: [["who drives into them", "in a shop"]],
      },
    ],
  },
  {
    from: "src/traffic/hurt.test.ts",
    shared: {
      file: "testhurt.ts",
      about:
        "/** For the tests of people who are hit, `hurt*.test.ts`: a street with nobody on it, and somebody of every temper. */",
      make: "hurtStreet",
      says: "/** A street for one test file: call it once, at the top. */",
    },
    into: [
      {
        file: "hurt.test.ts",
        about: [
          "/**",
          " * What people on the street do when somebody hurts or scares them, step by step, as it was on the day somebody stored it. Each story puts",
          " * them where something only just counts and where it just does not: the hardest push that is no hit, the last metre from which they run.",
          " * All sorts of them together, and a car that comes at them: `hurt-together.test.ts`. `hurt.json` is for both.",
          " *",
          " * `people.test.ts` says what has to be true of it. Red here means that the same blow gives another evening.",
          " */",
        ].join("\n"),
        takes: [["somebody is hit", "only just"]],
      },
      {
        file: "hurt-together.test.ts",
        about:
          "/** All sorts of people together when something happens, and a car that comes at them. See `hurt.test.ts`. */",
        takes: [["all sorts of people together", "a car comes at them"]],
      },
    ],
  },
  {
    from: "src/shops/trouble.test.ts",
    shared: {
      file: "testtrouble.ts",
      about:
        "/** For the tests of trouble in a shop, `trouble*.test.ts`: one customer or guard on a spot, and a look for every temper. */",
      make: "tempers",
      says: "/** Somebody of every temper, looked up once for each test file. */",
      still: ["A", "B"],
    },
    into: [
      {
        file: "trouble.test.ts",
        about: [
          "/**",
          " * Who notices something bad in a shop, and what each of them does then: run, keep still, look, come and see, or fight back, and with what",
          " * (decisions 560 to 563). On paper: see `testinside.ts`. As time goes on, and who goes after somebody: `trouble-after.test.ts`. In the shops",
          " * of a real city: `nerves.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["who notices it", "who was hit themselves"]],
      },
      {
        file: "trouble-after.test.ts",
        about:
          "/** Trouble in a shop as time goes on: who goes to have a look, and who goes after somebody. See `trouble.test.ts`. */",
        takes: [["as time goes on", "who goes after somebody"]],
      },
    ],
  },
  {
    from: "src/shops/violence.test.ts",
    into: [
      {
        file: "violence.test.ts",
        about: [
          "/**",
          " * What a blow, a bang or a gun does to who is in a shop: who goes down and gets up again, who hears it, who goes out of which door, and",
          " * whose hands go up. On paper: see `testinside.ts`. Those who go after somebody, officers in a station and the guards of a hospital:",
          " * `violence-law.test.ts`. What somebody does who notices something is in `trouble.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["who goes down", "a hold-up"]],
      },
      {
        file: "violence-law.test.ts",
        about:
          "/** What officers in a station and the guards of a hospital do about violence. See `violence.test.ts`. */",
        takes: [["officers in a station", "the guards of a hospital"]],
      },
    ],
  },
  {
    from: "src/casino/dome.test.ts",
    shared: {
      file: "testdome.ts",
      about:
        "/** For the tests of three dice under a dome, `dome*.test.ts`: a table with people at it. */",
    },
    into: [
      {
        file: "dome.test.ts",
        about: [
          "/**",
          " * Three dice under a dome for real money: that it is fair, that nobody sees too much, and that no dollar is lost. Here the dome itself and",
          " * Open up. Streak and Liar: `dome-ways.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["the dome", "open up"]],
      },
      {
        file: "dome-ways.test.ts",
        about:
          "/** The two other ways to play with three dice under a dome: Streak and Liar. See `dome.test.ts`. */",
        takes: [["streak", "liar"]],
      },
    ],
  },
];
