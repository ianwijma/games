// Part U9, lane d, of the refactor of Crime or Die: who draws for `Life` no longer names the class, but the interface `Layers` in
// `draw/layers.ts`. `Life` calls all of these files, so as long as they name it back they are a circle with types. The class
// itself cannot move: it needs them.
//
//   node scripts/refactor/layers-of-life.mjs                 writes. A second run changes nothing
//   node scripts/refactor/layers-of-life.mjs --dry           only says what it would do
//   node scripts/refactor/layers-of-life.mjs --verify <ref>  proves that only types changed since that commit
//
// This is no move, so the proof of `shared/` does not fit. It has one of its own: every file of the game, built the way Vite and
// Next do it, so with its types taken out, is the same text in both. Comments and the order of imports count. A file that is new
// has to be empty then. That the types are right is for `tsc`.
import ts from "typescript";
import { copyOf, fail, filesNow, filesOf, isOurs, write } from "./shared/files.mjs";
import { codeOf, eachName, elementsOf, isInType, specifierOf } from "./shared/tree.mjs";

const [OLD, NEW] = [
  { file: "src/draw/life", name: "Life" },
  { file: "src/draw/layers", name: "Layers" },
];
/** All that `Life` calls and that take it. The others that name it are in no circle, and stay as they are. */
const USERS = ["alleys", "arms", "blast", "burning", "carts", "law", "rounds", "works"];

function swap(files) {
  const code = codeOf(files);
  const after = copyOf(files);
  if (!files.has(NEW.file)) fail(`${NEW.file} is not there yet`);
  for (const file of USERS.map((name) => `src/draw/${name}`)) {
    const source = code.sources.get(file) ?? fail(`Too old: ${file} is gone`);
    const way = source.statements.find(
      (node) =>
        ts.isImportDeclaration(node) &&
        node.moduleSpecifier.text === specifierOf(file, OLD.file) &&
        elementsOf(node)?.some(({ name }) => name.text === OLD.name),
    );
    if (!way) continue;
    if (!way.importClause.isTypeOnly || elementsOf(way).length > 1)
      fail(`${file} takes more than the type: ${way.getText()}`);

    const cuts = [];
    eachName(source, (node) => {
      if (node.text === NEW.name) fail(`${file} has a ${NEW.name} of its own`);
      const what = code.meaningOf(node);
      if (what?.kind !== "brought" || what.file !== OLD.file || what.real !== OLD.name) return;
      if (!isInType(node)) fail(`${file} uses ${OLD.name} as a value`);
      cuts.push([node.getStart(), node.end, NEW.name]);
    });
    const line = `import type { ${NEW.name} } from "${specifierOf(file, NEW.file)}";`;
    cuts.push([way.getStart(), way.end, line]);

    let { text } = source;
    for (const [start, end, is] of cuts.sort(([a], [b]) => b - a))
      text = text.slice(0, start) + is + text.slice(end);
    after.set(file, { ...files.get(file), text });
  }
  return after;
}

/** A file as it is when the game is built. */
const built = ({ file, text }) =>
  ts.transpileModule(text, {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      verbatimModuleSyntax: true,
    },
  }).outputText;

function verify(before, now) {
  const ours = (files) => [...files.keys()].filter(isOurs);
  const wrong = ours(before)
    .filter((name) => !now.has(name))
    .map((name) => `${name} is gone`);
  const changed = [];
  for (const name of ours(now)) {
    const [was, is] = [before.get(name), now.get(name)];
    if (was?.text === is.text) continue;
    changed.push(name);
    if (!was) {
      const code = ts.createSourceFile(is.file, built(is), ts.ScriptTarget.ESNext);
      const isEmpty = code.statements.every(
        (node) => ts.isExportDeclaration(node) && !node.moduleSpecifier,
      );
      if (!isEmpty) wrong.push(`${name} is new, and more than types`);
    } else if (built(was) !== built(is)) wrong.push(`${name} is built into something else`);
  }
  if (wrong.length > 0) {
    console.error([`Not the same: ${wrong.length} files.`, ...wrong].join("\n"));
    process.exit(1);
  }
  console.log(
    `The same: ${ours(now).length} files are built into the same JavaScript. Only types changed in ${changed.length}: ${changed.join(" ")}`,
  );
}

const [how, ref] = process.argv.slice(2);
const now = filesNow();
if (how === "--verify") verify(filesOf(ref ?? fail("Which commit?")), now);
else if (how === undefined || how === "--dry") {
  const after = swap(now);
  const changed = [...after.keys()].filter((name) => after.get(name).text !== now.get(name).text);
  if (how === undefined) write(now, after);
  console.log(
    `U9d, layers of life: ${how ? "would write" : "wrote"} ${changed.length} files. ${changed.join(" ")}`,
  );
} else fail(`What is ${how}?`);
