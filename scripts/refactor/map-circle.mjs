// Part U2 of the refactor of Crime or Die: the move that ends the import circle in `map/`. Ran once, kept to read.
//
//   node scripts/refactor/map-circle.mjs                 moves the code, on the tree from before the move
//   node scripts/refactor/map-circle.mjs --verify <ref>  proves that all code is still the same as in that commit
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

/** Every statement of these files that is not an import, with its comment, sorted. The new `export` is left out. */
function piecesOf(files) {
  const pieces = [];
  for (const [name, text] of files) {
    for (const node of treeOf(name, text).statements) {
      if (ts.isImportDeclaration(node)) continue;
      const start = node.getStart() - node.getFullStart();
      const full = node.getFullText();
      const opened = !ts.isExportDeclaration(node) && OPENED.includes(nameOf(node));
      const code = opened ? full.slice(start).replace(/^export /, "") : full.slice(start);
      pieces.push(full.slice(0, start) + code);
    }
  }
  return pieces.sort();
}

function verify(ref) {
  const git = (...what) =>
    execFileSync("git", what, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  const code = (file) => file.endsWith(".ts") && !file.endsWith(".test.ts");
  const then = git("ls-tree", "--name-only", ref, `${MAP}/`).split("\n").filter(code);
  const now = readdirSync(path.join(ROOT, MAP)).filter(code);
  const before = piecesOf(then.map((file) => [file, git("show", `${ref}:${file}`)]));
  const after = piecesOf(
    now.map((file) => [file, readFileSync(path.join(ROOT, MAP, file), "utf8")]),
  );
  const gone = before.filter((piece) => !after.includes(piece));
  const fresh = after.filter((piece) => !before.includes(piece));
  if (gone.length || fresh.length || before.length !== after.length) {
    console.error(["Not the same.", "Gone:", ...gone, "New:", ...fresh].join("\n"));
    process.exit(1);
  }
  console.log(
    `The same: ${after.length} pieces of code in ${then.length} files, now in ${now.length}.`,
  );
}

if (process.argv[2] === "--verify") verify(process.argv[3] ?? fail("Which commit?"));
else move();
