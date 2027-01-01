// Part Q7, the fourth pull request: casinos, boat races, callers, ships and their crew, what lies on the street, and rafts. For
// `../cut-by-subject.mjs`, that says what each word means. All of these run on paper, without a city.
export default [
  {
    from: "src/features/casino/rules.test.ts",
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * Who plays at which table of a casino, on paper: which way it is played there, whose dice, and who sits down. Who gets what:",
          " * `rules-money.test.ts`. Behind the dealer, who is thrown out, and a machine that breaks: `rules-dealer.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["every kind of house", "sitting down"]],
      },
      {
        file: "rules-money.test.ts",
        about:
          "/** Money at the tables of a casino: what somebody pays and gets, and a bet that comes too late. See `rules.test.ts`. */",
        takes: [["money", "a bet that comes too late"]],
      },
      {
        file: "rules-dealer.test.ts",
        about:
          "/** Behind the dealer of a casino, whoever is thrown out, and a machine that breaks. See `rules.test.ts`. */",
        takes: [["behind the dealer", "a machine that breaks"]],
      },
    ],
  },
  {
    from: "src/features/races/rules.test.ts",
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * Every rule of a boat race, right at its edge, on a sea of paper: see `testrace.ts`. Who begins one, where the boats line up, and the way",
          " * round. How it ends, and the boats of the game: `rules-end.test.ts`. How it is to sail one in a real city is in `sailing.test.ts`.",
          " * `rules.json` has how the boats of the game sail: when that is another game, a line in there is another one.",
          " */",
        ].join("\n"),
        takes: [["who can begin one", "somebody is not in it any more"]],
      },
      {
        file: "rules-end.test.ts",
        about:
          "/** How a boat race ends, against the clock, at the end of the day, and how the boats of the game sail. See `rules.test.ts`. */",
        takes: [["the end", "the boats of the game"]],
      },
    ],
  },
  {
    from: "src/features/callers/rules.test.ts",
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * Who walks between the street and the shops, on paper: who runs out when something happens in there, who of them calls the police, and what",
          " * every page remembers of a shop. Everybody stands right before or right behind the point where it begins to count. Who goes in, and who comes",
          " * out of a shop that nobody looks into: `rules-visit.test.ts`. In a real street, with the pages of two players: `panic.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["somebody goes out of a door", "a look round"]],
      },
      {
        file: "rules-visit.test.ts",
        about:
          "/** Who goes into a shop and when, and who comes out of one that nobody looks into. See `rules.test.ts`. */",
        takes: [["somebody goes in", "somebody comes out of a shop"]],
      },
    ],
  },
  {
    from: "src/features/ships/rules.test.ts",
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * The decks of ships and ferries, on paper: which ones are there, a ferry on its timetable and one that somebody took, and how somebody gets",
          " * on board. See `testships.ts`. What goes along with a deck, and a ship on its round: `rules-round.test.ts`. In a real city:",
          " * `sailing.test.ts`, and in `play/` `decks.test.ts` and `ferrytaken.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["which decks there are", "how somebody gets on board"]],
      },
      {
        file: "rules-round.test.ts",
        about:
          "/** What goes along with a deck, and how a ship goes on its round, comes off it and goes back. See `rules.test.ts`. */",
        takes: [["what goes along with a deck", "the hardest bump"]],
      },
    ],
  },
  {
    from: "src/features/ships/rules-crew.test.ts",
    into: [
      {
        file: "rules-crew.test.ts",
        about: [
          "/**",
          " * The crew of a container ship, on paper: who comes on deck and where, and what each of them does when somebody is on board. See",
          " * `testships.ts`. Those without a gun, and how they get off a ship that burns: `rules-crew-off.test.ts`. In a real city: `crew.test.ts`, and",
          " * for two players `crew-together.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["who comes on deck", "when somebody is on board"]],
      },
      {
        file: "rules-crew-off.test.ts",
        about:
          "/** The crew of a container ship without a gun, and how they get off a ship that burns. See `rules-crew.test.ts`. */",
        takes: [["those without a gun", "off a ship that burns"]],
      },
    ],
  },
  {
    from: "src/features/finds/rules.test.ts",
    shared: {
      file: "testfinds.ts",
      about:
        "/** For the tests of what lies on the street, `rules*.test.ts`: a town of paper with nothing in it but players and a pavement. */",
    },
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * What lies on the street and the bags with cash, on paper: a town with nothing in it but players and a pavement, so somebody can stand",
          " * exactly where it just counts. What is paid goes through the real `earn`. What the city itself puts down: `rules-city.test.ts`. What the",
          " * dice choose is in `play/weapons.test.ts`, and two players with a bag in a real city are in `bags.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["what somebody drops", "picking up a bag"]],
      },
      {
        file: "rules-city.test.ts",
        about: "/** What the city itself puts down on the street. See `rules.test.ts`. */",
        takes: ["what the city puts down"],
      },
    ],
  },
  {
    from: "src/features/rafts/rules.test.ts",
    into: [
      {
        file: "rules.test.ts",
        about: [
          "/**",
          " * Piers that break and float away, on the town alone: what goes along with a piece, and what stays. The sea is made by hand: see",
          " * `play/town/testsea.ts`. What lies on a part that floats, and which pieces a boat goes through: `rules-floats.test.ts`. How a pier is cut",
          " * and what hangs on what is in `traffic/planks.test.ts`, and how one floats in `rules-raft.test.ts`.",
          " */",
        ].join("\n"),
        takes: [["a hatch and the foot", "with too many of them"]],
      },
      {
        file: "rules-floats.test.ts",
        about:
          "/** A part of a pier that floats and what lies on it, and a boat that goes through a pier. See `rules.test.ts`. */",
        takes: [["each takes along what lies on it", "which way the pier of these tests runs"]],
      },
    ],
  },
];
