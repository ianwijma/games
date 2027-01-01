// Part X07 of the refactor of Crime or Die: the ships, their sailors and how one is lost were three fields of the town, and are one system now.
// Three getters kept the old names alive. This gives everybody the new ones, and then the getters can go:
//
//   town.ships   ->  town.systems.ships
//   town.crews   ->  town.systems.ships.crews
//   town.spills  ->  town.systems.ships.spills
//
//   node scripts/refactor/ships-names.mjs          run it once, and then the formatter on what it names
//
// It asks TypeScript what stands before the dot, so only a town and a page count. `const { ships } = town` and a town that a test makes up it
// lists: those are by hand. It writes names and nothing else.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const NOW = new Map([
  ["ships", "systems.ships"],
  ["crews", "systems.ships.crews"],
  ["spills", "systems.ships.spills"],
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
      const { expression: before, name } = node;
      const now = NOW.get(name.text);
      if (now && isTown(before)) edits.push({ from: name.getStart(), to: name.end, now });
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
  for (const { from, to, now } of edits.sort((a, b) => b.from - a.from)) {
    text = text.slice(0, from) + now + text.slice(to);
  }
  writeFileSync(fileName, text);
  count += edits.length;
  console.log(`${short}: ${edits.length}`);
}
console.log(`${count} names. By hand:\n  ${byHand.join("\n  ")}`);
