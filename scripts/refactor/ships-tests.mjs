// Some test files are about one feature and about something else. This takes the tests of that feature out of each, word for word, with what they
// use of the rest of their file. Part X07 made it for the ships, and here it does the buyers of part X31. Run it once, and then the formatter on
// all files that it names:
//
//   node scripts/refactor/ships-tests.mjs
//
// `takes` is the title of one `describe`, or those of all tests that go. What stands outside of the tests goes to whoever uses it, or to both:
// a helper of five lines is not worth a file that two features share. It stops when a title is not there exactly once, and it counts the tests
// before and after.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const PLAY = path.join(import.meta.dirname, "../../games/crime-or-die/src/play");
const CUTS = [
  {
    from: "town/shops.test.ts",
    to: "town/soldcars.test.ts",
    takes: [
      "a car is sold: everybody gets out of it first, and it brings what they said before",
      "they do not want it, or are busy with another one: then nobody gets out",
      "two of the same car in one step: the second brings less, and not on the same mat",
      "what is on a truck is sold, to the cent, and they keep the truck",
      "what is done is gone, and a press shakes who stands close to it",
    ],
    about: [
      "/**",
      " * A car or a load that is sold, on the town alone: who gets out first, and what becomes of it. The players and the buyers are made by hand, so",
      " * everything stands right before or right behind the point where it begins to count. On a guest's page: `page.test.ts`.",
      " */",
    ].join("\n"),
  },
  {
    from: "town/boats.test.ts",
    to: "town/boatpads.test.ts",
    takes: [
      "who buys boats lies along the pier, and stands three metres from its edge",
      "the edge is looked for along the whole of a usual boat, and without one nobody buys there",
    ],
    about: [
      "/**",
      " * Who buys boats, on the town alone: what of its piers, its water and its cranes counts for where they are. The sea is made by hand: see",
      " * `testsea.ts`. Along a quay on paper: `rules-docks.test.ts`.",
      " */",
    ].join("\n"),
  },
  {
    from: "visits.test.ts",
    to: "dealervisits.test.ts",
    takes: "who buys",
    about:
      "/** Straight to who buys stolen things, to try it: which one that is, and where exactly they come to stand. */",
  },
  {
    from: "../room/townpage.test.ts",
    to: "../room/soldpage.test.ts",
    takes: [
      "a car is sold on a page: it is told once, they get out of it, and nobody takes it a second time",
      "when a buyer is done the car is gone on a page, and so is the number that the page knew it by",
    ],
    about:
      "/** A car that is sold on a guest's page: the page tells it once, and what the buyer is done with is gone there by itself. */",
  },
];

/** The title of `test("…", …)` or `describe("…", …)` at the top of a file, or null. */
function titleOf(s) {
  if (!ts.isExpressionStatement(s) || !ts.isCallExpression(s.expression)) return null;
  const { expression: called, arguments: all } = s.expression;
  const isOne = ts.isIdentifier(called) && ["test", "describe"].includes(called.text);
  return isOne && ts.isStringLiteralLike(all[0]) ? all[0].text : null;
}
/** Every name in a piece of code, but for what stands behind a dot and for the keys of an object. */
function namesIn(node, found = new Set()) {
  if (ts.isIdentifier(node)) {
    const { parent } = node;
    const isBehind = ts.isPropertyAccessExpression(parent) && parent.name === node;
    const isKey = ts.isPropertyAssignment(parent) && parent.name === node;
    if (!isBehind && !isKey) found.add(node.text);
  }
  ts.forEachChild(node, (child) => void namesIn(child, found));
  return found;
}
const declared = (s) => {
  if (!ts.isVariableStatement(s)) return s.name ? [s.name.text] : [];
  const deep = (name) =>
    ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((e) => deep(e.name));
  return s.declarationList.declarations.flatMap((d) => deep(d.name));
};
const testsIn = (text) => text.match(/^ *test\(/gm)?.length ?? 0;

for (const { from, to, takes, about } of CUTS) {
  const [old, fresh] = [path.join(PLAY, from), path.join(PLAY, to)];
  if (existsSync(fresh)) throw new Error(`${to} is there already`);
  const text = readFileSync(old, "utf8");
  const source = ts.createSourceFile(from, text, ts.ScriptTarget.ES2022, true);
  const imports = source.statements.filter(ts.isImportDeclaration);
  const tests = source.statements.filter((s) => titleOf(s) !== null);
  const rest = source.statements.filter((s) => !imports.includes(s) && !tests.includes(s));
  const goes = [takes].flat().map((title) => {
    const [own, ...more] = tests.filter((s) => titleOf(s) === title);
    if (!own || more.length > 0) throw new Error(`${from} does not have this once: ${title}`);
    return own;
  });

  /** These tests with all that they need, in the order of the file. */
  const fileOf = (own, top) => {
    // What names nothing does something for the whole file.
    const kept = new Set([...own, ...rest.filter(ts.isExpressionStatement)]);
    for (const s of kept) {
      const names = namesIn(s);
      for (const r of rest) if (declared(r).some((n) => names.has(n))) kept.add(r);
    }
    const used = new Set([...kept].flatMap((s) => [...namesIn(s)]));
    const lines = imports.flatMap((i) => {
      const some = i.importClause.namedBindings.elements.filter((e) => used.has(e.name.text));
      if (some.length === 0) return [];
      const isType = i.importClause.isTypeOnly || some.every((e) => e.isTypeOnly);
      const list = some.map((e) => (isType ? e.name.text : e.getText()));
      return [
        `import ${isType ? "type " : ""}{ ${list.join(", ")} } from ${i.moduleSpecifier.getText()};`,
      ];
    });
    const body = source.statements.filter((s) => kept.has(s)).map((s) => s.getFullText());
    return `${top}\n${lines.join("\n")}${body.join("")}\n`;
  };
  const left = fileOf(
    tests.filter((s) => !goes.includes(s)),
    text.slice(0, source.statements[0].getStart()).trimEnd(),
  );
  const out = fileOf(goes, about);
  if (testsIn(left) + testsIn(out) !== testsIn(text)) throw new Error(`${from}: a test got lost`);
  writeFileSync(old, left);
  writeFileSync(fresh, out);
  console.log(`${from}: ${testsIn(left)} tests stay, ${testsIn(out)} go to ${to}`);
}
