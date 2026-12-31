// Makes the moves of a plan. It gives the new texts and writes nothing itself.
//
// A declaration moves as its own piece of text, with the comment above it. Of all other code only two things are written new:
// imports and `export … from` that name something that moved, and a path in `vi.mock("…")`, `import("…")` or `new URL("…")`.
// What did not move keeps its own text, letter for letter. What is moved already is left alone, so a second run does nothing.
import ts from "typescript";
import { copyOf, fail, isOurs } from "./files.mjs";
import { hiddenIn } from "./hidden.mjs";
import { edited, splitBy } from "./plan.mjs";
import {
  codeOf,
  eachName,
  elementsOf,
  isInType,
  isWay,
  namesOf,
  partsOf,
  pathsIn,
  specifierOf,
  targetIn,
  wayTo,
} from "./tree.mjs";

const WIDTH = 100;

/** The order of Biome: letter by letter, a capital before the same small letter. */
export function byName(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const [p, q] = [a[i].toLowerCase(), b[i].toLowerCase()];
    if (p !== q) return p < q ? -1 : 1;
    return a[i] < b[i] ? -1 : 1;
  }
  return a.length - b.length;
}

/** One import or `export … from` as text. Of names that are all types the whole line is one, so nothing is loaded for it. */
function printed(word, names, from) {
  // Biome sorts them by the name that this file uses.
  const sorted = [...names].sort((a, b) => byName(a.as, b.as));
  const all = sorted.every(({ type }) => type);
  const each = sorted.map(
    ({ name, as, type }) =>
      `${type && !all ? "type " : ""}${name}${name === as ? "" : ` as ${as}`}`,
  );
  const start = all ? `${word} type` : word;
  const line = `${start} { ${each.join(", ")} } from "${from}";`;
  if (line.length <= WIDTH) return line;
  return `${start} {\n${each.map((one) => `  ${one},\n`).join("")}} from "${from}";`;
}

/** What is above a statement: empty lines and comments. */
const above = (node) => node.getFullText().slice(0, node.getStart() - node.getFullStart());

/** Ways right below each other, that may stand in another order: a new row begins at a comment, code or a style sheet. */
function rowsOf(source) {
  const rows = [];
  let last;
  for (const node of source.statements) {
    if (isWay(node)) {
      const isBare = ts.isImportDeclaration(node) && !node.importClause;
      const joins =
        last && last.kind === node.kind && !isBare && !last.isBare && above(node) === "\n";
      if (joins) rows.at(-1).push(node);
      else rows.push([node]);
      last = { kind: node.kind, isBare };
    } else last = undefined;
  }
  return rows;
}

/** The new text of a row: `lines` are those that stay as they are, `fresh` the ones that have to find their place. */
function rowOf(lines, fresh) {
  const row = [...lines];
  for (const one of fresh) {
    const same = row.findIndex(({ from }) => from === one.from);
    if (same >= 0) {
      const { names } = row[same];
      if (!names) fail(`An import of another form of ${one.from}`);
      const all = [...names, ...one.names.filter((n) => !names.some(({ as }) => as === n.as))];
      row[same] = { ...one, names: all, text: printed(one.word, all, one.from) };
      continue;
    }
    const isNear = one.from.startsWith(".");
    const at = row.findIndex(({ from }) =>
      isNear
        ? from.startsWith(".") && byName(from, one.from) > 0
        : from.startsWith(".") || byName(from, one.from) > 0,
    );
    row.splice(at < 0 ? row.length : at, 0, one);
  }
  return row.map(({ text }) => text).join("\n");
}

/**
 * The files after the run, and what was done to each. `plan` comes from `planOf`.
 */
