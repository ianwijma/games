// Part U5 of the refactor of Crime or Die: the moves that end the small imports the wrong way, such as `shops/` that takes a
// price from `play/`. Each of its two parts ran once, kept to read. It began as a copy of `traffic-shops-circles.mjs`, and can
// move whole files too.
//
//   node scripts/refactor/wrong-way-imports.mjs shops                 moves the code, on the tree from before the move
//   node scripts/refactor/wrong-way-imports.mjs shops --verify <ref>  checks that the code of that commit only moved, see
//                                                                     "The proof"
//   node scripts/refactor/wrong-way-imports.mjs host …                the same for the second part: the host, and types
//
// It reads the code as a tree. A declaration moves as its own piece of text, with the comment above it. A whole file keeps all
// of its text but for the paths in its imports. Of the files that used what moved, only the imports that name it are written
// new.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const GAME = "games/crime-or-die";
const WIDTH = 100;

const fail = (why) => {
  throw new Error(why);
};

/**
 * `files`: files that move as they are, from and to. `moves`: declarations that go to a new file. `byHand`: statements with an
 * edit that is no move, each with its file, and a test by its title. They are not compared, the rest of their files is.
 */
const PARTS = {
  shops: {
    files: [
      ["src/play/company", "src/shops/company"],
      ["src/play/squares", "src/shops/squares"],
      ["src/play/garages", "src/shops/garages"],
    ],
    moves: [
      {
        from: "src/play/law",
        to: "src/shops/lawconsts",
        about: "The numbers of the police that shops need too. The others are in `play/law.ts`.",
        names: ["GUN", "KNOWN", "RESPRAY"],
      },
      {
        from: "src/traffic/hollows",
        to: "src/drive/surface",
        about: "The ground under a car or under somebody on foot.",
        names: ["Surface"],
      },
    ],
    byHand: [],
  },
  host: {
    files: [],
    moves: [
      {
        from: "src/designer/shelf",
        to: "src/level/mapparts",
        about:
          "Which settings decide the map, for the host and for the presets in `designer/shelf.ts`.",
        names: ["mapPart", "sameMap"],
      },
      {
        from: "src/play/upgrades",
        to: "src/shops/upids",
        about:
          "The names of what gets better for good in a safehouse. What each does is in `play/upgrades.ts`.",
        names: ["OWN", "SHARED", "OwnUp", "SharedUp", "UpId"],
      },
      {
        from: "src/play/supplies",
        to: "src/shops/finds",
        about:
          "The names of what somebody can find, on the street or in a machine. The rules are in `play/supplies.ts`.",
        names: ["FINDS", "Find"],
      },
      {
        from: "src/designer/top",
        to: "src/play/daynow",
        about: "What the screen and the sound have to know about the day.",
        names: ["DayNow"],
      },
    ],
    // `newSeed` had `Math.random` as a default. The host has its own dice, so it takes `seedFrom`, which has no default.
    byHand: [
      "src/designer/surprise WORDS",
      "src/designer/surprise newSeed",
      "src/level/seeds WORDS",
      "src/level/seeds seedFrom",
      "src/room/cities seedOf",
      // New: it pins what the old code gave.
      "src/room/workday.test the seeds of a world with Random never change",
    ],
  },
};
const [PART, HOW, REF] = process.argv.slice(2);
const { files: whole, moves: MOVES, byHand: BY_HAND } = PARTS[PART] ?? fail("shops or host?");
const FILES = new Map(whole);
const isCode = (file) => /(?<!\.d)\.tsx?$/.test(file);
const bare = (file) => file.replace(/\.tsx?$/, "");
const isType = (node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);

/** `src/play/law GUN` to its new file. */
const GOES_TO = new Map(
  MOVES.flatMap(({ from, to, names }) => names.map((name) => [`${from} ${name}`, to])),
);
/** Where a name of a file is after the move. */
const placeOf = (file, name) => GOES_TO.get(`${file} ${name}`) ?? FILES.get(file) ?? file;

/** The names that a statement declares. */
function namesOf(node) {
  if (!ts.isVariableStatement(node)) return node.name?.text ? [node.name.text] : [];
  const inside = (name) =>
    ts.isIdentifier(name)
      ? [name.text]
      : name.elements.flatMap((one) => (ts.isOmittedExpression(one) ? [] : inside(one.name)));
  return node.declarationList.declarations.flatMap((one) => inside(one.name));
}
/** Whether these names of one statement move. All of them do, or none. */
function goes(names, list) {
  const some = names.filter((name) => list.includes(name));
  if (some.length > 0 && some.length < names.length) fail(`Only a part would move: ${names}`);
  return some.length > 0;
}

