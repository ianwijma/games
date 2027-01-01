// Some test files are about one feature and about something else. This takes the tests of that feature out of each, word for word, with what they
// use of the rest of their file. Part X07 made it for the ships, and here it does the safehouses of part X25. Run it once, and then the formatter on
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
    from: "town/boats.test.ts",
    to: "town/hatches.test.ts",
    takes: [
      "the hatch to a safehouse lies where they step off, and is looked up once",
      "what stands there is in its way, as wide as it is and a bit more. A car is not",
      "a house is in its way, up to 0.6 metres from its walls",
      "a road is in its way, as far as it is wide",
    ],
    about: [
      "/**",
      " * The hatches of the safehouses, on the town alone: what of its houses, its streets and what stands there is in the way of one. The sea is made",
      " * by hand: see `testsea.ts`. Which boat and which spot it takes, on paper: `rules.test.ts`.",
      " */",
    ].join("\n"),
  },
  {
    from: "shore.test.ts",
    to: "ladder.test.ts",
    takes: "the door at the water",
    about: [
      "/**",
      " * From where somebody can use the door of a safehouse at the water, with its many conditions one at a time, and what that does to them. How",
      " * that plays from begin to end: `visit.test.ts`. With two at once: `player.test.ts`.",
      " */",
    ].join("\n"),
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