export function move(files, plan) {
  const code = codeOf(files);
  const after = copyOf(files);
  const notes = [];
  /** See `readThrough`. */
  let through;

  for (const [from, to] of plan.files) {
    if (files.has(from) && files.has(to)) fail(`Both ${from} and ${to} are there`);
    if (!files.has(from) && !files.has(to)) fail(`Too old: ${from} is gone`);
  }
  const hidden = [...files.keys()].filter(isOurs).flatMap((file) => hiddenIn(code, file, plan));
  if (hidden.length > 0) fail(`Paths that this cannot write new:\n  ${hidden.join("\n  ")}`);
  /** What still has to go. Of each move all names are at the old place, or all are at the new one. */
  const todo = plan.moves.filter(({ from, to, names }) => {
    const has = (file) => {
      const all = new Set(
        files.has(file) ? code.sources.get(file).statements.flatMap(namesOf) : [],
      );
      return names.filter((one) => all.has(one));
    };
    const [here, there] = [has(from), has(to)];
    if (here.length === 0 && there.length === names.length) return false;
    if (there.length > 0) fail(`${to} has ${there} already`);
    if (plan.aboutOf(to) && files.has(to)) fail(`${to} is there already`);
    if (!plan.aboutOf(to) && !files.has(to)) fail(`Too old: ${to} is gone`);
    if (here.length === names.length) return true;
    return fail(`Too old: ${from} has no ${names.filter((one) => !here.includes(one))}`);
  });

  /** Where a name is after the run, and how it is called there. */
  const homeOf = (file, via, name, element) => {
    if (!plan.skips(file, via)) return { place: plan.placeOf(via, name), name };
    const made = code.broughtBy(element);
    if (made.isGone || !files.has(made.file))
      fail(`${file} takes ${name}, and the barrel has none`);
    return { place: plan.placeOf(made.file, made.real), name: made.real };
  };

  /** What this code uses of the top of its file, each once: `{ place, name, as, type }`. */
  const usedBy = (statements, file) => {
    const used = new Map();
    for (const statement of statements) {
      eachName(statement, (node) => {
        const what = code.meaningOf(node);
        if (what?.kind !== "own" && what?.kind !== "brought") return;
        const isOwn = what.kind === "own";
        const as = isOwn ? node.text : what.as;
        if (!used.has(as)) {
          const home = isOwn
            ? { place: plan.placeOf(file, what.real), name: what.real }
            : { place: plan.placeOf(what.via, what.name), name: what.name };
          used.set(as, { ...home, as, isOwn, type: true, isMarked: what.type });
        }
        // Only a type when it is one, when it came in as one, or when every use of it is in a type.
        if (!isInType(node)) used.get(as).type = false;
      });
    }
    for (const one of used.values()) one.type ||= one.isMarked;
    return [...used.values()];
  };

  /** All that comes to a file, in the order of the plan, and what it uses of other files. */
  const comingTo = (to) => {
    const used = new Map();
    let text = "";
    for (const { from, names } of todo.filter((one) => one.to === to)) {
      const moved = code.sources
        .get(from)
        .statements.filter((node) => splitBy(namesOf(node), names));
      checkBetween(moved, from);
      const needs = usedBy(moved, from).filter(({ place }) => place !== to);
      const left = needs.filter(({ place, isOwn }) => isOwn && place === from);
      if (left.length > 0) fail(`${to} would need ${left.map(({ as }) => as)} of ${from}`);
      together(used, needs, to);
      const piece = moved.map((node) => node.getFullText()).join("");
      // What is at the very top of its file has no line break above it, and maybe the comment of the file. Only a new file can
      // begin with that.
      if (!piece.startsWith("\n") && (text || !plan.aboutOf(to)))
        fail(`${names[0]} is the first of ${from}: put that move first`);
      text += piece;
    }
    return { used: [...used.values()], text };
  };

  // The new files.
  for (const to of new Set(todo.map((one) => one.to))) {
    const gives = todo.filter((one) => one.to === to);
    const what = gives.map(({ from, names }) => `${names.join(", ")} of ${from}`).join(", ");
    notes.push({ file: to, what: `${plan.aboutOf(to) ? "new, with" : "gets"} ${what}` });
    if (!plan.aboutOf(to)) continue;
    const { used, text: moved } = comingTo(to);
    const lines = [...new Set(used.map(({ place }) => place))].map((place) => {
      const way = specifierOf(to, place);
      const taken = used.filter((one) => one.place === place);
      return { word: "import", from: way, names: taken, text: printed("import", taken, way) };
    });
    const top = [`/** ${plan.aboutOf(to)} */`, rowOf([], lines)].filter(Boolean).join("\n");
    // The first statement brings its own line break, and what was right below the imports an empty line too.
    const text = moved.replace(/^\n*/, "\n");
    const isScreen =
      gives.some(({ from }) => files.get(from).file.endsWith("x")) && /<\/|\/>/.test(text);
    after.set(to, { file: `${to}.ts${isScreen ? "x" : ""}`, text: `${top}\n${text}\n` });
  }

  for (const [file, source] of code.sources) {
    if (!isOurs(file)) continue;
    const home = plan.files.get(file) ?? file;
    const gone = todo.filter(({ from }) => from === file).flatMap(({ names }) => names);
    const { code: all } = partsOf(source);
    const stay = gone.length > 0 ? all.filter((node) => !splitBy(namesOf(node), gone)) : all;
    const comes = todo.some(({ to }) => to === file) ? comingTo(file) : undefined;
    const needs = new Map();
    if (gone.length > 0 || comes) together(needs, usedBy(stay, file), file);
    if (comes) together(needs, comes.used, file);
    const used = gone.length > 0 || comes ? [...needs.values()] : undefined;
    if (gone.length > 0) checkBetween(all, file);

    /** Pieces of the text that become something else, by where they are. */
    const cuts = [];
    if (comes) {
      const end = source.statements.at(-1).end;
      checkBetween([source.statements.at(-1)], file);
      cuts.push([end, end, comes.text]);
    }
    for (const node of all) {
      if (!stay.includes(node)) cuts.push([node.getFullStart(), node.end, ""]);
      else
        for (const [literal, way] of pathsOf(node, file, home))
          cuts.push([literal.getStart() + 1, literal.end - 1, way]);
    }

    const rows = rowsOf(source);
    const brought = new Set(
      rows
        .flat()
        .filter(ts.isImportDeclaration)
        .flatMap((node) => (elementsOf(node) ?? []).map(({ name }) => name.text)),
    );
    /** What the code of this file now needs of other files, and has no import of. */
    let extra = (used ?? []).filter(
      ({ as, isOwn, place }) => place !== file && (isOwn || (comes && !brought.has(as))),
    );
    if (extra.length > 0 && !rows[0]?.every(ts.isImportDeclaration))
      fail(`${file} has no imports to add to`);
    for (const row of rows) {
      const lines = [];
      const fresh = [];
      for (const node of row) {
        const word = ts.isImportDeclaration(node) ? "import" : "export";
        const from = node.moduleSpecifier.text;
        const via = wayTo(files, file, from);
        const elements = elementsOf(node);
        if (!elements) {
          // `import * as x`, `export *`, `import x`, `import "./x.css"`: only the way can change.
          if (plan.skips(file, via)) fail(`${file} takes the whole of ${via}`);
          if (plan.gave(via)) checkWhole(node, file, via);
          const way =
            home === file && !plan.files.has(via)
              ? from
              : specifierOf(home, plan.placeOf(via, "*"));
          const text = node.getText().replace(node.moduleSpecifier.getText(), () => `"${way}"`);
          lines.push({ from: way, text });
          continue;
        }
        const taken = elements.flatMap((element) => {
          const name = (element.propertyName ?? element.name).text;
          const isType =
            element.isTypeOnly || (word === "import" ? node.importClause : node).isTypeOnly;
          const as = element.name.text;
          const need = used?.find((one) => one.as === as);
          // What a file only needed for the code that leaves it goes out.
          if (used && word === "import" && !need) return [];
          const at = homeOf(file, via, name, element);
          // It came to this file itself.
          if (comes && word === "import" && at.place === home) return [];
          return [{ ...at, as, type: need ? need.type : isType, isType }];
        });
        const isSame = (place) => place === via && home === file;
        const kept =
          taken.length === elements.length &&
          taken.every(({ place, type, isType }) => isSame(place) && type === isType);
        if (kept) {
          lines.push({ word, from, names: taken, text: node.getText() });
          continue;
        }
        for (const place of new Set(taken.map((one) => one.place))) {
          const way = isSame(place) ? from : specifierOf(home, place);
          const names = taken.filter((one) => one.place === place);
          (way === from ? lines : fresh).push({
            word,
            from: way,
            names,
            text: printed(word, names, way),
          });
        }
      }
      for (const place of new Set(extra.map((one) => one.place))) {
        const way = specifierOf(home, place);
        const names = extra.filter((one) => one.place === place);
        fresh.push({ word: "import", from: way, names, text: printed("import", names, way) });
      }
      extra = [];
      const [first, last] = [row[0], row.at(-1)];
      const text = rowOf(lines, fresh);
      if (text === "" && above(first).trim()) fail(`No imports left below the comment in ${file}`);
      if (text !== source.text.slice(first.getStart(), last.end)) {
        cuts.push([text ? first.getStart() : first.getFullStart(), last.end, text]);
        const ways = fresh.map(({ from }) => from);
        notes.push({ file: home, what: `${row.length} lines, new: ${ways.join(" ") || "none"}` });
      }
    }

    let { text } = source;
    for (const [start, end, is] of cuts.sort(([a], [b]) => b - a))
      text = text.slice(0, start) + is + text.slice(end);
    // What left can have been the first statement: the empty line below the imports stays.
    if (gone.length > 0) text = withGap(text, rows, source, stay);
    if (home !== file) {
      after.delete(file);
      notes.push({ file: home, what: `was ${file}` });
    }
    const name = files.get(file).file.replace(file, () => home);
    if (text !== source.text || home !== file) after.set(home, { file: name, text });
  }
  applyEdits(after, plan, notes);
  return { files: after, notes };

  /**
   * Somebody takes the whole of a file that gives something away. With `* as town` that is fine as long as nobody reads what moves
   * as `town.Hero`, also not in a third file that has `town` from this one. Any other whole hands all of it on, so there it stops.
   */
  function checkWhole(way, file, via) {
    const clause = ts.isImportDeclaration(way) ? way.importClause?.namedBindings : way.exportClause;
    const isNamed = clause && (ts.isNamespaceImport(clause) || ts.isNamespaceExport(clause));
    if (!isNamed || way.importClause?.name) fail(`${file} takes the whole of ${via}`);
    const read = readThrough().find((one) => one.via === via);
    if (read) fail(`${file} takes the whole of ${via}, and ${read.file} reads ${read.name} there`);
  }

  /**
   * Every name that moves and is read as a part of a whole file, such as `town.Hero`. And when a value moves, every use of that
   * whole but `town.x`: who walks through all of it, or takes it apart, would find one less. Worked out once.
   */
  function readThrough() {
    if (through) return through;
    through = [];
    const givesValue = new Set(
      plan.moves
        .filter(({ from, names }) =>
          code.sources
            .get(from)
            ?.statements.some(
              (node) =>
                !ts.isInterfaceDeclaration(node) &&
                !ts.isTypeAliasDeclaration(node) &&
                splitBy(namesOf(node), names),
            ),
        )
        .map(({ from }) => from),
    );
    const isDot = (up, left) =>
      (ts.isPropertyAccessExpression(up) && up.expression === left) ||
      (ts.isQualifiedName(up) && up.left === left);
    for (const [file, source] of code.sources) {
      if (!isOurs(file)) continue;
      for (const statement of partsOf(source).code) {
        eachName(statement, (node) => {
          const what = code.meaningOf(node);
          if (what?.kind !== "brought") return;
          const up = node.parent;
          const isPart =
            (ts.isPropertyAccessExpression(up) && up.name === node) ||
            (ts.isQualifiedName(up) && up.right === node);
          if (what.real === "*") {
            const whole = isPart ? up : node;
            if (givesValue.has(what.file) && !isInType(node) && !isDot(whole.parent, whole))
              through.push({ file, via: what.file, name: "all" });
          } else if (isPart && plan.placeOf(what.via, what.name) !== what.via)
            through.push({ file, via: what.via, name: what.name });
        });
      }
    }
    return through;
  }

  /** The paths in a statement that have to change, with what they become. */
  function pathsOf(node, file, home) {
    return pathsIn(node).flatMap((literal) => {
      const ending = /\.tsx?$/.exec(literal.text)?.[0] ?? "";
      const to = targetIn(files, file, literal.text.slice(0, literal.text.length - ending.length));
      const whole = to ?? wayTo(files, file, literal.text);
      if (to && (plan.skips(file, to) || plan.gave(to)))
        fail(`${file} takes ${to} in ${literal.parent.getText()}`);
      if (home === file && !plan.files.has(whole)) return [];
      return [[literal, specifierOf(home, plan.placeOf(whole, "*")) + (to ? ending : "")]];
    });
  }
}

