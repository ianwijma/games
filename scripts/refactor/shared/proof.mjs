// The proof that a run only moved code. It reads both sides as trees and shares no code with the move but the plan itself.
//
// The plan is applied to what the old files mean, not to their text. Then for every file in `src/` and `cli/`, tests too:
//   - every statement that is no import is there with the same text, with its comment, in the same order;
//   - every name in it stands for the same thing: made in the same file (after the move) and called the same there;
//   - every import and `export … from` takes the same things under the same names, straight from the file that the plan says,
//     what was only a type is only a type, and what was a value is a value;
//   - a file exports nothing that it did not export before: so nothing is handed on from its old place;
//   - the comments above imports, what is below the last statement, and where the imports stand between the code are the same;
//   - a new file has the comment of the plan at its top, its imports, its code and one line break, and nothing else;
//   - no file makes something and imports another thing under the same name, or gets two things with one name;
//   - no file hides a path to something that moved: `hidden.mjs` says how that could be;
//   - nobody takes the whole of a file that changes in a way that no import shows: see `whole.mjs`;
//   - the exports and edits of the plan, and no other: an export is only that word, and an edit only changes a comment.
// Not compared: empty lines between imports and above the first statement below them, how imports are laid out and in which
// order: the order of loading is in `order.mjs`.
import path from "node:path";
import ts from "typescript";
import { fail, GAME, isCode, isOurs } from "./files.mjs";
import { hiddenIn } from "./hidden.mjs";
import { edited, exported, isExported, splitBy } from "./plan.mjs";
import {
  bringsOf,
  codeOf,
  eachName,
  isInType,
  isWay,
  namesOf,
  partsOf,
  pathsIn,
  wayTo,
} from "./tree.mjs";
import { throughWhole } from "./whole.mjs";

/** The text of a statement, with every path in it as the file that it means. */
function textOf(node, files, file, rename = (one) => one) {
  let text = node.getFullText();
  const paths = pathsIn(node).map((literal) => [literal, literal.text.match(/\.tsx?$/)?.[0] ?? ""]);
  for (const [literal, ending] of paths.reverse()) {
    const to = wayTo(files, file, literal.text.slice(0, literal.text.length - ending.length));
    const at = literal.getStart() - node.getFullStart();
    text = `${text.slice(0, at)}«${rename(to)}${ending}»${text.slice(literal.end - node.getFullStart())}`;
  }
  return text;
}

