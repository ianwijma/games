// Part X13 of the refactor of Crime or Die: what everybody asks of the police and tells them was a few methods and lists of the town, and is a
// system now. This gives all of them the new name, and then the old ones can go:
//
//   town.policed()   ->  town.systems.desk.policed()     and forces, suspects, caught, yields, spikes
//   town.strips      ->  town.systems.desk.strips        and closed
//   page.strength    ->  page.systems.desk.strength      only of a page: `town.police.strength` stays
//
//   node scripts/refactor/desk-names.mjs          run it once, and then the formatter on what it names
//
// As `ships-names.mjs`: it asks TypeScript what stands before the dot, so only a town and a page count. `const { strips } = town` and a town that
// a test makes up it lists: those are by hand, and so are the classes that have them. It writes names and nothing else.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
const NAMES = new Set([
  ...["policed", "forces", "suspects", "caught", "yields", "spikes", "strips", "closed"],
  "strength",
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
  const says = (node, what) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    byHand.push(`${short}:${line + 1} ${what}`);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const { expression: before, name } = node;
      if (NAMES.has(name.text) && isTown(before)) edits.push(name.getStart());
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      if (NAMES.has(name) && isTown(node.parent)) says(node, `{ ${name} }`);
    }
    // By its name only: `vi.spyOn(town, "suspects")`, and a town of paper.
    if (ts.isStringLiteralLike(node) && NAMES.has(node.text)) says(node, node.getText());
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (edits.length === 0) continue;
  let text = readFileSync(fileName, "utf8");
  for (const at of edits.sort((a, b) => b - a)) {
    text = `${text.slice(0, at)}systems.desk.${text.slice(at)}`;
  }
  writeFileSync(fileName, text);
  count += edits.length;
  console.log(`${short}: ${edits.length}`);
}
console.log(`${count} names. By hand:\n  ${byHand.join("\n  ")}`);
