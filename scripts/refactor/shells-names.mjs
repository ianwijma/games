// Part X19 of the refactor of Crime or Die: what flies and explodes is a system of the town. Two old names were kept alive on the town. This
// gives everybody the new ones, and then the old ones can go:
//
//   town.shells       ->  town.systems.shells
//   town.launch(…)    ->  town.systems.shells.shoots(…)
//
//   node scripts/refactor/shells-names.mjs       run it once, and then the formatter on what it names
//
// It asks TypeScript what stands before the dot, so only a town and a page count, and never `rafts.launch(…)`. `const { shells } = town` and a
// spy on one of the names it lists: those are by hand. It does not see a town that a test makes up, nor a name in a text: only running those
// tests does. It writes names and nothing else. The same as `finds-names.mjs`.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const NAMES = new Map([
  ["shells", "systems.shells"],
  ["launch", "systems.shells.shoots"],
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
  // The old names themselves.
  if (short === "src/play/town.ts") continue;
  const spots = [];
  const says = (node, what) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    byHand.push(`${short}:${line + 1} ${what}`);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && NAMES.has(node.name.text)) {
      if (isTown(node.expression)) spots.push(node.name);
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const from = node.parent.parent;
      const name = (node.propertyName ?? node.name).getText();
      const given = ts.isVariableDeclaration(from) ? (from.initializer ?? from) : from;
      if (NAMES.has(name) && isTown(given)) says(node, `{ ${name} }`);
    }
    // A spy on a name of the town, or a fake in its place.
    if (ts.isCallExpression(node) && node.arguments.length > 1) {
      const [of, name] = node.arguments;
      if (ts.isStringLiteral(name) && NAMES.has(name.text) && isTown(of)) {
        says(node, `"${name.text}"`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (spots.length === 0) continue;
  let text = readFileSync(fileName, "utf8");
  for (const spot of spots.sort((a, b) => b.getStart() - a.getStart())) {
    text = text.slice(0, spot.getStart()) + NAMES.get(spot.text) + text.slice(spot.end);
  }
  writeFileSync(fileName, text);
  count += spots.length;
  console.log(`${short}: ${spots.length}`);
}
console.log(`${count} names. By hand:\n  ${byHand.join("\n  ")}`);
