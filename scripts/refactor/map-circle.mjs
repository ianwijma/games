// Part U2 of the refactor of Crime or Die: the move that ends the import circle in `map/`. Ran once, kept to read.
//
//   node scripts/refactor/map-circle.mjs                 moves the code, on the tree from before the move
//   node scripts/refactor/map-circle.mjs --verify <ref>  checks that the code of that commit only moved, see "The proof"
//
// It reads the code as a tree. A declaration moves as its own piece of text, with the comment above it. Only imports
// are written new, for every file that used what moved.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAP = "games/crime-or-die/src/map";
const WIDTH = 100;

const MOVES = [
  {
    to: "plan",
    about:
      "The plan of one island, that every step adds to, and how far its water and its city reach.",
    from: {
      islands: ["Anchor", "Plan", "rayAt", "radiusAt", "cityRadiusAt", "Warp"],
      mainroads: ["edgeOf"],
    },
  },
  {
    to: "shape",
    about: "Step 1: the name of an island, its coast and its sides.",
    from: {
      islands: [
        "TRAITS",
        "PLACES",
        "islandName",
        "shape",
        "cityPlace",
        "seenFrom",
        "COMPASS",
        "sideOf",
      ],
    },
  },
];
/** Was private, and is now used from another file. */
const OPENED = ["rayAt"];

const fail = (why) => {
  throw new Error(why);
};
const fileOf = (name) => path.join(ROOT, MAP, `${name}.ts`);
const treeOf = (name, text) =>
  ts.createSourceFile(`${name}.ts`, text, ts.ScriptTarget.ES2022, true);
const isType = (node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);

/** The name a statement declares, or undefined when it is not one plain name. Those never move. */
function nameOf(node) {
  if (!ts.isVariableStatement(node)) return node.name?.text;
  const [one, more] = node.declarationList.declarations;
  return more || !ts.isIdentifier(one.name) ? undefined : one.name.text;
}

// --- Imports, as a list of names per file

/** Module, then name, then whether it is only a type. */
function importsOf(source) {
  const found = new Map();
  for (const [i, node] of source.statements.filter(ts.isImportDeclaration).entries()) {
    const clause = node.importClause;
    const named = clause?.namedBindings;
    if (clause?.name || !named || !ts.isNamedImports(named)) fail(`Not by name: ${node.getText()}`);
    if (i > 0 && node.getFullText().trim() !== node.getText()) fail("A comment between imports");
    const names = found.get(node.moduleSpecifier.text) ?? new Map();
    for (const one of named.elements) {
      if (one.propertyName) fail(`Another name: ${node.getText()}`);
      names.set(one.name.text, clause.isTypeOnly || one.isTypeOnly);
    }
    found.set(node.moduleSpecifier.text, names);
  }
  return found;
}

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

function printed(imports) {
  const lines = [];
  for (const [from, names] of [...imports].sort(([a], [b]) => byName(a, b))) {
    if (names.size === 0) continue;
    const sorted = [...names].sort(([a], [b]) => byName(a, b));
    const all = sorted.every(([, type]) => type);
    const each = sorted.map(([name, type]) => (type && !all ? `type ${name}` : name));
    const start = all ? "import type" : "import";
    const line = `${start} { ${each.join(", ")} } from "${from}";`;
    const long = `${start} {\n${each.map((one) => `  ${one},\n`).join("")}} from "${from}";`;
    lines.push(line.length <= WIDTH ? line : long);
  }
  return lines.join("\n");
}

function add(imports, from, name, type) {
  if (!imports.has(from)) imports.set(from, new Map());
  imports.get(from).set(name, type);
}

// --- The move

