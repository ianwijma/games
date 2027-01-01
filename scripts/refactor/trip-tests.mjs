// Cuts `play/trip.test.ts` in four, by what its tests are about: each `describe` goes to one file, word for word. Part X28 of the refactor of
// Crime or Die, after the review of #653. Run it once, and then the formatter on the four files:
//
//   node scripts/refactor/trip-tests.mjs
//
// What stood between the imports and the first test is `tripsOn` in `play/testtransit.ts` by then, under the same names. So each file begins
// with the ones that it uses, and takes the imports that it uses. It stops when a title is in no file or in two, and it counts the tests.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const PLAY = path.join(import.meta.dirname, "../../games/crime-or-die/src/play");
const FROM = "trip.test.ts";
/** The file, what it is about, and the titles of what goes there. */
const CUTS = [
  {
    to: "tripstation.test.ts",
    about:
      "From the street into a station, and on their feet in there: for two who travel over lines on paper, see `testtransit.ts`.",
    takes: [
      "from the street into a station",
      "the stations round somebody",
      "on their feet in a station",
    ],
  },
  {
    to: "tripsign.test.ts",
    about:
      "What the sign says where somebody waits: for two who travel over lines on paper, see `testtransit.ts`.",
    takes: ["the sign"],
  },
  {
    to: "tripride.test.ts",
    about:
      "Getting on and off, and a train that comes while they stand on its track: for two who travel over lines on paper, see `testtransit.ts`.",
    takes: [
      "what it says on the door, with and without a name on the front",
      "getting on and off",
      "before a train",
    ],
  },
  {
    to: "tripasks.test.ts",
    about:
      "What the map and the phone ask of a trip: for two who travel over lines on paper, see `testtransit.ts`.",
    takes: ["what the map and the phone ask"],
  },
];
/** What `tripsOn` gives. */
const HELPERS =
  "paper city rides pair streetAt transitOf labels signs act stationIn rideIn under walks wayIn bothIn".split(
    " ",
  );

const fail = (why) => {
  throw new Error(why);
};
const text = readFileSync(path.join(PLAY, FROM), "utf8");
const source = ts.createSourceFile(FROM, text, ts.ScriptTarget.ES2022, true);

/** All names that a piece of code uses, but not those behind a dot or before a colon. */
function namesIn(node, names = new Set()) {
  const own = node.parent;
  const isOther =
    (ts.isPropertyAccessExpression(own) && own.name === node) ||
    (ts.isPropertyAssignment(own) && own.name === node);
  if (ts.isIdentifier(node) && !isOther) names.add(node.text);
  ts.forEachChild(node, (child) => void namesIn(child, names));
  return names;
}
const countOf = (code) => code.match(/^\s*test\(/gm)?.length ?? 0;

const blocks = new Map();
for (const s of source.statements) {
  if (!ts.isExpressionStatement(s) || !ts.isCallExpression(s.expression)) continue;
  const [title] = s.expression.arguments;
  if (!ts.isStringLiteral(title) || blocks.has(title.text)) fail(`Twice: ${title.getText()}`);
  blocks.set(title.text, s);
}
const taken = CUTS.flatMap((cut) => cut.takes);
if (taken.length !== blocks.size || taken.some((title) => !blocks.has(title))) {
  fail(`These are not all: ${[...blocks.keys()].join(" | ")}`);
}

let many = 0;
for (const { to, about, takes } of CUTS) {
  const own = takes.map((title) => blocks.get(title));
  const names = new Set(own.flatMap((s) => [...namesIn(s)]));
  const imports = source.statements.filter(ts.isImportDeclaration).flatMap((s) => {
    const all = s.importClause.namedBindings.elements;
    const used = all.filter((one) => names.has(one.name.text)).map((one) => one.getText());
    const { text: from } = s.moduleSpecifier;
    if (from === "./testtransit") used.push("tripsOn", ...(names.has("Who") ? ["type Who"] : []));
    if (from === "./testtransit" && !used.includes("paperLines")) used.push("paperLines");
    const word = s.importClause.isTypeOnly ? "import type" : "import";
    return used.length > 0 ? [`${word} { ${used.join(", ")} } from "${from}";`] : [];
  });
  const helpers = HELPERS.filter((name) => names.has(name));
  const code = [
    `/** ${about} */`,
    imports.join("\n"),
    "",
    `const { ${helpers.join(", ")} } = tripsOn(paperLines());`,
    "",
    own.map((s) => s.getText()).join("\n\n"),
    "",
  ].join("\n");
  many += countOf(code);
  writeFileSync(path.join(PLAY, to), code);
}
if (many !== countOf(text)) fail(`There were ${countOf(text)} tests, and now ${many}`);
rmSync(path.join(PLAY, FROM));
console.log(`${many} tests in ${CUTS.length} files`);