/** Which file an import means, as `src/shops/kinds`. A package keeps its own name. */
const targetOf = (file, specifier) =>
  specifier.startsWith(".") ? path.posix.join(path.posix.dirname(file), specifier) : specifier;
function specifierOf(file, target) {
  const way = path.posix.relative(path.posix.dirname(file), target);
  return way.startsWith(".") ? way : `./${way}`;
}

/** The code of the game now, tests too: the name without its ending, then where it is and its text. */
function filesNow() {
  const files = new Map();
  for (const dir of ["src", "cli"]) {
    for (const found of readdirSync(path.join(ROOT, GAME, dir), { recursive: true }).sort()) {
      const file = `${dir}/${found.split(path.sep).join("/")}`;
      if (isCode(file))
        files.set(bare(file), { file, text: readFileSync(path.join(ROOT, GAME, file), "utf8") });
    }
  }
  return files;
}

/** The files as trees that know what each name in them is. Every file on its own: what another one holds is not asked. */
function treesOf(files) {
  const trees = new Map(
    [...files].map(([name, { file, text }]) => [
      name,
      ts.createSourceFile(`/${file}`, text, ts.ScriptTarget.ES2022, true),
    ]),
  );
  const byPath = new Map([...trees.values()].map((tree) => [tree.fileName, tree]));
  const options = {
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    noLib: true,
    noResolve: true,
    types: [],
  };
  const program = ts.createProgram([...byPath.keys()], options, {
    ...ts.createCompilerHost(options),
    fileExists: (at) => byPath.has(at),
    readFile: (at) => byPath.get(at)?.text,
    getSourceFile: (at) => byPath.get(at),
  });
  return { trees, checker: program.getTypeChecker() };
}

function symbolOf(checker, node) {
  if (ts.isShorthandPropertyAssignment(node.parent)) {
    return checker.getShorthandAssignmentValueSymbol(node.parent);
  }
  if (ts.isExportSpecifier(node.parent) && !node.parent.parent.parent.moduleSpecifier) {
    return checker.getExportSpecifierLocalTargetSymbol(node.parent);
  }
  return checker.getSymbolAtLocation(node);
}

/** What an import brings in under one name. Undefined for a node that is not such a name. */
function broughtBy(node, file) {
  if (!ts.isImportSpecifier(node) && !ts.isNamespaceImport(node) && !ts.isImportClause(node))
    return;
  let clause = node;
  while (!ts.isImportClause(clause)) clause = clause.parent;
  const name = ts.isImportSpecifier(node)
    ? (node.propertyName ?? node.name).text
    : ts.isNamespaceImport(node)
      ? "*"
      : "default";
  const type = clause.isTypeOnly || (ts.isImportSpecifier(node) && node.isTypeOnly);
  return { from: targetOf(file, clause.parent.moduleSpecifier.text), name, type };
}

/** What a name means when it comes from the top of its file. Undefined for a local one and a property. */
function meaningOf(checker, node, source, file) {
  const at = symbolOf(checker, node)?.declarations?.[0];
  if (at?.getSourceFile() !== source) return;
  const brought = broughtBy(at, file);
  if (brought) return brought;
  let top = at;
  while (ts.isBindingElement(top) || ts.isBindingPattern(top)) top = top.parent;
  if (ts.isVariableDeclaration(top)) top = top.parent.parent;
  return top.parent === source ? { from: file, name: node.text, type: isType(top) } : undefined;
}

/** Calls `see` for every name in a piece of code. */
function eachName(node, see) {
  if (ts.isIdentifier(node)) see(node);
  ts.forEachChild(node, (inner) => eachName(inner, see));
}

// --- The move

/** The order of Biome: letter by letter, a capital before the same small letter. */
function byName(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const [p, q] = [a[i].toLowerCase(), b[i].toLowerCase()];
    if (p !== q) return p < q ? -1 : 1;
    return a[i] < b[i] ? -1 : 1;
  }
  return a.length - b.length;
}

