// Part U10 of the refactor of Crime or Die: the constants of jobs and patrols get files of their own, so the files in
// `play/` that use them no longer load `jobs.ts` and `patrol.ts`. Ran once, kept to read.
//
//   node scripts/refactor/job-constants.mjs                 moves the code, on the tree from before the move
//   node scripts/refactor/job-constants.mjs --verify <ref>  checks that the code of that commit only moved, see "The proof"
//
// It reads the code as a tree. A constant moves as its own piece of text, with the comment above it. Of the other files only
// the imports that name such a constant change. Two of them are called `TICK`: everywhere here a name goes with its file.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const GAME = "games/crime-or-die";
const WIDTH = 100;

const MOVES = [
  {
    from: "src/play/jobs",
    to: "src/play/jobconsts",
    about:
      "What the jobs share and `jobs.ts` does not have to be loaded for. It takes no values from other files, so it is in no circle.",
    names: ["TWO_STARS", "NO_SIGHT", "TICK"],
  },
  {
    from: "src/play/patrol",
    to: "src/play/patroltick",
    about: "The step of the police. It takes nothing from other files, so it is in no circle.",
    names: ["TICK"],
  },
];
/** `src/play/jobs TICK` to `src/play/jobconsts`, and back: `src/play/jobconsts TICK` to `src/play/jobs`. */
const GOES_TO = new Map(MOVES.flatMap((m) => m.names.map((name) => [`${m.from} ${name}`, m.to])));
const CAME_FROM = new Map(MOVES.flatMap((m) => m.names.map((name) => [`${m.to} ${name}`, m.from])));

const fail = (why) => {
  throw new Error(why);
};

// --- Reading

const isCode = (file) => /^(src|cli)\/.*(?<!\.d)\.tsx?$/.test(file);
/** `src/play/jobs.ts` is the module `src/play/jobs`. */
const moduleOf = (file) => file.replace(/\.tsx?$/, "");
/** Which module a path in an import means. A package stays as it is. */
const resolved = (file, to) =>
  to.startsWith(".") ? path.posix.join(path.posix.dirname(file), to) : to;
const pathTo = (file, module) => {
  const way = path.posix.relative(path.posix.dirname(file), module);
  return way.startsWith(".") ? way : `./${way}`;
};

/** All code of the game, tests too, as it is now. */
function filesNow() {
  const files = new Map();
  for (const dir of ["src", "cli"]) {
    for (const found of readdirSync(path.join(ROOT, GAME, dir), { recursive: true }).sort()) {
      const file = `${dir}/${found.split(path.sep).join("/")}`;
      if (isCode(file)) files.set(file, readFileSync(path.join(ROOT, GAME, file), "utf8"));
    }
  }
  return files;
}

