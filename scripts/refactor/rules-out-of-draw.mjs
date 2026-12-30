// Part U4 of the refactor of Crime or Die: the rules that lived in `draw/` move down, so the host of a room takes nothing
// from there. Ran once, kept to read. It began as a copy of `traffic-shops-circles.mjs` (part U3).
//
//   node scripts/refactor/rules-out-of-draw.mjs <part>                 moves the code, on the tree from before the move
//   node scripts/refactor/rules-out-of-draw.mjs <part> --verify <ref>  checks that the code of that commit only moved, see
//                                                                      "The proof"
//
// The parts: `spots` is `diceOf` and `parkedIn`, `rides` is all that `Rides` stands on. Each is a pull request, in that order.
//
// It works in two steps. First `reshape`: the few edits that are no move, all of them listed right below. Then the moves:
// a declaration moves as its own piece of text, with the comment above it, and only the imports that name it are written new.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const GAME = "games/crime-or-die";
const WIDTH = 100;

// --- What changes

const [, , PART, ...ASKED] = process.argv;

/** `names`: what moves. `but`: all moves, except this. The comment at the top of the file goes along then. */
const SPOT_MOVES = [
  {
    from: "src/draw/meshes",
    to: "src/map/spotdice",
    about: "The dice of a spot on the map: what it looks like, and what somebody finds there.",
    names: ["diceOf"],
  },
  {
    from: "src/draw/props",
    to: "src/drive/parked",
    about: "Which car stands parked somewhere.",
    names: ["again", "PARKS", "parkedIn"],
  },
];
const RIDE_MOVES = [
  {
    from: "src/draw/track",
    to: "src/traffic/track",
    about:
      "The path of a line: where it is at any distance, how high, and how far apart its rails are.",
    names: ["Spot", "Track", "beside"],
  },
  {
    from: "src/draw/transit",
    to: "src/traffic/linecolours",
    about: "The colour of every line of trams, trains, the metro and buses.",
    names: ["LINES", "STRAIT", "lineColour"],
  },
  { from: "src/draw/routes", to: "src/traffic/routes", but: [] },
  { from: "src/draw/overbridge", to: "src/traffic/overbridge", but: [] },
  {
    from: "src/draw/rides",
    to: "src/traffic/rides",
    but: ["DrawnRides"],
    stays: "Draws what drives on the lines. Where all of it is comes from `traffic/rides.ts`.",
  },
  { from: "src/draw/rides.test", to: "src/traffic/rides.test", but: [] },
];

/** Members of the class `Rides` that draw. They go to a class on top of it, that stays in `draw/`. */
const DRAWS = ["out", "low", "at", "below", "draw"];

/** Other text, before the moves. Each old text is there exactly once. */
const SPOT_EDITS = [
  // Was private to its file, and is now used from another one.
  ["src/draw/props", "\nconst again = ", "\nexport const again = "],
  // The second `diceOf` with the same sum goes.
  [
    "src/traffic/works",
    "/** The same as in the drawing of a spot. */\nconst diceOf = (spot: number): number => ((spot * 37) % 101) / 101;\n",
    "",
  ],
  [
    "src/traffic/works",
    'import { type Haul, type HaulStop, haulOf, spotAt } from "./hauls";',
    'import { diceOf } from "../draw/meshes";\nimport { type Haul, type HaulStop, haulOf, spotAt } from "./hauls";',
  ],
];
const RIDE_EDITS = [
  // Was private to its file, and is now used from another one.
  ["src/draw/rides", "\nconst CARS: ", "\nexport const CARS: "],
  // Was private to the class, and is now used by the class on top of it.
  ["src/draw/rides", "  private readonly services: ", "  protected readonly services: "],
  ["src/draw/rides", "  private shown(", "  protected shown("],
  ["src/draw/rides", "  private spot(", "  protected spot("],
  ["src/draw/rides", "  private lift(", "  protected lift("],
  // Who draws takes the class that draws.
  [
    "src/draw/view",
    'import { type RideId, Rides } from "./rides";',
    'import { DrawnRides, type RideId, type Rides } from "./rides";',
  ],
  ["src/draw/view", "rides = new Rides();", "rides = new DrawnRides();"],
  [
    "src/room/room.test",
    'import { Rides } from "../draw/rides";',
    'import { DrawnRides, Rides } from "../draw/rides";',
  ],
  [
    "src/room/room.test",
    "    const rides = Rides.of(city);\n",
    "    const rides = new DrawnRides();\n    for (const { transit } of city.islands) rides.add(transit, city.terrain, city.bridges);\n",
  ],
];

