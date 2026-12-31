// Part K4 of the refactor of Crime or Die: what more than one section of `play/world.ts` and `play/indoors.ts` uses is no longer
// `private` or `protected`, so a section can move out as a part of its own (`play/part.ts`) and still reach it.
//
//   node scripts/refactor/player-visible.mjs                 takes the words away. A second time it changes nothing
//   node scripts/refactor/player-visible.mjs --verify <ref>  checks that since that commit only those words went, in those two files
//
// What only one section uses keeps its word, and moves along with that section. So does what only `World.move` calls besides its own
// section: once that has moved, `move` calls the part.
//
// The proof: every other piece of the two files is the same, comments too, and both give the same JavaScript.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "../..");
const PLAY = "games/crime-or-die/src/play";
const PLAN = [
  {
    file: `${PLAY}/world.ts`,
    of: "World",
    names: `leaps how thrown collapse cells busyAtTill climbing fenced leapt barrel self drives getOut beside was sway topples
      stood towards rises goes meetsCar runOver fling flies around berth burns fades aches hardest holdOn`,
  },
  {
    file: `${PLAY}/indoors.ts`,
    of: "Indoors",
    names: `topples last flow furnish shopAt barrel keys rented kick rent force hoist floorsHere goTo ride lifting refuses
      turnsAway busyAtTill flies makesRoom self canBePatched lieDown wakeIn goesInto send`,
  },
];

const fail = (why) => {
  throw new Error(why);
};
const isHiding = ({ kind }) =>
  kind === ts.SyntaxKind.PrivateKeyword || kind === ts.SyntaxKind.ProtectedKeyword;

/** The file without those words, and how many went. */
function shown(text, { file, of, names }) {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
  const own = tree.statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === of);
  const gone = names.split(/\s+/).flatMap((name) => {
    const [member, more] = (own ?? fail(`No class ${of} in ${file}`)).members.filter(
      (m) => m.name?.getText(tree) === name,
    );
    if (!member || more) fail(`${of} has ${more ? "more than one" : "no"} ${name}`);
    const word = member.modifiers?.find(isHiding);
    // With the space behind it.
    return word ? [[word.getStart(tree), word.end + 1]] : [];
  });
  let out = text;
  for (const [from, to] of gone.sort(([a], [b]) => b - a)) out = out.slice(0, from) + out.slice(to);
  return { out, count: gone.length };
}
/** What runs: without types and comments. */
const runs = (text) => {
  const { ESNext } = ts.ScriptTarget;
  const compilerOptions = { target: ESNext, module: ts.ModuleKind.ESNext, removeComments: true };
  return ts.transpileModule(text, { compilerOptions }).outputText;
};
const now = (file) => readFileSync(join(ROOT, file), "utf8");

const [flag, ref] = process.argv.slice(2);
if (flag === "--verify") {
  for (const plan of PLAN) {
    const show = ["show", `${ref ?? fail("Of which commit?")}:${plan.file}`];
    const was = execFileSync("git", show, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
    const { out, count } = shown(was, plan);
    if (out !== now(plan.file)) fail(`${plan.file} has another change than those words`);
    if (runs(was) !== runs(out)) fail(`${plan.file} gives other JavaScript`);
    console.log(`The same: ${plan.file}, without ${count} words. The JavaScript is equal.`);
  }
} else {
  for (const plan of PLAN) {
    const { out, count } = shown(now(plan.file), plan);
    if (count > 0) writeFileSync(join(ROOT, plan.file), out);
    console.log(`${plan.file}: ${count} words`);
  }
}