/** One import as text. `names`: each with whether it is only a type. */
function printed(names, from) {
  const sorted = [...names].sort(([a], [b]) => byName(a, b));
  const all = sorted.every(([, type]) => type);
  const each = sorted.map(([name, type]) => (type && !all ? `type ${name}` : name));
  const start = all ? "import type" : "import";
  const line = `${start} { ${each.join(", ")} } from "${from}";`;
  const long = `${start} {\n${each.map((one) => `  ${one},\n`).join("")}} from "${from}";`;
  return line.length <= WIDTH ? line : long;
}

/** An import as the names it takes, or undefined when it is of another form: `import * as`, `import x`, `import "./x"`. */
function namesIn(node) {
  const { importClause: clause } = node;
  const named = clause?.namedBindings;
  if (!clause || clause.name || !named || !ts.isNamedImports(named)) return;
  return named.elements.map((one) => ({
    name: one.name.text,
    of: (one.propertyName ?? one.name).text,
    type: clause.isTypeOnly || one.isTypeOnly,
  }));
}

function move() {
  const files = filesNow();
  if ([...FILES.values(), ...MOVES.map(({ to }) => to)].some((to) => files.has(to)))
    fail("Already moved");
  const { trees, checker } = treesOf(files);
  /** What these statements use of the top of their file, at its new place: place, then name, then whether it is a type. */
  const usedBy = (statements, file) => {
    const used = new Map();
    for (const statement of statements) {
      eachName(statement, (node) => {
        const what = meaningOf(checker, node, trees.get(file), file);
        if (!what) return;
        const place = placeOf(what.from, what.name);
        if (!used.has(place)) used.set(place, new Map());
        used.get(place).set(what.name, what.type);
      });
    }
    return used;
  };

  const written = new Map();
  for (const { from, to, about, names } of MOVES) {
    const moved = trees.get(from).statements.filter((node) => goes(namesOf(node), names));
    const found = moved.flatMap(namesOf);
    if (found.length !== names.length) fail(`Not all of ${names} is in ${from}`);
    const used = usedBy(moved, from);
    if (used.has(from)) fail(`${to} would need ${[...used.get(from).keys()]} of ${from}`);
    used.delete(to);
    const imports = [...used]
      .map(([place, all]) => [specifierOf(to, place), all])
      .sort(([a], [b]) => byName(a, b))
      .map(([place, all]) => printed(all, place));
    const code = moved.map((node) => node.getFullText()).join("");
    const top = [`/** ${about} */`, ...imports].join("\n");
    // The first statement brings its own line break, and what was right below the imports an empty line too.
    written.set(to, { file: `${to}.ts`, text: `${top}\n${code.replace(/^\n*/, "\n")}\n` });
  }

  for (const [file, source] of trees) {
    const own = MOVES.find(({ from }) => from === file);
    const home = FILES.get(file) ?? file;
    const isImport = ts.isImportDeclaration;
    const imports = source.statements.filter(isImport);
    /** The path of an import after the move, for one name in it. */
    const wayTo = (node, name) => {
      const from = node.moduleSpecifier.text;
      if (!from.startsWith(".")) return from;
      const [target, place] = [targetOf(file, from), placeOf(targetOf(file, from), name)];
      return home === file && target === place ? from : specifierOf(home, place);
    };
    const changes = (node) =>
      (namesIn(node) ?? [{ of: "*" }]).some(
        ({ of }) => wayTo(node, of) !== node.moduleSpecifier.text,
      );
    if (!own && home === file && !imports.some(changes)) continue;

    // A line such as "use client" stands above the imports, and stays there with the comment at the top.
    const isTop = (node) => ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression);
    const rest = source.statements.filter((node) => !isImport(node) && !isTop(node));
    const stay = own ? rest.filter((node) => !goes(namesOf(node), own.names)) : rest;
    const text = source.getFullText();
    if (imports.at(-1).end !== rest[0].getFullStart()) fail(`Imports in the middle of ${file}`);
    const used = own && usedBy(stay, file);

    /** Every import: where from, and its text. One that takes nothing that moves keeps its own. */
    const lines = [];
    const fresh = [];
    for (const [i, node] of imports.entries()) {
      if (i > 0 && node.getFullText() !== `\n${node.getText()}`) fail(`Between imports: ${file}`);
      const from = node.moduleSpecifier.text;
      const list = namesIn(node);
      if (!list) {
        if (changes(node)) fail(`An import of another form in ${file}: ${node.getText()}`);
        lines.push({ from, text: node.getText() });
        continue;
      }
      // What a file only needed for the code that leaves it goes out.
      const needed = list.filter(
        ({ name, of }) => !own || used.get(placeOf(targetOf(file, from), of))?.has(name),
      );
      if (needed.length === list.length && !changes(node)) {
        lines.push({ from, text: node.getText() });
        continue;
      }
      if (needed.some(({ name, of }) => name !== of)) fail(`Renamed in ${file}`);
      for (const way of new Set(needed.map(({ of }) => wayTo(node, of)))) {
        const taken = needed.filter(({ of }) => wayTo(node, of) === way);
        const pairs = taken.map(({ name, type }) => [name, type]);
        (way === from ? lines : fresh).push({ from: way, text: printed(pairs, way) });
      }
    }
    if (own && used.has(own.to)) {
      const place = specifierOf(file, own.to);
      fresh.push({ from: place, text: printed(used.get(own.to), place) });
    }
    for (const one of fresh) {
      if (lines.some(({ from }) => from === one.from)) fail(`Two of ${one.from} in ${file}`);
      const at = lines.findIndex(({ from }) => from.startsWith(".") && byName(from, one.from) > 0);
      lines.splice(at < 0 ? lines.length : at, 0, one);
    }
    const kept = stay.map((node) => node.getFullText()).join("");
    // What left can have been the first statement: the empty line below the imports stays.
    const code = own ? kept.replace(/^\n*/, "\n\n") : kept;
    const head = text.slice(0, imports[0].getStart());
    const end = text.slice(source.statements.at(-1).end);
    const all = lines.map((line) => line.text).join("\n");
    const name = files.get(file).file.replace(file, home);
    written.set(home, { file: name, text: head + all + code + end });
  }
  for (const { file, text } of written.values()) {
    const at = path.join(ROOT, GAME, file);
    if (!files.has(bare(file)) && existsSync(at)) fail(`${file} is there already`);
    writeFileSync(at, text);
  }
  for (const from of FILES.keys()) unlinkSync(path.join(ROOT, GAME, files.get(from).file));
  console.log(`Written: ${written.size} files.\n${[...written.keys()].join("\n")}`);
}

