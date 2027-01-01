// What one run has to do, as plain data, and the answer to one question: where is this thing after the run?
//
//   files   whole files that move, `[from, to]`
//   beside  files that are no code and go along with it, `[from, to]` with their endings: the pins of a test, a style sheet
//   moves   declarations that go to a new file, `{ from, to, about, names }`. More of them may have the same `to`: then the code
//           of the first comes first, and the `about` is on one of them, or the same on more. When none has an `about`, `to` is
//           a file that is there already, and the code comes below what it has
//   barrel  `{ file, keeps }`: nobody takes things through this file any more, but for the files whose name begins with `keeps`
//   exports something private that another file needs now, `{ file, name, why }`: it gets the word `export`, and nothing else
//   edits   what no move can do in a comment, `{ file, in, was, is, why }`: in the statement that declares `in`, or in the
//           comment above the imports (`"top"`), this one text becomes that one. Code cannot change like this
//   handsOn whether every file that something leaves hands that on under its old name. Then who takes the whole of it finds the same.
//           Only for a program that proves that itself. Nobody does today: `81f9eb061:scripts/refactor/wire-parts.mjs` in git did
//
// The proof expects exactly these exports and edits, and nothing else. Their `file` is where the thing is after the run.
import ts from "typescript";
import { fail } from "./files.mjs";

export function planOf(data) {
  const { name, files = [], beside = [], moves = [], barrel, exports = [], edits = [] } = data;
  const { handsOn = false } = data;
  const whole = new Map(files);
  const along = new Map(beside);
  const goes = new Map(
    moves.flatMap(({ from, to, names }) => names.map((one) => [`${from} ${one}`, to])),
  );
  if (goes.size !== moves.flatMap(({ names }) => names).length) fail("A name goes to two places");
  const abouts = new Map();
  const comes = new Set();
  for (const { to, about, names } of moves) {
    if (about && (abouts.get(to) ?? about) !== about) fail(`${to} has two comments at its top`);
    if (about) abouts.set(to, about);
    for (const one of names) {
      if (comes.has(`${to} ${one}`)) fail(`${to} gets two things with one name: ${one}`);
      comes.add(`${to} ${one}`);
    }
  }
  return {
    data,
    name,
    files: whole,
    beside: along,
    moves,
    barrel,
    exports,
    edits,
    handsOn,
    /** Where a name of a file is after the run. */
    placeOf: (file, one) =>
      goes.get(`${file} ${one}`) ?? whole.get(file) ?? along.get(file) ?? file,
    /** Whether a file goes to another place as a whole. */
    isMoved: (file) => whole.has(file) || along.has(file),
    /** The comment at the top of a new file. Undefined: the code goes to a file that is there already. */
    aboutOf: (to) => abouts.get(to),
    /** Whether something left this file by name. Then nobody can take the whole of it blindly. */
    gave: (file) => moves.some(({ from }) => from === file),
    /** Whether this file has to go past the barrel for what it takes from `via`. */
    skips: (file, via) => via === barrel?.file && !file.startsWith(barrel.keeps),
  };
}

/** Whether these names of one statement go. All of them do, or none. */
export function splitBy(names, list) {
  const some = names.filter((one) => list.includes(one));
  if (some.length > 0 && some.length < names.length) fail(`Only a part would move: ${names}`);
  return some.length > 0;
}

/** One text in the comments of a text becomes another one. Exactly once, or the plan is too old. */
export function edited(text, { file, was, is }) {
  if (text.split(was).length !== 2) fail(`Too old: ${file} does not have this once: ${was}`);
  const now = text.replace(was, () => is);
  if (wordsOf(now) !== wordsOf(text)) fail(`No comment in ${file}, but code: ${was}`);
  return now;
}

/** A piece of code without its comments, word by word. */
function wordsOf(text) {
  const words = [];
  const source = ts.createSourceFile("piece.tsx", text, ts.ScriptTarget.ES2022, true);
  const visit = (node) => {
    if (ts.isJSDoc(node)) return;
    const parts = node.getChildren(source);
    if (parts.length === 0) words.push(node.getText(source));
    for (const part of parts) visit(part);
  };
  visit(source);
  return words.join("\n");
}

/** A statement that begins at `at` in this text, with `export` before it. */
export const exported = (text, at) => `${text.slice(0, at)}export ${text.slice(at)}`;
export const isExported = (node) =>
  node.modifiers?.some((one) => one.kind === ts.SyntaxKind.ExportKeyword) ?? false;