/** Adds what some code uses to what other code of the same file uses. One name can only be one thing there. */
function together(used, more, file) {
  for (const one of more) {
    const known = used.get(one.as);
    if (!known) {
      used.set(one.as, one);
      continue;
    }
    if (known.place !== one.place || known.name !== one.name)
      fail(`${file} would have two things called ${one.as}`);
    // Only a type when it is one for both. Who has it at the top of its own file does not import it yet.
    used.set(one.as, { ...known, type: known.type && one.type, isOwn: known.isOwn && one.isOwn });
  }
}

/** A comment on the line of a statement belongs to the next one for TypeScript, and would go the wrong way. */
function checkBetween(statements, file) {
  for (const node of statements) {
    const next = node.getSourceFile().text.slice(node.end).split("\n")[0];
    if (next.trim()) fail(`Behind a statement in ${file}: ${next}`);
  }
}

/** One empty line between the imports and the code. */
function withGap(text, rows, source, stay) {
  const first = stay.find((node) => node.pos >= (rows[0]?.at(-1).end ?? 0));
  if (!first || rows.length === 0 || first.getFullText().startsWith("\n\n")) return text;
  const at = text.indexOf(first.getFullText());
  if (at < 0 || source.text.indexOf(first.getFullText()) < 0)
    fail(`Where does the code of ${source.fileName} begin?`);
  return `${text.slice(0, at)}\n${text.slice(at)}`;
}

function applyEdits(after, plan, notes) {
  for (const edit of plan.edits) {
    const known = after.get(edit.file) ?? fail(`Too old: ${edit.file} is gone`);
    const tree = ts.createSourceFile(known.file, known.text, ts.ScriptTarget.ES2022, true);
    const node = tree.statements.find((one) =>
      edit.in === "top" ? isWay(one) : !isWay(one) && namesOf(one).includes(edit.in),
    );
    if (!node) fail(`Too old: ${edit.file} has no ${edit.in}`);
    const [from, to] = [node.getFullStart(), edit.in === "top" ? node.getStart() : node.end];
    const text = known.text.slice(from, to);
    // Made already. The new text can have the old one in it: `export const A` has `const A`.
    if (text.includes(edit.is) && !text.replaceAll(edit.is, "").includes(edit.was)) continue;
    const now = known.text.slice(0, from) + edited(text, edit) + known.text.slice(to);
    after.set(edit.file, { ...known, text: now });
    notes.push({ file: edit.file, what: `${edit.in}: "${edit.was}" is now "${edit.is}"` });
  }
}
