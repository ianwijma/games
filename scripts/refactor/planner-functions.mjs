// Part Q2 of the refactor of Crime or Die: the sections of the class `Planner` in `map/transit.ts` become functions that get the planner
// first. They stay in the same file, right below the class. After this `map-parts.mjs transit` moves them to files of their own.
//
//   node scripts/refactor/planner-functions.mjs                 makes the change
//   node scripts/refactor/planner-functions.mjs --verify <ref>  makes it again from that commit, and says whether the file is the same now
//
// It reads the class as a tree. Of a method that goes only this changes:
//   - `private` is gone, and its name is the one in `GOES`. That is another one where a method had the name of a constant in it
//   - its first parameter is `planner`, and `this` is `planner`
//   - `this.metro()` of a method that goes is `layMetro(planner)`
// State stays a field of the class, and so do the small questions that every section asks. Those lose the word `private`.
//
// There are no lines in the class that hand a call on: nobody outside calls one, and the class would be in a circle of types with every
// section.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(import.meta.dirname, "../..");
const FILE = "games/crime-or-die/src/map/transit.ts";
/** Every method that goes, with its new name. */
const GOES = {
  ...{
    run: "run",
    paint: "paint",
    overground: "layOverground",
    cost: "costOf",
    through: "wayThrough",
  },
  ...{ driven: "driven", smooth: "smooth", add: "addLine", splits: "splits", legs: "legsUnder" },
  ...{ inStairs: "inStairs", railway: "layRailway", metro: "layMetro", dig: "digStations" },
  ...{ junctionNear: "junctionNear", tunnel: "tunnel", entrances: "entrances" },
  ...{ straits: "straitsOf", buses: "layBuses" },
};

const fail = (why) => {
  throw new Error(why);
};
const { SyntaxKind } = ts;
/** `text` with pieces of it replaced: each is `[from, to, by]`. */
const edited = (text, edits) =>
  edits
    .toSorted(([a], [b]) => b - a)
    .reduce((out, [from, to, by]) => out.slice(0, from) + by + out.slice(to), text);

function change(text) {
  const tree = ts.createSourceFile("transit.ts", text, ts.ScriptTarget.ES2022, true);
  const planner =
    tree.statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === "Planner") ??
    fail("There is no class Planner");
  const isPrivate = ({ kind }) => kind === SyntaxKind.PrivateKeyword;
  const nameOf = (member) => member.name?.getText();
  const goes = (name) => Object.hasOwn(GOES, name);
  const methods = planner.members.filter((m) => ts.isMethodDeclaration(m) && goes(nameOf(m)));
  const gone = Object.keys(GOES).filter((name) => !methods.some((m) => nameOf(m) === name));
  if (gone.length > 0) fail(`The class has no ${gone.join(", ")}`);

  /** What changes inside of a method that goes. */
  function inside(method) {
    const edits = [];
    const visit = (node) => {
      if (ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node))
        fail(`A this of its own in ${nameOf(method)}`);
      // A name that is made in here hides the function with that name.
      const makes =
        ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node);
      if (makes && ts.isIdentifier(node.name)) {
        const { text: own } = node.name;
        if (own === "planner") fail(`${nameOf(method)} has a planner already`);
        if (Object.values(GOES).includes(own) && calls(method, own))
          fail(`${nameOf(method)} makes ${own}, and calls it too`);
      }
      if (node.kind === SyntaxKind.ThisKeyword) {
        const way = node.parent;
        const name = ts.isPropertyAccessExpression(way) ? way.name.text : "";
        if (goes(name)) {
          const call = way.parent;
          if (!ts.isCallExpression(call) || call.expression !== way)
            fail(`${nameOf(method)} takes ${name} and does not call it`);
          const open = text.indexOf("(", way.end) + 1;
          edits.push([
            way.getStart(),
            open,
            `${GOES[name]}(planner${call.arguments.length ? ", " : ""}`,
          ]);
        } else edits.push([node.getStart(), node.end, "planner"]);
      }
      ts.forEachChild(node, visit);
    };
    visit(method);
    return edits;
  }
  /** Whether a method calls the one that gets this name. */
  function calls(method, name) {
    let found = false;
    const visit = (node) => {
      if (ts.isPropertyAccessExpression(node) && node.expression.kind === SyntaxKind.ThisKeyword)
        found ||= GOES[node.name.text] === name;
      ts.forEachChild(node, visit);
    };
    visit(method);
    return found;
  }

  const functions = methods.map((method) => {
    const from = method.getFullStart();
    const open = text.indexOf("(", method.name.end) + 1;
    const edits = [
      ...inside(method),
      [method.getStart(), method.name.end, `function ${GOES[nameOf(method)]}`],
      [open, open, `planner: Planner${method.parameters.length ? ", " : ""}`],
    ].map(([a, b, by]) => [a - from, b - from, by]);
    return edited(text.slice(from, method.end), edits)
      .replace(/^ *\/\/ --- .* ---\n/gm, "")
      .replace(/^ {2}/gm, "")
      .trim();
  });

  const edits = methods.map((m) => [m.getFullStart(), m.end, ""]);
  for (const member of planner.members) {
    if (methods.includes(member)) continue;
    const all = [member, ...(ts.isConstructorDeclaration(member) ? member.parameters : [])];
    for (const word of all.flatMap((one) => one.modifiers?.filter(isPrivate) ?? []))
      edits.push([word.getStart(), word.end + 1, ""]);
  }
  edits.push([planner.end, planner.end, `\n\n${functions.join("\n\n")}`]);
  // The only place that makes one.
  const make = "new Planner(o).run()";
  if (text.split(make).length !== 2) fail(`Not once: ${make}`);
  edits.push([text.indexOf(make), text.indexOf(make) + make.length, "run(new Planner(o))"]);
  return edited(text, edits);
}

const [how, ref] = process.argv.slice(2);
const now = readFileSync(join(ROOT, FILE), "utf8");
if (how === "--verify") {
  const was = execFileSync("git", ["show", `${ref}:${FILE}`], { cwd: ROOT, encoding: "utf8" });
  if (change(was) !== now) fail("Not the same");
  console.log(
    `The same: ${Object.keys(GOES).length} methods are functions, and nothing else changed`,
  );
} else if (how === undefined) writeFileSync(join(ROOT, FILE), change(now));
else fail(`What is ${how}?`);
