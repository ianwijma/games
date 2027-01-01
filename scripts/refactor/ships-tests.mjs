// Two test files are about one feature and about something else. This takes the tests of that feature out of each, word for word, with what they
// use of the rest of their file. Part X07 made it for the ships, and here it does the boats of part X10. Run it once, and then the formatter on
// the four files:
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
    from: "wheel.test.ts",
    to: "boatwheel.test.ts",
    takes: "at the wheel of a boat",
    about: [
      "/**",
      " * At the wheel of a boat: what whoever sails it does to it, and what that does to them. The town only writes down here what it is asked. In",
      " * which order, and for two players: `helm.test.ts`. How a boat sails: `rules.test.ts`.",
      " */",
    ].join("\n"),
  },
  {
    from: "town/boats.test.ts",
    to: "town/looseboats.test.ts",
    takes: [
      "a wreck that is gone is taken away, with a splash where it was",
      "the water puts its fire out once, and no other one",
      "one that is tied up stays where it is, whatever comes by",
      "without a rope it goes with the wind behind houses, and at anchor it stays close to that",
      "then the shore, what sails its round and every raft push it, in that order",
      "other loose boats give way like two hulls do, and one that is tied up does not",
      "one that hangs on a hook, and a wreck that goes down itself, push nobody",
      "the boats that still lie at a pier are walls, when they are about as high",
      "whoever ties a boat up has that one, and only who had it lets go of it",
      "a second boat does not let go of the first, and one that two of them tied up is of both",
      "one step on the water, as whoever steers it wants and with its nitro",
      "a rope does not stop one that sails, and stays on it",
      "a wave takes a boat along only when somebody holds the wheel",
      "nobody at the wheel and a container ship break no pier. All others do that before they move",
      "one that goes over backwards has a dent of fourteen, and whoever is in it shouts",
      "a boat on its round that feels a bump comes off it, unless it is much bigger. The bump itself comes later",
      "the hardest of the shore, of what sails there and of every raft is what counts",
      "a hard one hurts the boat and shakes who steers it, and above seven something breaks",
      "a ship that hits something can lose its load. And what others hit does not end it for them",
      "whoever is thrown off by the crash feels nothing of the bump after it",
      "back on the water after a jump it shakes, by how hard that was",
    ],
    about: [
      "/**",
      " * Loose boats, on the town alone: a wreck that goes down, one that lies still in the wind, who tied which one up, and one that sails and runs",
      " * into things. The sea is made by hand: see `testsea.ts`. How a boat moves by itself is in `drive/boat.test.ts` and `play/afloat.test.ts`:",
      " * here the same is done to a copy, and the town has to come to the same.",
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