// --- The proof

// Compared for every file in `src/` and `cli/`, tests too, with FILES and MOVES applied to the old commit first:
//   - every statement that is not an import, with its comment, character for character and in its order;
//   - what every name in it means: the file it comes from, whichever way its path is written, its name there, and whether it
//     is only a type;
//   - the names every file imports, also those it does not use, and what is above the first import.
// And of the order in which files run when they load, with each file that is not a test as the first one:
//   - a file runs after every file it takes values from, unless the two were in one circle of the old commit and still are;
//   - the files of such a circle run in the same order as before.
// Not compared: the order in which all other files run, a name behind `import()` or `export … from` (the types see to those),
// the comment above the imports of a new file, and the statements under `byHand`. In a file with one of those, an import of one
// of them is not compared either.

const say = ({ from, name, type }) => `${from} ${name}${type ? " (type)" : ""}`;
/** Where what moved came from: so both sides call a thing by its old name. */
const CAME_FROM = new Map(
  MOVES.flatMap(({ from, to, names }) => names.map((name) => [`${to} ${name}`, from])),
);
const OLD_FILE = new Map([...FILES].map(([from, to]) => [to, from]));
const old = (what) => ({
  ...what,
  from: CAME_FROM.get(`${what.from} ${what.name}`) ?? OLD_FILE.get(what.from) ?? what.from,
});

/** Per file its statements in order, each with its text and what its names mean, and what the file imports. */
function read(files) {
  const { trees, checker } = treesOf(files);
  const out = new Map();
  for (const [file, source] of trees) {
    const pieces = [];
    const imports = new Set();
    for (const node of source.statements) {
      if (ts.isImportDeclaration(node) && node.importClause) {
        const { name: whole, namedBindings: named } = node.importClause;
        const each = named && ts.isNamedImports(named) ? named.elements : named ? [named] : [];
        const add = (as, by) => imports.add(`${as} = ${say(old(broughtBy(by, file)))}`);
        if (whole) add(whole.text, node.importClause);
        for (const one of each) add(one.name.text, one);
        continue;
      }
      const names = [];
      eachName(node, (inner) => {
        const what = meaningOf(checker, inner, source, file);
        names.push(`${inner.text} = ${what ? say(old(what)) : "local"}`);
      });
      const title = node.expression?.arguments?.[0]?.text;
      pieces.push({ declares: namesOf(node), title, text: node.getFullText(), names });
    }
    const first = source.statements[0];
    const head = first ? source.getFullText().slice(0, first.getStart()) : "";
    out.set(file, { pieces, imports, head: first && ts.isImportDeclaration(first) ? head : "" });
  }
  return out;
}

