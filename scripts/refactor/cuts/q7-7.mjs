// Part Q7, the seventh pull request: what goes between a page and the owner's device, and a day tick by tick. For
// `../cut-by-subject.mjs`, that says what each word means. The cities in here are made by hand and cost next to nothing.
export default [
  {
    from: "src/room/pagehears.test.ts",
    shared: {
      file: "testpagehears.ts",
      about:
        "/** For the tests of what a page does with a message, `pagehears*.test.ts`: the page of somebody out at sea, that hears what the test says. */",
      make: "onPage",
      says: "/** A sea with a page on it for one test file: call it once, at the top. */",
      still: ["LINE"],
    },
    into: [
      {
        file: "pagehears.test.ts",
        about: [
          "/**",
          " * What a page does with a message of the owner's device, and in which order: what goes in as it is, the traffic, the people, and who is at",
          " * the wheel. Loose cars, and whose each is: `pagehears-cars.test.ts`. What it does not believe any more after a break in the connection or a",
          " * night: `pagehears-break.test.ts`. What it holds of single features is in `pagepieces.test.ts`, and what the owner's device says in",
          " * `gathers.test.ts`.",
          " *",
          " * It gives a page a message and looks at what is there then, and not at who took it in. So it stays as it is when that code moves.",
          " */",
        ].join("\n"),
        takes: [
          ["the order in which a page takes", "people on the street"],
          "beside somebody who drives",
        ],
      },
      {
        file: "pagehears-cars.test.ts",
        about:
          "/** What a page does with a message about loose cars, and how it knows whose each of them is. See `pagehears.test.ts`. */",
        takes: [["a loose car", "whose car it is"]],
      },
      {
        file: "pagehears-break.test.ts",
        about:
          "/** What a page does not believe any more: when the town counted further, after a break in the connection, and after a night. See `pagehears.test.ts`. */",
        takes: [["a town that counted further", "after a night"]],
      },
    ],
  },
  {
    from: "src/room/gathers.test.ts",
    shared: {
      file: "testgathers.ts",
      about:
        "/** For the tests of what the owner's device tells a player, `gathers*.test.ts`: things to put at sea, and what came along of them. */",
      still: ["flying"],
    },
    into: [
      {
        file: "gathers.test.ts",
        about: [
          "/**",
          " * What the owner's device tells one player of each thing that is there: from which distance, how many of them, in which order, and what it",
          " * says of one in the traffic, of somebody on the street and of a loose car. Everything stands where it just counts, and just does not. What",
          " * lies, burns and floats there, and what they heard of before: `gathers-lies.test.ts`. How often it comes along, and what did not fit:",
          " * `told.test.ts`.",
          " *",
          " * It looks at the message as a page reads it, and not at who puts it together. So it stays as it is when that code moves.",
          " */",
        ].join("\n"),
        takes: [["from which distance", "what is said of a loose car"]],
      },
      {
        file: "gathers-lies.test.ts",
        about:
          "/** What the owner's device tells one player of what lies, burns and floats there, of what they heard before, and of themselves. See `gathers.test.ts`. */",
        takes: [["what lies, burns and hangs there", "where somebody is, for all the others"]],
      },
    ],
  },
  {
    from: "src/room/pagepieces.test.ts",
    shared: {
      file: "testpagepieces.ts",
      about:
        "/** For the tests of what a page holds of single features, `pagepieces*.test.ts`: the page of somebody out at sea, that hears what the test says. */",
      make: "onPage",
      says: "/** A sea with a page on it for one test file: call it once, at the top. */",
    },
    into: [
      {
        file: "pagepieces.test.ts",
        about: [
          "/**",
          " * What a page holds of single features, between two messages of the owner's device: the helicopter, the cranes of the others, the job and the",
          " * casino. What lies on a deck, oil and loose piers, and a break in the connection: `pagepieces-sea.test.ts`. Every number stands where it just",
          " * counts, and just does not.",
          " *",
          " * It looks at what a page shows and sends, and not at who holds it. So it stays as it is when that code moves.",
          " */",
        ].join("\n"),
        takes: [["the helicopter", "what hangs on their hook"], "the job", "in a casino"],
      },
      {
        file: "pagepieces-sea.test.ts",
        about:
          "/** What a page holds of what is at sea: what lies on a deck, oil and loose piers, and all of it after a break in the connection. See `pagepieces.test.ts`. */",
        takes: [
          ["what lies on a deck", "loose parts of a pier"],
          "after a break in the connection",
        ],
      },
    ],
  },
  {
    from: "src/room/reports.test.ts",
    into: [
      {
        file: "reports.test.ts",
        about: [
          "/**",
          " * What somebody does on their own page, all the way to the owner's device: which report the page really sends, and with what the town",
          " * there does it over. Every number is another one, so two that change places on either side show. What comes of it after that:",
          " * `reports-after.test.ts`.",
          " *",
          " * Both are out at sea in a small city that was made by hand: `testreports.ts`. The page knows the cars and the people of a real message",
          " * from that town. What the town does in every other situation is in `hear.test.ts`.",
          " */",
        ].join("\n"),
        takes: ["a report"],
      },
      {
        file: "reports-after.test.ts",
        about:
          "/** What comes of a report of a page, where somebody is and what they drive, and a page after a night in another city. See `reports.test.ts`. */",
        takes: [["what comes of a report", "with Random, after a night"]],
      },
    ],
  },
  {
    from: "src/room/dayround.test.ts",
    into: [
      {
        file: "dayround.test.ts",
        about: [
          "/**",
          " * A day in a round, tick by tick: what the town hears before and after its step, who counts, and the bank and the shop of the safehouse. How a",
          " * day begins and ends, and the night in the same city or in another one: `dayround-night.test.ts`. The rules of a run: `run.test.ts`. With a",
          " * real city: `quota.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["the first tick", "the bank and the shop of the safehouse"], "who counts"],
      },
      {
        file: "dayround-night.test.ts",
        about:
          "/** How a day in a round begins and ends, tick by tick, and the night after it, in the same city or in another one. See `dayround.test.ts`. */",
        takes: ["a day begins", ["a day ends", "with Random, another city after a night"]],
      },
    ],
  },
];
