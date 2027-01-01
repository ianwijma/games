// Part X10 of the refactor of Crime or Die: how a loose boat sails, drifts and goes down was a method of the town, and is one of a system now.
// The old names were left on the town. This gives everybody the new ones, and then those can go:
//
//   town.sails(…)               ->  town.systems.boats.sails(…)       and so for `drifts`, `goesUnder`, `moored` and `sailed`
//   vi.spyOn(town, "sails")     ->  vi.spyOn(town.systems.boats, "sails")
//
//   node scripts/refactor/boats-names.mjs          run it once, and then the formatter on what it names
//
// As `ships-names.mjs` it asks TypeScript what stands before the dot, so only a town and a page count: `stands.moored`, the boats at the piers,
// is another one. `moors` and `slips` stay on the town. `const { moored } = town` it lists: those are by hand. It writes names and nothing else.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const NAMES = new Set(["sails", "drifts", "goesUnder", "moored", "sailed"]);
const OWN = "systems.boats";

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
  /** Where `systems.boats` comes in. */
  const edits = [];
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && NAMES.has(node.name.text)) {
      if (isTown(node.expression)) edits.push({ at: node.name.getStart(), text: `${OWN}.` });
    }
    if (ts.isCallExpression(node) && node.expression.getText().endsWith("spyOn")) {
      const [of, name] = node.arguments;
      const isOurs = name && ts.isStringLiteral(name) && NAMES.has(name.text);
      if (isOurs && isTown(of)) edits.push({ at: of.end, text: `.${OWN}` });
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      const from = node.parent.parent;
      const isOurs = NAMES.has(name) && ts.isVariableDeclaration(from) && from.initializer;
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
