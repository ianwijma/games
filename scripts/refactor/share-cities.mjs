// Lets the tests of Crime or Die share their cities: part C3 of the refactor.
//
//   node scripts/refactor/share-cities.mjs
//   npx biome check --write <the files it names>
//
// It reads every test file from git and as a tree, with TypeScript itself. The one thing it changes in a test: `makeCity`
// becomes `cityOf` of `src/testcities.ts`, which gives everybody the same city for the same map. The copies of `cityOf`
// that some files have of their own go. All other code stays word for word. It stops when something in `KEEPS` is not
// there, so no test shares a city by accident because its name changed.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SRC = "games/crime-or-die/src";
/** The last commit in which every test file makes its own cities. */
const BEFORE = "eb38f6c4";

/**
 * Where `makeCity` stays, and why. `all`: in the whole file. `test`: in the test whose title begins like this.
 * `as`: where the city gets this name.
 */
const KEEPS = {
  // It writes in the city.
  "map/code.test.ts": [{ all: true }],
  // Each of their cities is used once, and there are 50 of them in a file.
  "map/lowsliders.test.ts": [{ all: true }],
  "map/highsliders.test.ts": [{ all: true }],
  // They make a city again, to see that it is the same one.
  "map/map.test.ts": [{ test: "the same settings give the same city" }],
  "map/landings.test.ts": [{ as: "again" }],
  "map/quays.test.ts": [{ as: "again" }, { as: "raw2" }],
  "shops/shops.test.ts": [{ as: "other" }],
  "play/beaches.test.ts": [{ all: true }],
  "room/runtime.test.ts": [{ all: true }],
  "room/quota.test.ts": [{ all: true }],
  // They look at how the game works out a city bit by bit, and at what is left of that. So nobody may have begun.
  "traffic/rounds.test.ts": [{ as: "city" }],
  "traffic/bites.test.ts": [{ all: true }],
  // They take the first boat of a kind out of `rounds.at`. Its order depends on the island that was worked out first, so
  // in a city that others were in already it would be another boat from run to run.
  "play/afloat.test.ts": [{ all: true }],
  "room/boats.test.ts": [{ all: true }],
  "room/decks.test.ts": [{ all: true }],
  // They are about the yards, the quarry and what drives there. In a shared city that is worked out before anybody comes.
  "traffic/works.test.ts": [{ all: true }],
  "traffic/freight.test.ts": [{ all: true }],
  // They come near a station, which then gets ready a bit at a time. In a city that others were in it can be ready at once.
  "play/concourse.test.ts": [{ all: true }],
  "play/railway.test.ts": [{ all: true }],
  "play/stationraid.test.ts": [{ all: true }],
  "play/transit.test.ts": [{ all: true }],
  "play/travel.test.ts": [{ all: true }],
  "room/arcade.test.ts": [{ all: true }],
  "room/travellers.test.ts": [{ all: true }],
  // It writes in the city that comes out of a level file, and compares that with this one.
  "level/level.test.ts": [{ all: true }],
  // It runs in a process of its own (`ALONE` in `vitest.config.ts`), so there is nobody to share with.
  "room/noarms.test.ts": [{ all: true }],
};

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1e9 });

/** The first one above it, itself included, that `is` says yes to. */
function above(node, is) {
  let at = node;
  while (at && !is(at)) at = at.parent;
  return at;
}
/** The title of `test("…", …)`, or of `test.each(…)("…", …)`. Null for anything else. */
function titleOf(node) {
  if (!ts.isCallExpression(node)) return null;
  let root = node.expression;
  while (ts.isCallExpression(root) || ts.isPropertyAccessExpression(root)) root = root.expression;
  const [title] = node.arguments;
  const named = ts.isIdentifier(root) && (root.text === "test" || root.text === "it");
  return named && title && ts.isStringLiteralLike(title) ? title.text : null;
}
const nameOf = (declaration) =>
  declaration && ts.isIdentifier(declaration.name) ? declaration.name.text : null;

function fits(keep, id) {
  if (keep.all) return true;
  if (keep.test) return above(id, (n) => titleOf(n)?.startsWith(keep.test)) !== undefined;
  return above(id, (n) => ts.isVariableDeclaration(n) && nameOf(n) === keep.as) !== undefined;
}