/** The same, of a commit. */
function filesOf(ref) {
  const git = (...what) =>
    execFileSync("git", what, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  const all = git("ls-tree", "-r", "--name-only", ref, `${GAME}/`).split("\n").filter(Boolean);
  const names = all.map((file) => file.slice(GAME.length + 1)).filter(isCode);
  return new Map(names.map((file) => [file, git("show", `${ref}:${GAME}/${file}`)]));
}

/** Every file as a tree, and what tells which name means what inside one file. */
function programOf(files) {
  const trees = new Map(
    [...files].map(([file, text]) => [
      `/${file}`,
      ts.createSourceFile(`/${file}`, text, ts.ScriptTarget.ES2022, true),
    ]),
  );
  const options = {
    target: ts.ScriptTarget.ES2022,
    moduleDetection: ts.ModuleDetectionKind.Force,
    jsx: ts.JsxEmit.Preserve,
    noLib: true,
    noResolve: true,
    types: [],
  };
  const program = ts.createProgram([...trees.keys()], options, {
    ...ts.createCompilerHost(options),
    fileExists: (at) => trees.has(at),
    readFile: (at) => trees.get(at)?.text,
    getSourceFile: (at) => trees.get(at),
  });
  return { checker: program.getTypeChecker(), treeOf: (file) => trees.get(`/${file}`) };
}

/** The name a statement declares, or undefined when it is not one plain name. Those never move. */
function nameOf(node) {
  if (!ts.isVariableStatement(node)) return node.name?.text;
  const [one, more] = node.declarationList.declarations;
  return more || !ts.isIdentifier(one.name) ? undefined : one.name.text;
}

/** What an import brings in: `{ name, as, type }`. `*` is all of it. */
function broughtBy(node) {
  const clause = node.importClause;
  const named = clause?.namedBindings;
  const type = clause?.isTypeOnly ?? false;
  const found = clause?.name ? [{ name: "default", as: clause.name.text, type }] : [];
  if (named && ts.isNamespaceImport(named)) found.push({ name: "*", as: named.name.text, type });
  else if (named) {
    for (const one of named.elements) {
      const name = (one.propertyName ?? one.name).text;
      found.push({ name, as: one.name.text, type: type || one.isTypeOnly });
    }
  }
  return found;
}

/** Every identifier in a statement with what it means: a name from the top of this file, an import, or undefined. */
function namesIn(statement, file, { checker, treeOf }) {
  const source = treeOf(file);
  const symbolOf = (node) => {
    if (ts.isShorthandPropertyAssignment(node.parent)) {
      return checker.getShorthandAssignmentValueSymbol(node.parent);
    }
    if (ts.isExportSpecifier(node.parent) && !node.parent.parent.parent.moduleSpecifier) {
      return checker.getExportSpecifierLocalTargetSymbol(node.parent);
    }
    return checker.getSymbolAtLocation(node);
  };
  const meaningOf = (node) => {
    const at = symbolOf(node)?.declarations?.[0];
    if (at?.getSourceFile() !== source) return undefined;
    const by = ts.findAncestor(at, ts.isImportDeclaration);
    if (by) {
      const one = broughtBy(by).find(({ as }) => as === at.name.text);
      return { module: resolved(file, by.moduleSpecifier.text), ...one, imported: true };
    }
    let top = at;
    while (ts.isBindingElement(top) || ts.isBindingPattern(top)) top = top.parent;
    if (ts.isVariableDeclaration(top)) top = top.parent.parent;
    if (top.parent !== source) return undefined;
    const type = ts.isInterfaceDeclaration(top) || ts.isTypeAliasDeclaration(top);
    return { module: moduleOf(file), name: node.text, type, imported: false };
  };
  const found = [];
  const look = (node) => {
    if (ts.isIdentifier(node)) found.push({ text: node.text, means: meaningOf(node) });
    ts.forEachChild(node, look);
  };
  look(statement);
  return found;
}

// --- Writing imports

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

/** One import. With only types in it, it is an `import type`: otherwise the other file would still load. */
function printed(names, from) {
  const all = names.every(({ type }) => type);
  const each = [...names]
    .sort((a, b) => byName(a.name, b.name))
    .map(({ name, as, type }) => {
      const whole = as === name ? name : `${name} as ${as}`;
      return type && !all ? `type ${whole}` : whole;
    });
  const start = all ? "import type" : "import";
  const line = `${start} { ${each.join(", ")} } from "${from}";`;
  if (line.length <= WIDTH) return line;
  return `${start} {\n${each.map((one) => `  ${one},\n`).join("")}} from "${from}";`;
}

/** Where a new import goes: `{ at, text }`, in the order of Biome among the imports that start with a dot. */
function inserted(source, names, from) {
  const near = source.statements
    .filter(ts.isImportDeclaration)
    .filter((node) => node.importClause && node.moduleSpecifier.text.startsWith("."));
  const line = printed(names, from);
  const before = near.filter((node) => byName(node.moduleSpecifier.text, from) < 0).at(-1);
  if (before) return { at: before.end, end: before.end, text: `\n${line}` };
  if (!near[0]) fail(`No import to stand next to in ${source.fileName}`);
  return { at: near[0].getStart(), end: near[0].getStart(), text: `${line}\n` };
}

// --- The move

function move() {
  const files = filesNow();
  if (MOVES.some(({ to }) => files.has(`${to}.ts`))) fail("Already moved");
  const program = programOf(files);
  const written = new Map();

  for (const { from, to, about, names } of MOVES) {
    const file = `${from}.ts`;
    const moved = program.treeOf(file).statements.filter((node) => names.includes(nameOf(node)));
    if (moved.length !== names.length) fail(`Not all of ${names} is in ${file}`);
    const needs = new Map();
    for (const { text, means } of moved.flatMap((node) => namesIn(node, file, program))) {
      if (!means || names.includes(text)) continue;
      if (means.imported) fail(`${text} is an import of ${file}`);
      if (!means.type) fail(`${to} would take the value ${text} from ${file}`);
      needs.set(text, { name: text, as: text, type: true });
    }
    const imports = needs.size > 0 ? `${printed([...needs.values()], pathTo(to, from))}\n` : "";
    const code = moved.map((node) => node.getFullText().trimStart()).join("\n");
    written.set(`${to}.ts`, `/** ${about} */\n${imports}\n${code}\n`);
  }

  for (const file of files.keys()) {
    const source = program.treeOf(file);
    const edits = [];
    /** New module, then the names it is needed for. */
    const news = new Map();
    const need = (to, one) => {
      if (!news.has(to)) news.set(to, new Map());
      news.get(to).set(one.as, one);
    };
    const imports = source.statements.filter(ts.isImportDeclaration);
    for (const node of imports) {
      const from = resolved(file, node.moduleSpecifier.text);
      const all = broughtBy(node);
      const goes = all.filter(({ name }) => GOES_TO.has(`${from} ${name}`));
      if (goes.length === 0) continue;
      for (const one of goes) need(GOES_TO.get(`${from} ${one.name}`), one);
      const stay = all.filter((one) => !goes.includes(one));
      // Nothing left: the line goes, with the end of the line before it.
      if (stay.length === 0) edits.push({ at: node.getFullStart(), end: node.end, text: "" });
      else {
        const text = printed(stay, node.moduleSpecifier.text);
        edits.push({ at: node.getStart(), end: node.end, text });
      }
    }
    // The files that lose them: the constants go, and what is still used comes back as an import.
    const own = MOVES.find(({ from }) => `${from}.ts` === file);
    if (own) {
      const rest = source.statements.filter((node) => !ts.isImportDeclaration(node));
      for (const [i, node] of rest.entries()) {
        if (own.names.includes(nameOf(node))) {
          // Right under the imports the empty line stays.
          edits.push({ at: node.getFullStart(), end: node.end, text: i === 0 ? "\n" : "" });
          continue;
        }
        for (const { text, means } of namesIn(node, file, program)) {
          if (means && !means.imported && own.names.includes(text)) {
            need(own.to, { name: text, as: text, type: false });
          }
        }
      }
    }
    for (const [to, names] of news) {
      edits.push(inserted(source, [...names.values()], pathTo(file, to)));
    }
    if (edits.length === 0) continue;
    let text = files.get(file);
    // From the back to the front. At one spot: what is put in after what is replaced.
    edits.sort((a, b) => b.at - a.at || b.end - a.end);
    for (const { at, end, text: put } of edits) text = text.slice(0, at) + put + text.slice(end);
    written.set(file, text);
  }
  for (const [file, text] of written) {
    const at = path.join(ROOT, GAME, file);
    if (MOVES.some(({ to }) => `${to}.ts` === file) && existsSync(at)) fail(`${file} is there`);
    writeFileSync(at, text);
  }
  console.log(`Written: ${[...written.keys()].join(", ")}`);
}

// --- The proof

// Compared, for every file in `src` and `cli`, tests too, with MOVES applied to the old commit first:
//   - every statement that is not an import, with the comment above it, character for character and in its order;
//   - what every name in it means: the file it comes from, its name there, and whether it is only a type. So a file that had
//     the `TICK` of the police and now has that of the jobs is wrong, though both are 0.1;
//   - the names every file imports, also those it does not use, and which files it loads;
//   - the order of the imports that were there, and the comments between them and above the first one;
//   - that nobody takes a moved constant from its old file, also not with `export … from`, `* as` or `import()`.
// Not compared: empty lines between statements, how an import is laid out, where between the others a new import stands, and
// so the order in which the files load. That last one the pull request looks at apart.

const keyOf = ({ module, name, type }) =>
  `${CAME_FROM.get(`${module} ${name}`) ?? module} ${name}${type ? " (type)" : ""}`;

/** What is compared of one file. */
function lookAt(file, program) {
  const source = program.treeOf(file);
  const [pieces, imports, order, loads, notes] = [[], new Set(), [], new Set(), []];
  // The first lines of a new file are not a part of what moved, also when no import comes after them.
  const about = MOVES.find(({ to }) => to === moduleOf(file))?.about;
  const head = about && `/** ${about} */`;
  for (const [i, node] of source.statements.entries()) {
    const note = node
      .getFullText()
      .slice(0, node.getStart() - node.getFullStart())
      .trim();
    if (!ts.isImportDeclaration(node)) {
      const names = namesIn(node, file, program).map(
        ({ text, means }) => `${text} = ${means ? keyOf(means) : "local"}`,
      );
      let text = node.getFullText().trimStart();
      if (i === 0 && head && text.startsWith(head)) {
        notes.push(head);
        text = text.slice(head.length).trimStart();
      }
      pieces.push({ name: nameOf(node), text, names });
      continue;
    }
    if (note) notes.push(note);
    const module = resolved(file, node.moduleSpecifier.text);
    const all = broughtBy(node);
    for (const one of all) imports.add(`${one.as} = ${keyOf({ module, ...one })}`);
    order.push(module);
    if (!node.importClause?.isTypeOnly) loads.add(module);
  }
  return {
    pieces,
    imports,
    order,
    loads,
    notes,
    end: source.text.slice(source.endOfFileToken.pos),
  };
}

/** Every way to take something from a file that is not a plain import by name. */
function otherWays(file, program) {
  const olds = new Set(MOVES.map(({ from }) => from));
  const wrong = [];
  const look = (node) => {
    if (ts.isStringLiteralLike(node) && olds.has(resolved(file, node.text))) {
      const by = node.parent;
      if (ts.isImportDeclaration(by)) {
        const bad = broughtBy(by).filter(
          ({ name }) => name === "*" || GOES_TO.has(`${resolved(file, node.text)} ${name}`),
        );
        for (const { name } of bad) wrong.push(`${file}: takes ${name} from ${node.text}`);
      } else if (ts.isExportDeclaration(by) && by.exportClause?.elements) {
        for (const one of by.exportClause.elements) {
          const name = (one.propertyName ?? one.name).text;
          if (GOES_TO.has(`${resolved(file, node.text)} ${name}`)) {
            wrong.push(`${file}: hands on ${name} from ${node.text}`);
          }
        }
      } else wrong.push(`${file}: ${by.getText().slice(0, 100)}`);
    }
    ts.forEachChild(node, look);
  };
  look(program.treeOf(file));
  return wrong;
}

/** What the old files should look like after the move. */
function moved(old, program) {
  const due = new Map([...old.keys()].map((file) => [file, lookAt(file, program)]));
  for (const { from, to, about, names } of MOVES) {
    const home = due.get(`${from}.ts`);
    const goes = home.pieces.filter(({ name }) => names.includes(name));
    const stay = home.pieces.filter((piece) => !goes.includes(piece));
    if (goes.length !== names.length) fail(`Not all of ${names} is in ${from}.ts`);
    const uses = (pieces, wanted) =>
      new Set(
        pieces
          .flatMap((piece) => piece.names)
          .filter((one) => one.split(" = ")[1].startsWith(`${from} `))
          .filter((one) => names.includes(one.split(" = ")[0]) === wanted),
      );
    due.set(`${from}.ts`, {
      ...home,
      pieces: stay,
      imports: new Set([...home.imports, ...uses(stay, true)]),
    });
    const notes = [`/** ${about} */`];
    due.set(`${to}.ts`, { pieces: goes, imports: uses(goes, false), notes, end: "\n" });
  }
  return due;
}

/** The files that have to load for these imports: those that a value comes from. */
function loadsFor(imports) {
  const found = new Set();
  for (const one of imports) {
    if (one.endsWith(" (type)")) continue;
    const [module, name] = one.split(" = ")[1].split(" ");
    found.add(GOES_TO.get(`${module} ${name}`) ?? module);
  }
  return found;
}

function verify(ref) {
  const [old, now] = [filesOf(ref), filesNow()];
  const [before, after] = [programOf(old), programOf(now)];
  const due = moved(old, before);
  const wrong = [...now.keys()].flatMap((file) => otherWays(file, after));
  const news = new Set(MOVES.map(({ to }) => to));
  const differ = (file, what, a, b) => {
    for (const one of a) if (!b.has(one)) wrong.push(`${file}: no ${what} ${one}`);
    for (const one of b) if (!a.has(one)) wrong.push(`${file}: ${what} ${one} is new`);
  };
  let count = 0;
  for (const file of new Set([...due.keys(), ...now.keys()])) {
    const a = due.get(file);
    if (!a || !now.has(file)) {
      wrong.push(`${file}: ${a ? "is gone" : "is new"}`);
      continue;
    }
    const b = lookAt(file, after);
    differ(file, "import", a.imports, b.imports);
    if (a.notes.join("\n") !== b.notes.join("\n")) wrong.push(`${file}: a comment at its imports`);
    if (news.has(moduleOf(file))) {
      differ(file, "loading of", loadsFor(a.imports), b.loads);
    } else {
      // A file that is not touched loads what it did. In the others an import of only types may not load anything.
      if (old.get(file) !== now.get(file)) {
        const taken = new Set([...a.imports].map((one) => one.split(" = ")[1].split(" ")[0]));
        const plain = a.order.filter((module) => !taken.has(module));
        differ(file, "loading of", new Set([...loadsFor(a.imports), ...plain]), b.loads);
      }
      // Two imports of one file may have become one, so each counts where it first stands.
      const still = new Set(b.order);
      const was = [...new Set(a.order)].filter((module) => still.has(module));
      const is = [...still].filter((module) => !news.has(module));
      if (was.join() !== is.join()) wrong.push(`${file}: its imports have another order`);
    }
    if (a.end !== b.end) wrong.push(`${file}: another end`);
    for (let i = 0; i < Math.max(a.pieces.length, b.pieces.length); i++) {
      const [p, q] = [a.pieces[i], b.pieces[i]];
      count++;
      if (p?.text !== q?.text) {
        const say = (piece) => piece?.text.slice(0, 200) ?? "(nothing)";
        wrong.push(`${file}, statement ${i + 1}, should be:\n${say(p)}\nbut is:\n${say(q)}`);
        break;
      }
      const k = p.names.findIndex((one, at) => one !== q.names[at]);
      if (k >= 0)
        wrong.push(`${file}, ${p.name}: should use ${p.names[k]}, but uses ${q.names[k]}`);
    }
  }
  if (wrong.length > 0) {
    console.error(["Not the same.", ...wrong].join("\n"));
    process.exit(1);
  }
  const changed = [...old].filter(([file, text]) => now.get(file) !== text).length;
  console.log(
    `The same: ${count} statements in ${old.size} files, now in ${now.size}. ${changed} files changed.`,
  );
}

if (process.argv[2] === "--verify") verify(process.argv[3] ?? fail("Which commit?"));
else move();