/** The same type under another name, for code that may no longer look in `draw/`. */
const TWIN = {
  was: { from: "src/draw/solids", name: "Colour" },
  is: { from: "src/drive/vehicles", name: "Rgb" },
};
const usesTwin = (file) => file.startsWith("src/traffic/");

const fail = (why) => {
  throw new Error(why);
};

if (PART !== "spots" && PART !== "rides") fail("Which part: spots or rides?");
const [MOVES, EDITS] = PART === "spots" ? [SPOT_MOVES, SPOT_EDITS] : [RIDE_MOVES, RIDE_EDITS];

// --- Reading

const isCode = (file) => /(?<!\.d)\.tsx?$/.test(file);
const bare = (file) => file.replace(/\.tsx?$/, "");
const isType = (node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);
const treeOf = (file, text) => ts.createSourceFile(`/${file}`, text, ts.ScriptTarget.ES2022, true);

/** The names a statement declares: more than one for `const [A, B] = …`. */
function namesOf(node) {
  if (!ts.isVariableStatement(node)) return node.name?.text ? [node.name.text] : [];
  const inside = (name) =>
    ts.isIdentifier(name)
      ? [name.text]
      : name.elements.flatMap((one) => (ts.isOmittedExpression(one) ? [] : inside(one.name)));
  return node.declarationList.declarations.flatMap((one) => inside(one.name));
}

/** Whether a statement that declares these names moves. All of them do, or none. */
function goes(move, names) {
  if (move.but) return !names.some((name) => move.but.includes(name));
  const some = names.filter((name) => move.names.includes(name));
  if (some.length > 0 && some.length < names.length) fail(`Only a part would move: ${names}`);
  return some.length > 0;
}

/** Which file an import means, as `src/shops/kinds`. A package keeps its own name. */
const targetOf = (file, specifier) =>
  specifier.startsWith(".") ? path.posix.join(path.posix.dirname(file), specifier) : specifier;
