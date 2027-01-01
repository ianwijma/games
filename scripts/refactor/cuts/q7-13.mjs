// Part Q7, the thirteenth pull request: the safehouses, a file of over a minute on CI. For `../cut-by-subject.mjs`, that says what each word
// means. Nothing is shared: one piece plays in the usual city, and of that the other one only takes the list of its safehouses.
export default [
  {
    from: "src/play/den.test.ts",
    every: ["asksSide(garageOnRight)"],
    into: [
      {
        file: "den.test.ts",
        about: [
          "/**",
          " * Safehouses you walk into: see docs/crime-or-die/safehouses.md. Here what you can do in one, and the night in there. How they are laid out,",
          " * in this city and in others: `den-plan.test.ts`.",
          " */",
        ].join("\n"),
        takes: ["walking in", "a night in there"],
      },
      {
        file: "den-plan.test.ts",
        about:
          "/** How safehouses are laid out, in the usual city and in others: their doors, their floor and the side of their cars. See `den.test.ts`. */",
        takes: ["the safehouses"],
      },
    ],
  },
];
