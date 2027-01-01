// Part X18 of the refactor of Crime or Die: fire in a building, the firefighters, and trees and wrecks that burn were fields and methods of
// the town, and are one system now. Getters and thin methods kept the old names alive. This gives everybody the new ones, and then those can go:
//
//   town.spread   ->  town.systems.fire.spread
//   town.hoses    ->  town.systems.fire.hoses
//   town.fires    ->  town.systems.fire.all
//   town.kindle() ->  town.systems.fire.kindle(), and so for light, blaze, jetOf, spray and hosesFor
//
//   node scripts/refactor/fire-names.mjs           run it once, and then the formatter on what it names
//
// It asks TypeScript what stands before the dot, so only a town and a page count. `const { spread } = town`, a name between quotes as in
// `vi.spyOn(town, "spread")`, and a town that a test makes up it lists: those are by hand. It writes names and nothing else.
// The same as `ships-names.mjs` of part X07, and the names between quotes are new.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const NOW = new Map([
  ["spread", "systems.fire.spread"],
  ["hoses", "systems.fire.hoses"],
  ["fires", "systems.fire.all"],
  ...["kindle", "light", "blaze", "jetOf", "spray", "hosesFor"].map((n) => [
    n,
    `systems.fire.${n}`,
  ]),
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
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const { expression: before, name } = node;
      const now = NOW.get(name.text);
      if (now && isTown(before)) edits.push({ from: name.getStart(), to: name.end, now });
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      if (NOW.has(name) && isTown(node.parent)) byHand.push(`${short}:${lineOf(node)} { ${name} }`);
    }
    if (ts.isCallExpression(node)) {
      for (const [k, given] of node.arguments.entries()) {
        const before = node.arguments[k - 1];
        if (!before || !ts.isStringLiteral(given) || !NOW.has(given.text)) continue;
        if (isTown(before)) byHand.push(`${short}:${lineOf(given)} "${given.text}"`);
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