/** The old files as they should be after the move. */
function moved(before) {
  const due = new Map([...before].map(([file, all]) => [FILES.get(file) ?? file, all]));
  for (const { from, to, about, names } of MOVES) {
    const taken = due.get(from);
    const isMoved = (piece) => goes(piece.declares, names);
    const pieces = taken.pieces.filter(isMoved);
    if (pieces.flatMap((piece) => piece.declares).length !== names.length) fail(`Not all: ${to}`);
    // One empty line above the first one. Without imports the comment at the top of the file belongs to it as well.
    const [first, ...others] = pieces;
    const hasImports = pieces.some((piece) =>
      piece.names.some((one) => !one.endsWith("= local") && !one.includes(` = ${from} `)),
    );
    const above = hasImports ? "" : `/** ${about} */`;
    const text = above + first.text.replace(/^\n*/, "\n\n");
    due.set(to, { pieces: [{ ...first, text }, ...others] });
    const [top, ...below] = taken.pieces.filter((piece) => !isMoved(piece));
    const topText = top.text.replace(/^\n*/, "\n\n");
    due.set(from, { ...taken, pieces: [{ ...top, text: topText }, ...below] });
  }
  // A file that gave or got code imports exactly what its code uses of other files.
  for (const file of MOVES.flatMap(({ from, to }) => [from, to])) {
    const { pieces, head } = due.get(file);
    const own = new Set(pieces.flatMap((piece) => piece.declares));
    const uses = pieces.flatMap((piece) => piece.names).filter((one) => !one.endsWith("= local"));
    const imports = new Set(uses.filter((one) => !own.has(one.split(" = ")[0])));
    due.set(file, { pieces, imports, head });
  }
  return due;
}

/** A file without its statements under `byHand` and its imports of those. One that is new has nothing else. */
function withoutHand(file, all) {
  if (!BY_HAND.some((one) => one.startsWith(`${file} `))) return all;
  const { pieces, imports, head } = all ?? { pieces: [], imports: [] };
  const isHand = ({ declares, title }) =>
    [...declares, title].some((name) => BY_HAND.includes(`${file} ${name}`));
  return {
    pieces: pieces.filter((piece) => !isHand(piece)),
    imports: new Set([...imports].filter((one) => !BY_HAND.includes(one.split(" = ")[1]))),
    head,
  };
}

function compareCode(due, found) {
  const wrong = [];
  let count = 0;
  for (const file of new Set([...due.keys(), ...found.keys()])) {
    const [a, b] = [due, found].map((all) => withoutHand(file, all.get(file)));
    if (!a || !b) {
      wrong.push(`${file}: ${a ? "is gone" : "is new"}`);
      continue;
    }
    if (a.head !== undefined && a.head !== b.head) wrong.push(`${file}: another text at the top`);
    for (const one of a.imports) if (!b.imports.has(one)) wrong.push(`${file}: no import ${one}`);
    for (const one of b.imports) if (!a.imports.has(one)) wrong.push(`${file}: imports ${one}`);
    for (let i = 0; i < Math.max(a.pieces.length, b.pieces.length); i++) {
      const [p, q] = [a.pieces[i], b.pieces[i]];
      count++;
      if (p?.text !== q?.text) {
        const show = (piece) => piece?.text.trim().slice(0, 200) ?? "(nothing)";
        wrong.push(`${file}, statement ${i + 1}, should be:\n${show(p)}\nbut is:\n${show(q)}`);
        break;
      }
      const k = p.names.findIndex((one, at) => one !== q.names[at]);
      if (k >= 0) {
        const name = p.declares.join(", ") || `statement ${i + 1}`;
        wrong.push(`${file}, ${name}: should use ${p.names[k]}, but uses ${q.names[k]}`);
      }
    }
  }
  return { wrong, count };
}