function specifierOf(file, target) {
  if (!target.startsWith("src/")) return target;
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
  const trees = new Map([...files].map(([name, { file, text }]) => [name, treeOf(file, text)]));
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

// --- Step 1: the edits that are no move

/** The words and signs of a declaration, without its comments, its spaces and `export`. */
function tokensOf(files, file, name) {
  const source = treeOf(files.get(file).file, files.get(file).text);
  const node = source.statements.find((one) => namesOf(one).includes(name));
  if (!node) fail(`No ${name} in ${file}`);
  const out = [];
  const look = (inner) => {
    if (inner.kind === ts.SyntaxKind.ExportKeyword) return;
    const parts = inner.getChildren(source).filter((one) => !ts.isJSDoc(one));
    if (parts.length === 0) out.push(inner.getText(source));
    parts.forEach(look);
  };
  look(node);
  return out.filter((text) => text !== "").join(" ");
}
/** Null when the two are the same, or else what they are. */
function differ(files, [a, one], [b, two]) {
  const [p, q] = [tokensOf(files, a, one), tokensOf(files, b, two).replaceAll(two, one)];
  return p === q ? null : `${a}: ${p}\n${b}: ${q}`;
}

function reshape(files) {
  // What is said to be the same is the same, word for word.
  const other =
    PART === "spots"
      ? differ(files, ["src/draw/meshes", "diceOf"], ["src/traffic/works", "diceOf"])
      : differ(files, [TWIN.was.from, TWIN.was.name], [TWIN.is.from, TWIN.is.name]);
  if (other) fail(`Not the same:\n${other}`);

  const out = new Map(files);
  for (const [file, was, is] of EDITS) {
    const { file: at, text } = out.get(file);
    if (text.split(was).length !== 2) fail(`Not once in ${file}: ${was}`);
    out.set(file, { file: at, text: text.split(was).join(is) });
  }

  if (PART === "spots") return out;

  const rides = out.get("src/draw/rides");
  const tree = treeOf(rides.file, rides.text);
  const whole = tree.statements.find((node) => namesOf(node).includes("Rides"));
  const taken = whole.members.filter((one) => one.name && DRAWS.includes(one.name.getText(tree)));
  if (taken.length !== DRAWS.length) fail("Not every member that draws is there");
  let text = rides.text;
  for (const one of taken.toReversed())
    text = text.slice(0, one.getFullStart()) + text.slice(one.end);
  const members = taken.map((one) => one.getFullText(tree)).join("");
  const drawn = `/** The same, and a picture of all of them. */\nexport class DrawnRides extends Rides {${members}\n}`;
  out.set("src/draw/rides", { file: rides.file, text: `${text.trimEnd()}\n\n${drawn}\n` });
  return out;
}

// --- Step 2: the moves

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

/** How an import writes a name that has another one in this file: `Rgb as Colour`. */
const nameAs = (of, name) => (of === name ? name : `${of} as ${name}`);

/** One import as text. `names`: each as `nameAs` writes it, with whether it is only a type. */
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
  const now = filesNow();
  if (MOVES.some(({ to }) => now.has(to))) fail("Already moved");
  const files = reshape(now);
  const { trees, checker } = treesOf(files);
  const isImport = ts.isImportDeclaration;
  const codeOf = (file) => trees.get(file).statements.filter((node) => !isImport(node));
  const movedOf = (one) => codeOf(one.from).filter((node) => goes(one, namesOf(node)));
  const home = new Map(
    MOVES.flatMap((one) =>
      movedOf(one)
        .flatMap(namesOf)
        .map((name) => [`${one.from} ${name}`, one.to]),
    ),
  );
  /** What these statements use of the top of their file, at its new place: place, then name, then whether it is a type. */
  const usedBy = (statements, file, to) => {
    const used = new Map();
    for (const statement of statements) {
      eachName(statement, (node) => {
        const what = meaningOf(checker, node, trees.get(file), file);
        if (!what) return;
        const { was, is } = TWIN;
        const twin = usesTwin(to) && what.from === was.from && what.name === was.name;
        const place = twin ? is.from : (home.get(`${what.from} ${what.name}`) ?? what.from);
        if (!used.has(place)) used.set(place, new Map());
        used.get(place).set(nameAs(twin ? is.name : what.name, node.text), what.type);
      });
    }
    used.delete(to);
    return used;
  };
  const importsFor = (used, file) =>
    [...used]
      .map(([place, all]) => [specifierOf(file, place), all])
      // A package comes before the files of the game, as Biome wants it.
      .sort(([a], [b]) => b.startsWith(".") - a.startsWith(".") || byName(a, b))
      .sort(([a], [b]) => a.startsWith(".") - b.startsWith("."))
      .map(([place, all]) => printed(all, place));

  const written = new Map();
  const gone = [];
  for (const one of MOVES) {
    const { from, to, about, stays } = one;
    const source = trees.get(from);
    const moved = movedOf(one);
    const found = moved.flatMap(namesOf);
    if (one.names && found.length !== one.names.length) fail(`Not all of ${one.names} in ${from}`);
    const used = usedBy(moved, from, to);
    if (used.has(from)) fail(`${to} would need ${[...used.get(from).keys()]} of ${from}`);
    const head = source.getFullText().slice(0, source.statements[0].getStart());
    const code = moved.map((node) => node.getFullText()).join("");
    const top = about ? `/** ${about} */\n` : head;
    const imports = importsFor(used, to).map((line) => `${line}\n`);
    // The first statement brings its own line break, and what was right below the imports an empty line too.
    const text = `${top}${imports.join("")}${code.replace(/^\n*/, "\n")}\n`;
    written.set(to, { file: `${to}.ts`, text });

    if (!one.but) continue;
    const stay = codeOf(from).filter((node) => !moved.includes(node));
    if (stay.length === 0) {
      gone.push(from);
      continue;
    }
    const rest = importsFor(usedBy(stay, from, from), from).join("\n");
    const own = stay.map((node) => node.getFullText()).join("");
    written.set(from, { file: `${from}.ts`, text: `/** ${stays} */\n${rest}${own}\n` });
  }

  for (const [file, source] of trees) {
    if (written.has(file) || gone.includes(file)) continue;
    const own = MOVES.find(({ from }) => from === file);
    const imports = source.statements.filter(isImport);
    const names = (node) => namesIn(node) ?? [];
    const toOf = (node, name) => home.get(`${targetOf(file, node.moduleSpecifier.text)} ${name}`);
    const text = source.getFullText();
    if (!own && !imports.some((node) => names(node).some(({ of }) => toOf(node, of)))) {
      if (text !== now.get(file).text) written.set(file, files.get(file));
      continue;
    }

    const rest = codeOf(file);
    const stay = own ? rest.filter((node) => !goes(own, namesOf(node))) : rest;
    if (imports.at(-1).end !== rest[0].getFullStart()) fail(`Imports in the middle of ${file}`);
    const used = own && usedBy(stay, file, file);

    /** Every import: where from, and its text. One that takes nothing that moves keeps its own. */
    const lines = [];
    const fresh = [];
    for (const [i, node] of imports.entries()) {
      if (i > 0 && node.getFullText() !== `\n${node.getText()}`) fail(`Between imports: ${file}`);
      const from = node.moduleSpecifier.text;
      const list = names(node);
      if (list.some(({ name, of }) => name !== of && toOf(node, of))) fail(`Renamed in ${file}`);
      const kept = list.filter(
        ({ name, of }) =>
          !toOf(node, of) && (!own || used.get(targetOf(file, from))?.has(nameAs(of, name))),
      );
      if (list.length === 0 || kept.length === list.length) {
        lines.push({ from, text: node.getText() });
        continue;
      }
      const pairs = (some) => some.map(({ name, of, type }) => [nameAs(of, name), type]);
      if (kept.length > 0) lines.push({ from, text: printed(pairs(kept), from) });
      for (const to of new Set(list.map(({ of }) => toOf(node, of)).filter(Boolean))) {
        const taken = list.filter(
          ({ name, of }) => toOf(node, of) === to && (!own || used.get(to)?.has(name)),
        );
        if (taken.length > 0) fresh.push({ to, names: pairs(taken) });
      }
    }
    if (own && used.has(own.to)) fresh.push({ to: own.to, names: [...used.get(own.to)] });
    for (const { to, names: taken } of fresh) {
      const from = specifierOf(file, to);
      const one = { from, text: printed(taken, from) };
      const at = lines.findIndex(
        (line) => line.from.startsWith(".") && byName(line.from, from) > 0,
      );
      lines.splice(at < 0 ? lines.length : at, 0, one);
    }
    const code = stay.map((node) => node.getFullText()).join("");
    const head = text.slice(0, imports[0].getStart());
    const end = text.slice(source.statements.at(-1).end);
    const all = lines.map((line) => line.text).join("\n");
    written.set(file, { file: files.get(file).file, text: head + all + code + end });
  }
  for (const { file, text } of written.values()) {
    const at = path.join(ROOT, GAME, file);
    if (!now.has(bare(file)) && existsSync(at)) fail(`${file} is there already`);
    writeFileSync(at, text);
  }
  for (const file of gone) rmSync(path.join(ROOT, GAME, now.get(file).file));
  console.log(`Written: ${written.size} files. Gone: ${gone.join(", ")}`);
}

