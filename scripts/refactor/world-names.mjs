// Part X7 of the refactor of Crime or Die: `World` kept one line for everything that its parts do, so that nobody had to change when those were
// cut out. This gives everybody the part itself, for the names that no test and no page of a friend makes up. Then those lines can go:
//
//   me.visitBoat(k)   ->  visitBoat(me, k)         with its import, for who is put somewhere to try it
//   me.rises()        ->  me.transit.rises()
//
// **All other names of a deck and of public transport stay on `World`.** Tests put something in their place by a name in a text, or write them with
// `Object.assign(me, { stood: null })`. Nobody sees that such a name has moved: then there is a loose field on a player, and the test goes on.
//
//   node scripts/refactor/world-names.mjs       run it once, and then the formatter on what it names
//
// It asks TypeScript what stands before the dot, so only somebody who plays counts. What it lists is by hand: `const { rises } = me`, a spy
// on one of the names, and one behind a `?.`.
// It leaves the scenes alone, but for their door: the base has to play them too. It writes names and nothing else. The same as `finds-names.mjs`.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const PARTS = new Map([["rises", "transit"]]);
const VISITS = "src/play/world/visits.ts";
const CALLS = new Set(["visitAirport", "visitBoat", "visitHighway", "visitMarina", "visitStop"]);
const isOld = (name) => PARTS.has(name) || CALLS.has(name);

const config = ts.getParsedCommandLineOfConfigFile(
  path.join(GAME, "tsconfig.json"),
  {},
  {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n"));
    },
  },
);
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();
/** Somebody who plays: a `World`, or `this` in there. */
const isPlayer = (node) => {
  const type = checker.getNonNullableType(checker.getTypeAtLocation(node));
  return ["hero", "deck", "transit"].every((n) => checker.getPropertyOfType(type, n));
};

const byHand = [];
let count = 0;
for (const source of program.getSourceFiles()) {
  const { fileName } = source;
  if (!fileName.startsWith(path.join(GAME, "src"))) continue;
  const short = path.relative(GAME, fileName);
  if (short.startsWith("src/scenes/") && short !== "src/scenes/door.ts") continue;
  /** What goes out, and what comes there. */
  const edits = [];
  const needs = new Set();
  const say = (node, what) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    byHand.push(`${short}:${line + 1} ${what}`);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && isOld(node.name.text)) {
      const { name, expression, parent } = node;
      // `me?.visitBoat(k)` does nothing without a player, and `visitBoat(me, k)` would.
      if (isPlayer(expression) && (node.questionDotToken || parent.questionDotToken)) {
        say(node, `?.${name.text}`);
      } else if (isPlayer(expression)) {
        if (PARTS.has(name.text)) {
          const at = name.getStart();
          edits.push({ at, end: at, text: `${PARTS.get(name.text)}.` });
        } else if (ts.isCallExpression(parent) && parent.expression === node) {
          const before = parent.arguments.length > 0 ? ", " : "";
          const open = parent.arguments.pos;
          const text = `${name.text}(${expression.getText()}${before}`;
          edits.push({ at: node.getStart(), end: open, text });
          needs.add(name.text);
        } else say(node, name.text);
      }
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const from = node.parent.parent;
      const name = (node.propertyName ?? node.name).getText();
      const given = ts.isVariableDeclaration(from) ? (from.initializer ?? from) : from;
      if (isOld(name) && isPlayer(given)) say(node, `{ ${name} }`);
    }
    // A spy on one of them.
    if (ts.isCallExpression(node) && node.arguments.length > 1) {
      const [of, name] = node.arguments;
      if (ts.isStringLiteral(name) && isOld(name.text) && isPlayer(of)) say(node, `"${name.text}"`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (edits.length === 0) continue;
  if (needs.size > 0 && short !== VISITS) {
    const to = path.relative(path.dirname(short), VISITS.replace(/\.ts$/, ""));
    const from = to.startsWith(".") ? to : `./${to}`;
    const last = source.statements.filter((one) => ts.isImportDeclaration(one)).at(-1);
    const text = `\nimport { ${[...needs].sort().join(", ")} } from "${from}";`;
    edits.push({ at: last.end, end: last.end, text });
  }
  let text = readFileSync(fileName, "utf8");
  for (const { at, end, text: now } of edits.sort((a, b) => b.at - a.at)) {
    text = text.slice(0, at) + now + text.slice(end);
  }
  writeFileSync(fileName, text);
  count += edits.length;
  console.log(`${short}: ${edits.length}`);
}
console.log(`${count} places. By hand:\n  ${byHand.join("\n  ")}`);
