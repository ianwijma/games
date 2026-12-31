// What one run has to do, as plain data, and the answer to one question: where is this thing after the run?
//
//   files   whole files that move, `[from, to]`
//   moves   declarations that go to a new file, `{ from, to, about, names }`. More of them may have the same `to`: then the code
//           of the first comes first, and the `about` is on one of them, or the same on more. When none has an `about`, `to` is
//           a file that is there already, and the code comes below what it has
//   barrel  `{ file, keeps }`: nobody takes things through this file any more, but for the files whose name begins with `keeps`
//   edits   what no move can do, `{ file, in, was, is, why }`: in the statement that declares `in`, or in the comment above
//           the imports (`"top"`), this one text becomes that one. The proof expects exactly these, and nothing else. `file` is
//           where it is after the run. So something private that others need now is `was: "const BIG"`, `is: "export const BIG"`
import { fail } from "./files.mjs";

export function planOf(data) {
  const { name, files = [], moves = [], barrel, edits = [] } = data;
  const whole = new Map(files);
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
    moves,
    barrel,
    edits,
    /** Where a name of a file is after the run. */
    placeOf: (file, one) => goes.get(`${file} ${one}`) ?? whole.get(file) ?? file,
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

/** One text in a text becomes another one. Exactly once, or the plan is too old. */
export function edited(text, { file, was, is }) {
  if (text.split(was).length !== 2) fail(`Too old: ${file} does not have this once: ${was}`);
  return text.replace(was, () => is);
}