// --- The proof

// Compared for every file in `src/` and `cli/`, tests too. On the code of the old commit it does step 1 first, so the edits
// that are no move are exactly those in `EDITS`, `DRAWS` and `TWIN`. Then, with MOVES applied:
//   - every statement that is not an import, with its comment, character for character and in its order;
//   - what every name in it means: the file it comes from, whichever way its path is written, its name there, and whether it
//     is only a type;
//   - the names every file imports, also those it does not use, and what is above the first import.
// And that the two `diceOf` are the same code, word for word, and so are the two types of `TWIN`.
// And of the order in which files run when they load, with each file that is not a test as the first one:
//   - a file runs after every file it takes values from, unless the two were in one circle of the old commit and still are;
//   - the files of such a circle run in the same order as before, or else every value that a file of a circle reads while
//     it loads comes from a file that has run by then. The second is so for who loads the host without `draw/`.
// Not compared: what a function reads that is called while a file loads (loading it for real shows that); the order in which all other files run, a name behind `import()` or `export … from` (the types see to those),
// and empty lines above the first statement of a file.

const say = ({ from, name, type }) => `${from} ${name}${type ? " (type)" : ""}`;

/** Per file its statements in order, each with its text and what its names mean, and what the file imports. */
function read(files, cameFrom = new Map()) {
  /** Where what moved came from: so both sides call a thing by its old name. */
  const old = (what, file, as) => {
    const { was, is } = TWIN;
    const twin =
      usesTwin(file) && what.from === is.from && what.name === is.name && as === was.name;
    if (twin) return { ...was, type: what.type };
    return { ...what, from: cameFrom.get(`${what.from} ${what.name}`) ?? what.from };
  };
  const { trees, checker } = treesOf(files);
  const out = new Map();
  for (const [file, source] of trees) {
    const pieces = [];
    const imports = new Set();
    for (const node of source.statements) {
      if (ts.isImportDeclaration(node) && node.importClause) {
        const { name: whole, namedBindings: named } = node.importClause;
        const each = named && ts.isNamedImports(named) ? named.elements : named ? [named] : [];
        const add = (as, by) => imports.add(`${as} = ${say(old(broughtBy(by, file), file, as))}`);
        if (whole) add(whole.text, node.importClause);
        for (const one of each) add(one.name.text, one);
        continue;
      }
      const names = [];
      eachName(node, (inner) => {
        const what = meaningOf(checker, inner, source, file);
        names.push(`${inner.text} = ${what ? say(old(what, file, inner.text)) : "local"}`);
      });
      pieces.push({ declares: namesOf(node), text: node.getFullText(), names });
    }
    const first = source.statements[0];
    const head = first ? source.getFullText().slice(0, first.getStart()) : "";
    out.set(file, { pieces, imports, head: first && ts.isImportDeclaration(first) ? head : "" });
  }
  return out;
}

