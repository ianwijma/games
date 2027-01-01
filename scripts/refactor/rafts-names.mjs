// Part X11 of the refactor of Crime or Die: the rafts were a field of the town and six of its methods, and are a system now. This gives the
// tests the new names: `town.rafts` is `town.systems.rafts`, and `town.splinter(…)` is `town.systems.rafts.splinter(…)`. Run it once, after
// the code of the game has changed:
//
//   node scripts/refactor/rafts-names.mjs
//
// It asks TypeScript what stands before the dot, so only a town and a page count, and nothing else that has `rafts`. It only changes names in
// tests and their helpers, and never what a test expects. What it cannot do by itself it lists: `const { rafts } = town`, and a town that a
// test makes up. Those are by hand.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const GAME = path.join(import.meta.dirname, "../../games/crime-or-die");
/** What was on the town, and what it is called on the rafts. */
const ON_TOWN = new Map([
  ...["splinter", "isSturdy", "hangsLoose", "comesOff", "ploughs", "rafted", "sturdy"].map((n) => [
    n,
    n,
  ]),
  ["goesAdrift", "step"],
]);
/** The whole of it: that of a town, and the piece that a page had. */
const WHOLE = new Set(["rafts", "jetties"]);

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

const has = (type, name) => checker.getPropertyOfType(type, name) !== undefined;
/** A town, or a page. */
const isTown = (node) => {
  const type = checker.getTypeAtLocation(node);
  return has(type, "systems") && has(type, "stands") && has(type, "flow");
};
const isRafts = (node) => {
  const type = checker.getTypeAtLocation(node);
  return has(type, "floated") && has(type, "loses");
};

const isTest = (file) => /(\.test\.tsx?|\/test[a-z]*\.tsx?)$/.test(file);
const byHand = [];
let count = 0;
for (const source of program.getSourceFiles()) {
  const { fileName } = source;
  if (!fileName.startsWith(path.join(GAME, "src")) || !isTest(fileName)) continue;
  const edits = [];
  const put = (from, to, text) => edits.push({ from, to, text });
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const { expression: before, name } = node;
      if (WHOLE.has(name.text) && isTown(before)) put(name.getStart(), name.end, "systems.rafts");
      else if (ON_TOWN.has(name.text) && isTown(before)) {
        put(name.getStart(), name.end, `systems.rafts.${ON_TOWN.get(name.text)}`);
      } else if (name.text === "step" && isRafts(before)) put(name.getStart(), name.end, "drift");
    }
    // `vi.spyOn(town, "splinter")`, and what a test made of that.
    if (ts.isCallExpression(node) && node.arguments.length > 1) {
      const [of, what] = node.arguments;
      if (ts.isStringLiteral(what)) {
        if (ON_TOWN.has(what.text) && isTown(of)) {
          put(of.end, of.end, ".systems.rafts");
          put(what.getStart(), what.end, `"${ON_TOWN.get(what.text)}"`);
        } else if (what.text === "step" && isRafts(of)) put(what.getStart(), what.end, '"drift"');
      }
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      const from = node.parent.parent;
      const isOurs = WHOLE.has(name) || ON_TOWN.has(name);
      if (
        isOurs &&
        ts.isVariableDeclaration(from) &&
        from.initializer &&
        isTown(from.initializer)
      ) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        byHand.push(`${path.relative(GAME, fileName)}:${line + 1} { ${name} }`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (edits.length === 0) continue;
  let text = readFileSync(fileName, "utf8");
  for (const { from, to, text: own } of edits.sort((a, b) => b.from - a.from)) {
    text = text.slice(0, from) + own + text.slice(to);
  }
  writeFileSync(fileName, text);
  count += edits.length;
  console.log(`${path.relative(GAME, fileName)}: ${edits.length}`);
}
console.log(`${count} names. By hand:\n  ${byHand.join("\n  ")}`);