function move() {
  if (MOVES.some(({ to }) => existsSync(fileOf(to)))) fail("Already moved");
  const names = readdirSync(path.join(ROOT, MAP))
    .filter((file) => file.endsWith(".ts"))
    .map((file) => file.slice(0, -3));
  const program = ts.createProgram(names.map(fileOf), {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    noLib: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const sources = new Map(names.map((name) => [name, program.getSourceFile(fileOf(name))]));

  /** Where each name that moves goes, as `islands Plan`. */
  const home = new Map();
  for (const { to, from } of MOVES) {
    for (const [file, list] of Object.entries(from)) {
      for (const name of list) home.set(`${file} ${name}`, to);
    }
  }

  /** What these statements use of the top of their file: what it imports, and what it declares itself. */
  const usedBy = (statements, file) => {
    const source = sources.get(file);
    const used = [];
    const look = (node) => {
      if (ts.isIdentifier(node)) {
        const symbol = ts.isShorthandPropertyAssignment(node.parent)
          ? checker.getShorthandAssignmentValueSymbol(node.parent)
          : checker.getSymbolAtLocation(node);
        const at = symbol?.declarations?.[0];
        if (at?.getSourceFile() === source) {
          if (ts.isImportSpecifier(at)) {
            const by = at.parent.parent;
            const type = by.isTypeOnly || at.isTypeOnly;
            used.push({ name: node.text, from: by.parent.moduleSpecifier.text, type });
          } else {
            const top = ts.isVariableDeclaration(at) ? at.parent.parent : at;
            if (top.parent === source) {
              used.push({ name: node.text, from: `./${file}`, type: isType(top) });
            }
          }
        }
      }
      ts.forEachChild(node, look);
    };
    statements.forEach(look);
    return used;
  };
  /** The imports a file needs for what it uses, with everything that moved at its new place. */
  const needs = (imports, used, self) => {
    for (const { name, from, type } of used) {
      const to = home.get(`${from.slice(2)} ${name}`);
      const place = to ? `./${to}` : from;
      if (place !== `./${self}`) add(imports, place, name, type);
    }
    return imports;
  };

  const written = new Map();
  for (const { to, about, from } of MOVES) {
    const imports = new Map();
    let code = "";
    for (const [file, list] of Object.entries(from)) {
      const moved = sources.get(file).statements.filter((node) => list.includes(nameOf(node)));
      if (moved.length !== list.length) fail(`Not all of ${list} is in ${file}`);
      needs(imports, usedBy(moved, file), to);
      for (const node of moved) {
        const text = node.getFullText();
        const start = node.getStart() - node.getFullStart();
        const open = OPENED.includes(nameOf(node)) ? "export " : "";
        code += text.slice(0, start) + open + text.slice(start);
      }
    }
    written.set(to, `/** ${about} */\n${printed(imports)}${code}\n`);
  }

  for (const [name, source] of sources) {
    const before = importsOf(source);
    const rest = source.statements.filter((node) => !ts.isImportDeclaration(node));
    const stay = rest.filter((node) => !home.has(`${name} ${nameOf(node)}`));
    const touched = [...before].some(([from, all]) =>
      [...all.keys()].some((one) => home.has(`${from.slice(2)} ${one}`)),
    );
    if (stay.length === rest.length && !touched) continue;
    const first = source.statements[0];
    const last = source.statements.filter(ts.isImportDeclaration).at(-1);
    const text = source.getFullText();
    const imports = needs(new Map(), usedBy(stay, name), name);
    const code = stay.map((node) => node.getFullText()).join("");
    const end = text.slice(source.statements.at(-1).end);
    if (last.end !== rest[0].getFullStart()) fail(`Imports in the middle of ${name}`);
    written.set(name, text.slice(0, first.getStart()) + printed(imports) + code + end);
  }
  for (const [name, text] of written) writeFileSync(fileOf(name), text);
  console.log(`Written: ${[...written.keys()].join(", ")}`);
}

// --- The proof

// Compared, per file, with MOVES applied to the old commit first:
//   - every statement that is not an import, with its comment, character for character and in its order;
//   - what every name in it means: the file it comes from, its name there, and whether it is only a type;
//   - the names every file imports, also those it does not use.
// Not compared: the order of the imports, and so the order in which the files load; the comments above the first
// import and between imports; test files; anything outside `map/`.

/** Where what moved came from: `./plan Plan` is `./islands Plan`. So both sides call a thing by its old name. */
const CAME_FROM = new Map(
  MOVES.flatMap(({ to, from }) =>
    Object.entries(from).flatMap(([file, names]) =>
      names.map((name) => [`./${to} ${name}`, `./${file} ${name}`]),
    ),
  ),
);
const meaning = (from, name, type) => {
  const now = `${from} ${name}`;
  return `${CAME_FROM.get(now) ?? now}${type ? " (type)" : ""}`;
};

/** What an import brings in under one name. Undefined for a node that is not such a name. */
function broughtBy(node) {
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
  return meaning(clause.parent.moduleSpecifier.text, name, type);
}

/** Per file its statements in order, each with its text and what its names mean, and what the file imports. */
function read(texts) {
  const trees = new Map(
    [...texts].map(([name, text]) => [`/${name}.ts`, treeOf(`/${name}`, text)]),
  );
  const options = { target: ts.ScriptTarget.ES2022, noLib: true, noResolve: true, types: [] };
  const program = ts.createProgram([...trees.keys()], options, {
    ...ts.createCompilerHost(options),
    fileExists: (at) => trees.has(at),
    readFile: (at) => trees.get(at)?.text,
    getSourceFile: (at) => trees.get(at),
  });
  const checker = program.getTypeChecker();

  const symbolOf = (node) => {
    if (ts.isShorthandPropertyAssignment(node.parent)) {
      return checker.getShorthandAssignmentValueSymbol(node.parent);
    }
    if (ts.isExportSpecifier(node.parent) && !node.parent.parent.parent.moduleSpecifier) {
      return checker.getExportSpecifierLocalTargetSymbol(node.parent);
    }
    return checker.getSymbolAtLocation(node);
  };
  const files = new Map();
  for (const name of texts.keys()) {
    const source = trees.get(`/${name}.ts`);
    /** What a name means when it comes from the top of this file. Undefined for a local one and a property. */
    const meaningOf = (node) => {
      const at = symbolOf(node)?.declarations?.[0];
      if (at?.getSourceFile() !== source) return;
      const brought = broughtBy(at);
      if (brought) return brought;
      let top = at;
      while (ts.isBindingElement(top) || ts.isBindingPattern(top)) top = top.parent;
      if (ts.isVariableDeclaration(top)) top = top.parent.parent;
      return top.parent === source ? meaning(`./${name}`, node.text, isType(top)) : undefined;
    };
    const pieces = [];
    const imports = new Set();
    for (const node of source.statements) {
      if (ts.isImportDeclaration(node) && node.importClause) {
        const { name: whole, namedBindings: named } = node.importClause;
        const each = named && ts.isNamedImports(named) ? named.elements : named ? [named] : [];
        if (whole) imports.add(`${whole.text} = ${broughtBy(node.importClause)}`);
        for (const one of each) imports.add(`${one.name.text} = ${broughtBy(one)}`);
        continue;
      }
      const names = [];
      const look = (inner) => {
        if (ts.isIdentifier(inner)) names.push(`${inner.text} = ${meaningOf(inner) ?? "local"}`);
        ts.forEachChild(inner, look);
      };
      look(node);
      const start = node.getStart() - node.getFullStart();
      pieces.push({ name: nameOf(node), text: node.getFullText(), start, names });
    }
    files.set(name, { pieces, imports });
  }
  return files;
}

/** The old files as they should be after the move. */
function moved(old) {
  const due = new Map(old);
  for (const { to, from } of MOVES) {
    const pieces = [];
    for (const [file, names] of Object.entries(from)) {
      const taken = due.get(file);
      const goes = (piece) => names.includes(piece.name);
      for (const piece of taken.pieces.filter(goes)) {
        const { text, start } = piece;
        const open = OPENED.includes(piece.name) ? "export " : "";
        pieces.push({ ...piece, text: text.slice(0, start) + open + text.slice(start) });
      }
      due.set(file, { ...taken, pieces: taken.pieces.filter((piece) => !goes(piece)) });
    }
    due.set(to, { pieces });
  }
  // A file that gave or got code imports exactly what its code uses of other files.
  const changed = new Set(MOVES.flatMap(({ to, from }) => [to, ...Object.keys(from)]));
  for (const name of changed) {
    const { pieces } = due.get(name);
    const own = new Set(pieces.map((piece) => piece.name));
    const uses = pieces.flatMap((piece) => piece.names).filter((one) => !one.endsWith("= local"));
    const imports = new Set(uses.filter((one) => !own.has(one.split(" = ")[0])));
    due.set(name, { pieces, imports });
  }
  return due;
}

function verify(ref) {
  const git = (...what) =>
    execFileSync("git", what, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  const code = (file) => file.endsWith(".ts") && !file.endsWith(".test.ts");
  const then = git("ls-tree", "--name-only", ref, `${MAP}/`).split("\n").filter(code);
  const old = then.map((file) => [path.basename(file, ".ts"), git("show", `${ref}:${file}`)]);
  const names = readdirSync(path.join(ROOT, MAP)).filter(code);
  const now = names.map((file) => [
    path.basename(file, ".ts"),
    readFileSync(path.join(ROOT, MAP, file), "utf8"),
  ]);
  const due = moved(read(new Map(old)));
  const found = read(new Map(now));

  const wrong = [];
  let count = 0;
  for (const name of new Set([...due.keys(), ...found.keys()])) {
    const [a, b] = [due.get(name), found.get(name)];
    if (!a || !b) {
      wrong.push(`${name}.ts: ${a ? "is gone" : "is new"}`);
      continue;
    }
    for (const one of a.imports)
      if (!b.imports.has(one)) wrong.push(`${name}.ts: no import ${one}`);
    for (const one of b.imports) if (!a.imports.has(one)) wrong.push(`${name}.ts: imports ${one}`);
    for (let i = 0; i < Math.max(a.pieces.length, b.pieces.length); i++) {
      const [p, q] = [a.pieces[i], b.pieces[i]];
      count++;
      if (p?.text !== q?.text) {
        const say = (piece) => piece?.text.trim().slice(0, 200) ?? "(nothing)";
        wrong.push(`${name}.ts, statement ${i + 1}, should be:\n${say(p)}\nbut is:\n${say(q)}`);
        break;
      }
      const k = p.names.findIndex((one, at) => one !== q.names[at]);
      if (k >= 0) {
        wrong.push(`${name}.ts, ${p.name}: should use ${p.names[k]}, but uses ${q.names[k]}`);
      }
    }
  }
  if (wrong.length > 0) {
    console.error(["Not the same.", ...wrong].join("\n"));
    process.exit(1);
  }
  console.log(`The same: ${count} statements in ${old.length} files, now in ${now.length}.`);
}

if (process.argv[2] === "--verify") verify(process.argv[3] ?? fail("Which commit?"));
else move();
