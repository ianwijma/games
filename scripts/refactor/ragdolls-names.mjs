// Part X21 of the refactor of Crime or Die: the ragdolls were a field of the town, and are a system now. A getter kept the old name alive. This
// gives everybody the new one, and then the getter can go:
//
//   town.dolls   ->  town.systems.ragdolls
//
//   node scripts/refactor/ragdolls-names.mjs       run it once, and then the formatter on what it names
//
// It asks TypeScript what stands before the dot, so only a town and a page count. `const { dolls } = town` and a town that a test makes up it
// lists: those are by hand. It writes names and nothing else. The same as `ships-names.mjs`, with another name.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const [WAS, NOW] = ["dolls", "systems.ragdolls"];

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
  const spots = [];
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && node.name.text === WAS && isTown(node.expression)) {
      spots.push(node.name);
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const from = node.parent.parent;
      const isOurs = (node.propertyName ?? node.name).getText() === WAS;
      if (
        isOurs &&
        ts.isVariableDeclaration(from) &&
        from.initializer &&
        isTown(from.initializer)
      ) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        byHand.push(`${short}:${line + 1} { ${WAS} }`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (spots.length === 0) continue;
  let text = readFileSync(fileName, "utf8");
  for (const spot of spots.reverse()) {
    text = text.slice(0, spot.getStart()) + NOW + text.slice(spot.end);
  }
  writeFileSync(fileName, text);
  count += spots.length;
  console.log(`${short}: ${spots.length}`);
}
console.log(`${count} names. By hand:\n  ${byHand.join("\n  ")}`);