/** All names in the code, without those in the imports. */
function namesIn(source) {
  const found = [];
  const look = (node) => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isIdentifier(node)) found.push(node);
    ts.forEachChild(node, look);
  };
  look(source);
  return found;
}

/** The statements of the `cityOf` that part C2 gave some files: the list, the function, and what empties the list. */
function ownMemo(source) {
  const statements = source.statements;
  const made = statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === "cityOf");
  if (!made) return [];
  const list = statements.find(
    (s) =>
      ts.isVariableStatement(s) &&
      s.declarationList.declarations.some((d) => nameOf(d) === "cities"),
  );
  const empties = statements.find(
    (s) => ts.isExpressionStatement(s) && s.getText() === "afterAll(() => cities.clear());",
  );
  if (!list || !empties) throw new Error(`${source.fileName}: another cityOf than that of C2`);
  return [list, made, empties];
}

function change(name) {
  const text = git("show", `${BEFORE}:${SRC}/${name}`);
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.ES2022, true);
  const memo = ownMemo(source);
  const names = namesIn(source).filter((id) => !above(id, (n) => memo.includes(n)));
  const makes = names.filter((id) => id.text === "makeCity");
  const keeps = KEEPS[name] ?? [];
  for (const keep of keeps)
    if (!makes.some((id) => fits(keep, id)))
      throw new Error(`${name}: nothing fits ${JSON.stringify(keep)}`);
  const shared = makes.filter((id) => !keeps.some((keep) => fits(keep, id)));
  if (shared.length === 0 && memo.length === 0) return null;

  // Some files call something else `cityOf`.
  const taken = names.some(
    (id) =>
      id.text === "cityOf" && (ts.isVariableDeclaration(id.parent) || ts.isParameter(id.parent)),
  );
  const called = taken ? "sharedCity" : "cityOf";
  const edits = [
    ...shared.map((id) => ({ start: id.getStart(), end: id.getEnd(), words: called })),
    // With the comment above it.
    ...memo.map((s) => ({ start: s.getFullStart(), end: s.getEnd(), words: "" })),
  ];

  // Imports that nothing uses any more go. Only those that this could have made useless.
  const left = new Set(names.filter((id) => !shared.includes(id)).map((id) => id.text));
  const gone = (e) =>
    ["makeCity", "afterAll", "City", "Settings"].includes(e.name.text) && !left.has(e.name.text);
  const imports = source.statements.filter(ts.isImportDeclaration);
  for (const i of imports) {
    const list = i.importClause?.namedBindings;
    if (!list || !ts.isNamedImports(list) || !list.elements.some(gone)) continue;
    const stay = list.elements.filter((e) => !gone(e));
    if (stay.length === 0 && !i.importClause.name)
      edits.push({ start: i.getStart(), end: i.getEnd() + 1, words: "" });
    else {
      const words = `{ ${stay.map((e) => e.getText()).join(", ")} }`;
      edits.push({ start: list.getStart(), end: list.getEnd(), words });
    }
  }
  const from = posix.relative(posix.dirname(name), "testcities");
  const path = from.startsWith(".") ? from : `./${from}`;
  const what = taken ? `cityOf as ${called}` : called;
  const end = imports.at(-1).getEnd();
  edits.push({ start: end, end, words: `\nimport { ${what} } from "${path}";` });

  // From the end to the start, so the places before an edit stay right.
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  const out = edits.reduce((t, e) => t.slice(0, e.start) + e.words + t.slice(e.end), text);
  writeFileSync(`${ROOT}/${SRC}/${name}`, out);
  return { shared: shared.length, kept: makes.length - shared.length };
}

const files = git("ls-tree", "-r", "--name-only", BEFORE, SRC)
  .split("\n")
  .filter((f) => /\.test\.tsx?$/.test(f))
  .map((f) => f.slice(SRC.length + 1));
for (const name of Object.keys(KEEPS))
  if (!files.includes(name)) throw new Error(`${name} is not there`);
let [many, shared, kept] = [0, 0, 0];
for (const name of files) {
  const done = change(name);
  if (!done) continue;
  many++;
  shared += done.shared;
  kept += done.kept;
  console.log(`${SRC}/${name}`);
}
console.error(`${many} files: ${shared} places share a city, ${kept} in them make their own.`);
