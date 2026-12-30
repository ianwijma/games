// What one run has to do, as plain data, and the answer to one question: where is this thing after the run?
//
//   files   whole files that move, `[from, to]`
//   moves   declarations that go to a new file, `{ from, to, about, names }`
//   barrel  `{ file, keeps }`: nobody takes things through this file any more, but for the files whose name begins with `keeps`
//   edits   what no move can do, `{ file, in, was, is, why }`: in the statement that declares `in`, or in the comment above
//           the imports (`"top"`), this one text becomes that one. The proof expects exactly these, and nothing else
import { fail } from "./files.mjs";

export function planOf(data) {
  const { name, files = [], moves = [], barrel, edits = [] } = data;
  const whole = new Map(files);
  const goes = new Map(
    moves.flatMap(({ from, to, names }) => names.map((one) => [`${from} ${one}`, to])),
  );
  if (goes.size !== moves.flatMap(({ names }) => names).length) fail("A name goes to two places");
  return {
    data,
    name,
    files: whole,
    moves,
    barrel,
    edits,
    /** Where a name of a file is after the run. */
    placeOf: (file, one) => goes.get(`${file} ${one}`) ?? whole.get(file) ?? file,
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
