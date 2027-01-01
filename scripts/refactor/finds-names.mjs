// Part X33 of the refactor of Crime or Die: what lies on the street was a field of the town, with four methods beside it, and is a system
// now. The old names were kept alive on the town. This gives everybody the new ones, and then the old ones can go:
//
//   town.supplies      ->  town.systems.finds
//   town.leaveBag(…)   ->  town.systems.finds.leaveBag(…)
//   town.grab(…)       ->  town.systems.finds.picksUp(…)
//   town.rob(…)        ->  town.systems.finds.rob(…)
//   town.bags          ->  town.systems.finds.marks
//
//   node scripts/refactor/finds-names.mjs       run it once, and then the formatter on what it names
//
// It asks TypeScript what stands before the dot, so only a town and a page count. `const { supplies } = town` and a spy on one of the names it
// lists: those are by hand. It does not see a town that a test makes up, nor a name in a text, as `"town.bags"`: only running those tests does.
// It leaves the scenes alone: the base has to play them too, and its town has only the old names. By hand they ask the door.
// It writes names and nothing else. The same as `ragdolls-names.mjs`, with more than one name.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const NAMES = new Map([
  ["supplies", "systems.finds"],
  ["leaveBag", "systems.finds.leaveBag"],
  ["grab", "systems.finds.picksUp"],
  ["rob", "systems.finds.rob"],
  ["bags", "systems.finds.marks"],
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
  const isScene = short.startsWith("src/scenes/") && short !== "src/scenes/door.ts";
  // The old names themselves.
  if (isScene || short === "src/play/town.ts") continue;
  const spots = [];
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && NAMES.has(node.name.text)) {
      if (isTown(node.expression)) spots.push(node.name);
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const from = node.parent.parent;
      const name = (node.propertyName ?? node.name).getText();
      const given = ts.isVariableDeclaration(from) ? (from.initializer ?? from) : from;
      if (NAMES.has(name) && isTown(given)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        byHand.push(`${short}:${line + 1} { ${name} }`);
      }
    }
    // A spy on a name of the town.
    if (ts.isCallExpression(node) && node.arguments.length > 1) {
      const [of, name] = node.arguments;
      if (ts.isStringLiteral(name) && NAMES.has(name.text) && isTown(of)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        byHand.push(`${short}:${line + 1} "${name.text}"`);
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