/** Which files each file loads, in the order of its imports, and which of those it takes a value from. */
function loadsOf(files) {
  const loads = new Map();
  for (const [name, { file, text }] of files) {
    const list = [];
    for (const node of ts.createSourceFile(file, text, ts.ScriptTarget.ES2022).statements) {
      const isExport = ts.isExportDeclaration(node);
      if ((!ts.isImportDeclaration(node) && !isExport) || !node.moduleSpecifier) continue;
      if (isExport ? node.isTypeOnly : node.importClause?.isTypeOnly) continue;
      const to = targetOf(name, node.moduleSpecifier.text);
      const place = [to, `${to}/index`].find((one) => files.has(one));
      if (place) list.push(place);
    }
    loads.set(name, list);
  }
  return loads;
}
/** The order in which files run when this one is loaded first: what a file imports runs before it, in the order it says. */
function orderFrom(first, loads) {
  const seen = new Set();
  const order = [];
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const next of loads.get(file)) visit(next);
    order.push(file);
  };
  visit(first);
  return order;
}
/** For every file in a circle the number of its circle. */
function circlesOf(loads) {
  const reach = new Map([...loads.keys()].map((file) => [file, new Set(orderFrom(file, loads))]));
  const circle = new Map();
  let count = 0;
  for (const [file, all] of reach) {
    if (circle.has(file)) continue;
    const same = [...all].filter((other) => other !== file && reach.get(other).has(file));
    if (same.length > 0) for (const one of [file, ...same]) circle.set(one, count);
    if (same.length > 0) count++;
  }
  return circle;
}

function compareOrder(before, now) {
  const newName = (file) => FILES.get(file) ?? file;
  const then = new Map([...loadsOf(before)].map(([a, all]) => [newName(a), all.map(newName)]));
  const loads = loadsOf(now);
  const [oldCircle, circle] = [circlesOf(then), circlesOf(loads)];
  const together = (all, a, b) => all.has(a) && all.get(a) === all.get(b);
  const wrong = new Set();
  let count = 0;
  for (const first of loads.keys()) {
    if (/\.test$/.test(first) || !then.has(first)) continue;
    count++;
    const order = orderFrom(first, loads);
    const at = new Map(order.map((file, k) => [file, k]));
    for (const file of order) {
      for (const from of loads.get(file)) {
        if (at.get(from) < at.get(file)) continue;
        if (together(oldCircle, file, from) && together(circle, file, from)) continue;
        wrong.add(`${file} runs before ${from}`);
      }
    }
    const inCircle = (list) => list.filter((file) => circle.has(file)).join(" ");
    if (inCircle(order) !== inCircle(orderFrom(first, then)))
      wrong.add(`With ${first} first, the files of a circle run in another order`);
  }
  return { wrong: [...wrong], count, circle, oldCircle };
}

/** The code of the game in a commit, as `filesNow` gives it. In one question to git: one for each file takes half a minute. */
function filesOf(ref) {
  const git = (what, input) => execFileSync("git", what, { cwd: ROOT, input, maxBuffer: 1 << 28 });
  const list = git(["ls-tree", "-r", "--name-only", ref, `${GAME}/src/`, `${GAME}/cli/`]);
  const paths = list.toString().split("\n").filter(isCode);
  const all = git(["cat-file", "--batch"], paths.map((at) => `${ref}:${at}\n`).join(""));
  const files = new Map();
  let from = 0;
  for (const at of paths) {
    // Every file comes as a line with its code, `blob` and its size, then its text and the end of a line.
    const line = all.indexOf("\n", from);
    const [, kind, size] = all.toString("utf8", from, line).split(" ");
    if (kind !== "blob") fail(`Git does not give ${at}`);
    const end = line + 1 + Number(size);
    const file = at.slice(GAME.length + 1);
    files.set(bare(file), { file, text: all.toString("utf8", line + 1, end) });
    from = end + 1;
  }
  return files;
}

function verify(ref) {
  const before = filesOf(ref);
  const now = filesNow();
  const code = compareCode(moved(read(before)), read(now));
  const order = compareOrder(before, now);
  const wrong = [...code.wrong, ...order.wrong];
  if (wrong.length > 0) {
    console.error(["Not the same.", ...wrong].join("\n"));
    process.exit(1);
  }
  console.log(`The same: ${code.count} statements in ${before.size} files, now in ${now.size}.`);
  if (BY_HAND.length > 0) console.log(`Not compared, edited by hand: ${BY_HAND.join(", ")}.`);
  console.log(
    `The order of loading is good from each of ${order.count} files. Files in a circle of values: ${order.oldCircle.size}, now ${order.circle.size}.`,
  );
}

if (HOW === "--verify") verify(REF ?? fail("Which commit?"));
else if (HOW) fail(`What is ${HOW}?`);
else move();
