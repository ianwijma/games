// Part X31 of the refactor of Crime or Die: who buys stolen things was a field of the town, with two methods of the town beside it, and is one of
// its systems now. The old names were left on the town. This gives everybody the new ones, and then those can go:
//
//   town.dealers                ->  town.systems.dealers
//   town.sell(…)                ->  town.systems.dealers.sell(…)       and so for `unloads`
//   vi.spyOn(town, "sell")      ->  vi.spyOn(town.systems.dealers, "sell")
//
//   node scripts/refactor/dealers-names.mjs        run it once, and then the formatter on what it names
//
// As `ships-names.mjs` it asks TypeScript what stands before the dot, so only a town and a page count: `dealers` of a player stays, and so does
// `sell` of a player. `trade` is two things now, `step` in the town and `follows` on a page, so that is by hand. So is `const { dealers } = town`:
// it lists those. It writes names and nothing else.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
/** What comes in before each of them. */
const NOW = new Map([
  ["dealers", "systems"],
  ["sell", "systems.dealers"],
  ["unloads", "systems.dealers"],
]);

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
/** A town, or a page. */
const isTown = (node) => {
  const type = checker.getNonNullableType(checker.getTypeAtLocation(node));
  return ["systems", "stands", "flow"].every((n) => checker.getPropertyOfType(type, n));
};

const byHand = [];
let count = 0;
for (const source of program.getSourceFiles()) {
  const { fileName } = source;
  if (!fileName.startsWith(path.join(GAME, "src"))) continue;
  const short = path.relative(GAME, fileName);
  const edits = [];
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const way = NOW.get(node.name.text);
      if (way && isTown(node.expression)) {
        edits.push({ at: node.name.getStart(), text: `${way}.` });
      }
    }
    if (ts.isCallExpression(node) && node.expression.getText().endsWith("spyOn")) {
      const [of, name] = node.arguments;
      const way = name && ts.isStringLiteral(name) && NOW.get(name.text);
      if (way && isTown(of)) edits.push({ at: of.end, text: `.${way}` });
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      const from = node.parent.parent;
      const isOurs = NOW.has(name) && ts.isVariableDeclaration(from) && from.initializer;
      if (isOurs && isTown(from.initializer)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        byHand.push(`${short}:${line + 1} { ${name} }`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (edits.length === 0) continue;
  let text = readFileSync(fileName, "utf8");
  for (const { at, text: more } of edits.sort((a, b) => b.at - a.at)) {
    text = text.slice(0, at) + more + text.slice(at);
  }
  writeFileSync(fileName, text);
  count += edits.length;
  console.log(`${short}: ${edits.length}`);
}
console.log(`${count} names. By hand:\n  ${byHand.join("\n  ") || "none"}`);