/** The old files as they should be after the move. */
function moved(before) {
  const due = new Map(before);
  const cameFrom = new Map();
  for (const one of MOVES) {
    const { from, to, about, stays } = one;
    const taken = before.get(from);
    const pieces = taken.pieces.filter((piece) => goes(one, piece.declares));
    const names = pieces.flatMap((piece) => piece.declares);
    if (one.names && names.length !== one.names.length) fail(`Not all: ${to}`);
    for (const name of names) cameFrom.set(`${to} ${name}`, from);
    due.set(to, { pieces, head: about ? `/** ${about} */\n` : taken.head });
    const rest = taken.pieces.filter((piece) => !pieces.includes(piece));
    if (rest.length === 0) due.delete(from);
    else due.set(from, { pieces: rest, head: stays ? `/** ${stays} */\n` : taken.head });
  }
  // A file that gave or got code imports exactly what its code uses of other files.
  for (const file of MOVES.flatMap(({ from, to }) => [from, to])) {
    if (!due.has(file)) continue;
    const { pieces, head } = due.get(file);
    const own = new Set(pieces.flatMap((piece) => piece.declares));
    const uses = pieces.flatMap((piece) => piece.names).filter((one) => !one.endsWith("= local"));
    const imports = new Set(uses.filter((one) => !own.has(one.split(" = ")[0])));
    // Without imports the comment at the top of the file belongs to its first statement.
    if (imports.size > 0) due.set(file, { pieces, imports, head });
    else {
      const [first, ...others] = pieces;
      const text = `${head}\n${first.text.replace(/^\n*/, "")}`;
      due.set(file, { pieces: [{ ...first, text }, ...others], imports, head: "" });
    }
  }
  return { due, cameFrom };
}