/** What one side holds. With a plan it is the old side, as it should be after the run. */
function read(code, plan) {
  const place = plan ? plan.placeOf : (file) => file;
  const out = new Map();
  const fileOf = (name) => {
    if (!out.has(name))
      out.set(name, { pieces: [], brings: new Map(), exports: new Set(), loads: [], isNew: true });
    return out.get(name);
  };
  for (const [file, source] of code.sources) {
    if (!isOurs(file)) continue;
    const { ways, code: statements } = partsOf(source);
    const home = plan?.files.get(file) ?? file;
    const gives = plan?.moves.filter(({ from }) => from === file) ?? [];
    const own = fileOf(home);
    const last = source.statements.at(-1);
    own.isNew = false;
    own.whole = source.text;
    // The comments above each import, and one inside of it: that is never written new, so it would be gone.
    own.above = ways
      .flatMap((way) => [
        way.getFullText().slice(0, way.getStart() - way.getFullStart()),
        /\/[/*]/.test(way.getText().replace(way.moduleSpecifier.getText(), ""))
          ? way.getText()
          : "",
      ])
      .map((text) => text.trim())
      .filter(Boolean);
    own.tail = last ? source.text.slice(last.end) : source.text;
    // Where the imports stand between the statements that stay. `"use client"` only works above them.
    own.rows = [];
    let before = 0;
    for (const node of source.statements) {
      if (!isWay(node)) {
        if (!gives.some((one) => splitBy(namesOf(node), one.names))) before++;
        continue;
      }
      const row = `${ts.isImportDeclaration(node) ? "imports" : "exports"} below ${before} statements`;
      if (own.rows.at(-1) !== row) own.rows.push(row);
    }

    for (const node of statements) {
      const names = [];
      eachName(node, (name) => {
        const what = code.meaningOf(name);
        if (!what) return;
        const known = what.kind === "own" || what.kind === "brought";
        const isWhole = what.real === "*";
        names.push({
          text: name.text,
          means: known
            ? `${isWhole ? place(what.file, "*") : place(what.file, what.real)} ${what.real}`
            : what.kind === "global"
              ? `global ${what.real}`
              : "local",
          // `City` in `door.City` has no import of its own.
          isBrought: known && !what.isPart,
          inType: isInType(name),
          isType: what.made?.isType ?? false,
          // How it comes in, when it does: an old import may already say that it is only a type.
          wasType: what.kind === "brought" && what.type,
          as: what.as ?? what.real,
          way:
            known &&
            (what.kind === "own"
              ? `${place(file, what.real)} ${what.real}`
              : wayOf(plan, file, what)),
        });
      });
      const declares = namesOf(node);
      const goes = gives.find((one) => splitBy(declares, one.names));
      const text = textOf(node, code.files, file, (to) => place(to, "*"));
      // What a file has itself comes first, and then what it gets, in the order of the plan.
      const rank = goes
        ? (plan.moves.indexOf(goes) + 1) * 1e6 + source.statements.indexOf(node)
        : 0;
      const start = node.getStart() - node.getFullStart();
      const piece = { declares, names, text, rank, of: file, start, isExported: isExported(node) };
      (goes ? fileOf(goes.to) : own).pieces.push(piece);
    }

    for (const node of ways) {
      const brings = bringsOf(node);
      const isImport = ts.isImportDeclaration(node);
      if (brings.length === 0) {
        const to = place(wayTo(code.files, file, node.moduleSpecifier.text), "*");
        own.loads.push(
          `${isImport ? "import" : `export${node.isTypeOnly ? " type" : ""} *`} ${to}`,
        );
      }
      // `import { type A } from` still loads the other file, for nothing.
      const isWhole = isImport ? node.importClause?.isTypeOnly : node.isTypeOnly;
      if (
        brings.length > 0 &&
        !isWhole &&
        brings.every((element) => code.broughtBy(element).type)
      ) {
        const [way] = wayOf(plan, file, code.broughtBy(brings[0])).split(" ");
        own.loads.push(`${way} for types only`);
      }
      for (const element of brings) {
        const what = code.broughtBy(element);
        const way = wayOf(plan, file, what);
        const line = { way, means: `${place(what.file, what.real)} ${what.real}`, type: what.type };
        if (what.isGone) line.means = `nothing: ${what.via} has no ${what.name}`;
        if (isImport) own.brings.set(what.as, line);
        else own.exports.add(`${what.as} = ${line.means} by ${way}${what.type ? " (type)" : ""}`);
      }
    }
  }

  if (plan) {
    const pieceOf = (file, name) =>
      out.get(file)?.pieces.find(({ declares }) => declares.includes(name)) ??
      fail(`The plan names ${name} of ${file}, and that is not there`);
    for (const { file, name } of plan.exports) {
      const piece = pieceOf(file, name);
      if (piece.isExported)
        fail(`The plan exports ${name} of ${file}, and that is exported already`);
      piece.text = exported(piece.text, piece.start);
    }
    for (const edit of plan.edits) {
      const own = out.get(edit.file);
      if (edit.in === "top") own.above[0] = edited(own.above[0], edit);
      else {
        const piece = pieceOf(edit.file, edit.in);
        piece.text = edited(piece.text, edit);
      }
    }
  }
  return out;
}

/** The file that an import names and the name it asks there, after the run. */
function wayOf(plan, file, what) {
  if (!plan) return `${what.via} ${what.name}`;
  if (plan.skips(file, what.via)) return `${plan.placeOf(what.file, what.real)} ${what.real}`;
  return `${plan.placeOf(what.via, what.name)} ${what.name}`;
}

/** What a file that gave or got code should import: exactly what its code uses of other files. */
function needsOf(file, pieces) {
  const brings = new Map();
  for (const { names } of pieces) {
    for (const { isBrought, as, way, means, inType, isType, wasType, text } of names) {
      if (!isBrought || means.startsWith(`${file} `)) continue;
      const line = brings.get(as ?? text) ?? { way, means, type: true, always: isType || wasType };
      if (!inType) line.type = false;
      brings.set(as ?? text, line);
    }
  }
  for (const line of brings.values()) line.type ||= line.always;
  return brings;
}

const show = (text) => text?.trim().slice(0, 200) ?? "(nothing)";
const say = ({ way, means, type }) =>
  `${way}${way === means ? "" : `, which is ${means},`}${type ? " as a type" : " as a value"}`;

/** Everything that is not as the plan says, and how many statements were compared. */
export function compareCode(before, after, plan) {
  const due = read(codeOf(before), plan);
  const found = read(codeOf(after));
  const wrong = [];
  let count = 0;
  for (const name of new Set([...before.keys(), ...after.keys()])) {
    if (!isOurs(name) && before.get(name)?.text !== after.get(name)?.text)
      wrong.push(`${name}: a package changed`);
  }
  for (const { from, to } of plan.moves) {
    for (const file of [from, to]) {
      const own = due.get(plan.files.get(file) ?? file);
      own.pieces.sort((a, b) => a.rank - b.rank);
      own.brings = needsOf(plan.files.get(file) ?? file, own.pieces);
    }
    // All that a new file has beside its code: this one comment, its imports right below it, and the end of its last line.
    const own = due.get(to);
    const madeIn = new Map();
    for (const { declares, of } of own.pieces) {
      for (const one of declares) {
        if ((madeIn.get(one) ?? of) !== of)
          wrong.push(`${to}: gets ${one} out of ${madeIn.get(one)} and out of ${of}`);
        madeIn.set(one, of);
      }
    }
    if (own.isNew !== Boolean(plan.aboutOf(to)))
      wrong.push(`${to}: the plan says it is ${own.isNew ? "there already" : "new"}`);
    if (!own.isNew) continue;
    const hasImports = own.brings.size > 0;
    own.top = `/** ${plan.aboutOf(to)} */\n`;
    Object.assign(own, { above: hasImports ? [own.top.trim()] : [], tail: "\n" });
    own.rows = hasImports ? ["imports below 0 statements"] : [];
  }
  for (const file of before.keys()) {
    if (isOurs(file)) wrong.push(...hiddenIn(codeOf(before), file, plan));
  }
  wrong.push(...throughWhole(codeOf(before), plan));
  for (const file of new Set([...due.keys(), ...found.keys()])) {
    const [a, b] = [due.get(file), found.get(file)];
    if (!a || !b) {
      wrong.push(`${file}: ${a ? "is gone" : "is new"}`);
      continue;
    }
    if (a.above.join("\n") !== b.above.join("\n") || !b.whole.startsWith(a.top ?? ""))
      wrong.push(`${file}: another comment above the imports, or in one`);
    if (a.tail !== b.tail) wrong.push(`${file}: another text at the end`);
    if (a.rows.join() !== b.rows.join())
      wrong.push(`${file}: should have ${a.rows.join() || "no imports"} but has ${b.rows.join()}`);
    for (const [as, line] of a.brings) {
      const now = b.brings.get(as);
      if (!now) wrong.push(`${file}: no import of ${as} from ${say(line)}`);
      else if (say(now) !== say(line))
        wrong.push(`${file}: should take ${as} from ${say(line)} but takes ${say(now)}`);
    }
    for (const [as, line] of b.brings) {
      if (!a.brings.has(as)) wrong.push(`${file}: imports ${as} from ${say(line)}, and did not`);
      if (b.pieces.some(({ declares }) => declares.includes(as)))
        wrong.push(`${file}: makes ${as} itself, and imports one from ${say(line)}`);
    }
    for (const one of a.exports)
      if (!b.exports.has(one)) wrong.push(`${file}: no longer exports ${one}`);
    for (const one of b.exports)
      if (!a.exports.has(one)) wrong.push(`${file}: exports ${one}, and did not`);
    if (a.loads.join() !== b.loads.join())
      wrong.push(
        `${file}: should load ${a.loads.join() || "nothing blindly"} but loads ${b.loads.join() || "nothing"}`,
      );

    // The first statement below the imports has an empty line above it, also when another one was the first before. In a new
    // file without imports the comment at the top stands on its first statement.
    const plain = (own, text, i) =>
      i === 0 && (own.brings.size > 0 || a.isNew) ? text.replace(/^\n*/, "\n\n") : text;
    for (let i = 0; i < Math.max(a.pieces.length, b.pieces.length); i++) {
      const [p, q] = [a.pieces[i], b.pieces[i]];
      count++;
      let is = p && plain(a, p.text, i);
      let has = q && plain(b, q.text, i);
      if (p && q && a.isNew && i === 0 && a.brings.size === 0)
        [is, has] = [a.top.trim() + is, q.text];
      if (!p || !q || is !== has) {
        wrong.push(`${file}, statement ${i + 1}, should be:\n${show(is)}\nbut is:\n${show(has)}`);
        break;
      }
      const name = p.declares.join(", ") || `statement ${i + 1}`;
      const k = p.names.findIndex((one, at) => one.means !== q.names[at]?.means);
      if (k >= 0 || p.names.length !== q.names.length) {
        wrong.push(
          `${file}, ${name}: ${p.names[k]?.text} should be ${p.names[k]?.means}, but is ${q.names[k]?.means}`,
        );
      }
    }
  }
  return {
    wrong,
    count,
    files: [before, after].map((all) => [...all.keys()].filter(isOurs).length),
  };
}

/**
 * What else changed since the commit, and nothing here looked at: a pin outside of the plan, a list of tests, a document. The proof knows
 * the code and what the plan takes along. It stops at any other file, until somebody names that one in `also` and reads it by hand.
 * `changed`: from the top of the repository.
 */
export function byHand(changed, plan, also) {
  const own = new Set([...plan.beside].flat().map((name) => `${GAME}/${name}`));
  const more = changed.filter((file) => !isCode(file) && !own.has(file));
  const unnamed = more.filter((file) => !also.includes(file));
  if (unnamed.length > 0)
    fail(
      `This changed too, and nobody looked at it. Name it with --also:\n  ${unnamed.join("\n  ")}`,
    );
  const extra = also.filter((file) => !more.includes(file));
  if (extra.length > 0)
    fail(`This did not change, or the proof looks at it itself: ${extra.join(", ")}`);
  return more;
}

/**
 * Files that still name something that moved, such as `play/arms.ts` in a comment or a document: a list to go through by hand. Also as
 * `src/play/arms.ts`, `games/crime-or-die/src/play/arms.ts`, and as `play\/arms\.ts` in a regular expression.
 */
export function mentionsOf(texts, plan) {
  const found = [];
  const short = (name) => name.replace(/^src\//, "");
  const all = [
    ...[...plan.files].map(([from, to]) => [`${short(from)}.ts`, `${short(to)}.ts`]),
    ...[...plan.beside].map(([from, to]) => [short(from), short(to)]),
  ];
  const plain = texts.map(({ file, text }) => ({ file, text: text.replaceAll("\\", "") }));
  for (const [old, now] of all) {
    const like = new RegExp(
      `(?<![\\w/.-])(?:\\.\\.?/)*(?:${GAME}/)?(?:src/)?${old.replaceAll(".", "\\.")}`,
    );
    for (const { file, text } of plain) {
      if (!text.includes(old)) continue;
      text.split("\n").forEach((line, i) => {
        if (like.test(line)) found.push({ file, line: i + 1, old, now });
      });
    }
  }
  return found;
}

/**
 * The same for a name without its folder, such as `part.ts` in a comment. That means the file beside it, so it is another one when the
 * comment went to another folder, or when that file did. Each is looked up in the folder where the comment stood. `files`: after the run.
 */
export function bareNamesOf(files, plan) {
  const { basename, dirname, extname, join } = path.posix;
  const endingOf = (name) => extname(files.get(name)?.file ?? ".ts");
  /** Where each file is now, both with their ending. */
  const now = new Map([...files.values()].map(({ file }) => [file, file]));
  for (const [from, to] of plan.files) now.set(from + endingOf(to), to + endingOf(to));
  for (const [from, to] of plan.beside) now.set(from, to);
  /** The folders that the code of a file came from. */
  const cameFrom = new Map([...plan.files].map(([from, to]) => [to, [dirname(from)]]));
  for (const { from, to } of plan.moves)
    cameFrom.set(to, [...(cameFrom.get(to) ?? [dirname(to)]), dirname(from)]);
  const found = [];
  for (const [name, { file, text }] of files) {
    if (!isOurs(name)) continue;
    const folders = cameFrom.get(name) ?? [dirname(name)];
    text.split("\n").forEach((line, i) => {
      for (const [old] of line.matchAll(/(?<![\w/.-])[\w-]+(\.[\w-]+)*\.(tsx?|css|json|mjs)\b/g)) {
        const to = folders.map((folder) => now.get(join(folder, old))).find(Boolean);
        if (to && (dirname(to) !== dirname(name) || basename(to) !== old))
          found.push({ file, line: i + 1, old, now: to.replace(/^src\//, "") });
      }
    });
  }
  return found;
}
