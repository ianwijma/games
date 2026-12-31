// Part S5 of the refactor of Crime or Die cuts `draw()` of `draw/view.ts` into passes, by hand. Are its words still the same, and in the
// same order? This only reads, and says what is not. It goes away with the last cut.
//
//   node scripts/refactor/same-words.mjs <the commit before S5>
//
// It puts the pieces together again: where `draw()` makes a `Frame` or walks a list of passes, the code of those comes in that place, in the
// order of the list itself. Then both sides are a row of words. `this.`, `me.`, `f.` and `f.tells.` are left out, because those say who has
// it, and so is how the formatter breaks a line. What is only on one side is printed: `-` was there before, `+` is new.
//
// What it does not see: whether a word means the same in its new place, so whether a name is of another thing there. The types see most of
// that. The recorder, that writes down every call to the graphics card, sees all of it that is drawn.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "../..");
const DRAW = "games/crime-or-die/src/draw";
/** Where the pieces are now. Those that are not there yet come with a later pull request. */
const FILES = ["view", "frame", "passes", "viewground", "viewstreet", "viewinside", "viewmetro"];
/** What a `Frame` has, in the order in which it stood in `draw()`. */
const FRAME = ["on", "share", "constructor", "lights", "begin"];
const TOOLS = ["near", "visible", "triangles", "copies", "layer"];
/** What stood in `draw()` as a small function, before the code of this pass. */
const BEFORE = { finds: ["grow", "ride"], houses: ["bites"], below: ["under"] };

const [commit] = process.argv.slice(2);
if (!commit) throw new Error("Which commit was before the cut?");
const parse = (name, text) => ts.createSourceFile(name, text, ts.ScriptTarget.ESNext, true);
const old = parse(
  "old.ts",
  execFileSync("git", ["show", `${commit}:${DRAW}/view.ts`], { cwd: ROOT, encoding: "utf8" }),
);
const now = FILES.map((name) => join(ROOT, DRAW, `${name}.ts`))
  .filter((path) => existsSync(path))
  .map((path) => parse(path, readFileSync(path, "utf8")));

/** The function, method or list with this name at the top of these files, or in a class there. */
function find(trees, name) {
  for (const tree of trees) {
    for (const s of tree.statements) {
      if (ts.isFunctionDeclaration(s) && s.name?.text === name) return s;
      if (ts.isVariableStatement(s)) {
        const own = s.declarationList.declarations.find((d) => d.name.getText() === name);
        if (own) return own.initializer;
      }
      if (!ts.isClassDeclaration(s)) continue;
      for (const m of s.members) {
        const own = ts.isConstructorDeclaration(m) ? "constructor" : m.name?.getText();
        if (own === name && m.body) return m;
      }
    }
  }
  return undefined;
}
const used = new Set();
/** The words of a piece: only what it does, without its head. */
function wordsOf(trees, name, out) {
  const own = find(trees, name);
  if (!own?.body) throw new Error(`There is no ${name}`);
  used.add(name);
  const { body } = own;
  if (!ts.isBlock(body)) words(trees, body, out);
  else for (const s of body.statements) words(trees, s, out);
}
/** The names in a list of passes, with those of a list in there. */
function namesIn(trees, name) {
  const list = find(trees, name);
  if (!list || !ts.isArrayLiteralExpression(list)) throw new Error(`There is no list ${name}`);
  return list.elements.flatMap((e) =>
    ts.isSpreadElement(e) ? namesIn(trees, e.expression.getText()) : [e.getText()],
  );
}
function words(trees, node, out) {
  if (ts.isForOfStatement(node) && /^[A-Z]+$/.test(node.expression.getText())) {
    for (const name of namesIn(trees, node.expression.getText())) {
      for (const one of [...(BEFORE[name] ?? []), name]) wordsOf(trees, one, out);
    }
    return;
  }
  if (node.getText().startsWith("const f = frameOf(")) {
    const own = trees.filter(({ fileName }) => fileName.endsWith("frame.ts"));
    for (const name of [...FRAME, ...TOOLS]) wordsOf(own, name, out);
    return;
  }
  const own = node.getChildren();
  if (own.length > 0) for (const child of own) words(trees, child, out);
  else if (node.end > node.getStart()) {
    const { line } = node.getSourceFile().getLineAndCharacterOfPosition(node.getStart());
    out.push({ word: node.getText(), line: line + 1 });
  }
}
/** Without who has it, and without the last comma of a list: that comes and goes with a line break. */
function plain(all) {
  const out = [];
  for (let i = 0; i < all.length; i++) {
    const at = (n) => all[i + n]?.word;
    if (["this", "me", "f"].includes(at(0)) && at(1) === "." && all[i - 1]?.word !== ".") {
      i += at(2) === "tells" && at(3) === "." ? 3 : 1;
      continue;
    }
    if (at(0) === "," && [")", "]", "}"].includes(at(1))) continue;
    out.push(all[i]);
  }
  return out;
}

const before = [];
wordsOf([old], "draw", before);
const after = [];
wordsOf(now, "draw", after);
const [a, b] = [plain(before), plain(after)];

// The longest row of words that is on both sides.
const wide = b.length + 1;
const most = new Uint16Array((a.length + 1) * wide);
for (let i = a.length - 1; i >= 0; i--) {
  for (let j = b.length - 1; j >= 0; j--) {
    most[i * wide + j] =
      a[i].word === b[j].word
        ? most[(i + 1) * wide + j + 1] + 1
        : Math.max(most[(i + 1) * wide + j], most[i * wide + j + 1]);
  }
}
let [i, j] = [0, 0];
const says = (sign, list) =>
  list.length > 0 && console.log(`${sign} ${list.map(({ word }) => word).join(" ")}`);
while (i < a.length || j < b.length) {
  if (i < a.length && j < b.length && a[i].word === b[j].word) {
    i++;
    j++;
    continue;
  }
  const [gone, came] = [[], []];
  const line = a[i]?.line ?? "the end";
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].word === b[j].word) break;
    const isGone =
      j >= b.length || (i < a.length && most[(i + 1) * wide + j] >= most[i * wide + j + 1]);
    if (isGone) gone.push(a[i++]);
    else came.push(b[j++]);
  }
  console.log(`\nold line ${line}`);
  says("-", gone);
  says("+", came);
}
const same = most[0];
console.log(`\n${same} of the ${a.length} words of draw() are the same, in the same order.`);
console.log(`Only before: ${a.length - same}. New: ${b.length - same}. Pieces: ${used.size - 1}.`);