function compareCode(due, found) {
  const wrong = [];
  let count = 0;
  for (const file of new Set([...due.keys(), ...found.keys()])) {
    const [a, b] = [due.get(file), found.get(file)];
    if (!a || !b) {
      wrong.push(`${file}: ${a ? "is gone" : "is new"}`);
      continue;
    }
    if (a.head !== b.head) wrong.push(`${file}: another text at the top`);
    for (const one of a.imports) if (!b.imports.has(one)) wrong.push(`${file}: no import ${one}`);
    for (const one of b.imports) if (!a.imports.has(one)) wrong.push(`${file}: imports ${one}`);
    for (let i = 0; i < Math.max(a.pieces.length, b.pieces.length); i++) {
      const [p, q] = [a.pieces[i], b.pieces[i]];
      count++;
      const textOf = (piece) => (i === 0 ? piece?.text.replace(/^\n*/, "") : piece?.text);
      if (textOf(p) !== textOf(q)) {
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

/** Which files each file loads, in the order of its imports. */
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

/** Per file which files it reads a value of while it loads: not inside a function, a method or a field of an object. */
function readsOf(files) {
  const { trees, checker } = treesOf(files);
  const reads = new Map();
  for (const [file, source] of trees) {
    const from = new Set();
    const look = (node) => {
      if (ts.isImportDeclaration(node) || ts.isTypeNode(node) || isType(node)) {
        // `extends Rides` counts as a type as well, and is read.
        if (!ts.isExpressionWithTypeArguments(node)) return;
      }
      const later =
        (ts.isFunctionLike(node) && node.body) ||
        (ts.isPropertyDeclaration(node) && !ts.hasStaticModifier(node));
      if (later) return;
      if (ts.isIdentifier(node)) {
        const what = meaningOf(checker, node, source, file);
        if (what && !what.type) from.add(what.from);
      }
      ts.forEachChild(node, look);
    };
    source.statements.forEach(look);
    reads.set(file, from);
  }
  return reads;
}

function compareOrder(before, now) {
  const [then, loads] = [loadsOf(before), loadsOf(now)];
  const [oldCircle, circle] = [circlesOf(then), circlesOf(loads)];
  const together = (all, a, b) => all.has(a) && all.get(a) === all.get(b);
  const reads = readsOf(now);
  const wrong = new Set();
  const others = [];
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
    // A file of a circle that is no longer loaded at all is left out on both sides.
    const loaded = new Set(order);
    const inCircle = (list) =>
      list.filter((file) => circle.has(file) && loaded.has(file)).join(" ");
    if (inCircle(order) === inCircle(orderFrom(first, then))) continue;
    others.push(first);
    for (const file of order.filter((one) => circle.has(one))) {
      for (const from of reads.get(file)) {
        if (at.has(from) && at.get(from) > at.get(file))
          wrong.add(`With ${first} first, ${file} reads ${from} before that has run`);
      }
    }
  }
  return { wrong: [...wrong], count, circle, oldCircle, others };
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
  const { due, cameFrom } = moved(read(reshape(before)));
  const code = compareCode(due, read(now, cameFrom));
  const order = compareOrder(before, now);
  const wrong = [...code.wrong, ...order.wrong];
  if (wrong.length > 0) {
    console.error(["Not the same.", ...wrong].join("\n"));
    process.exit(1);
  }
  console.log(`The same: ${code.count} statements in ${before.size} files, now in ${now.size}.`);
  console.log(
    `The order of loading is good from each of ${order.count} files. Files in a circle of values: ${order.oldCircle.size}, now ${order.circle.size}.`,
  );
  console.log(
    `Files of a circle run in another order, and read nothing too early, from: ${order.others.join(", ") || "none"}.`,
  );
}

if (ASKED[0] === "--verify") verify(ASKED[1] ?? fail("Which commit?"));
else move();
