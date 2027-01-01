// Guards how the files of Crime or Die hang together, see docs/crime-or-die/refactor/decisions.md.
//
//   node scripts/check-structure.mjs                red when something is wrong that was not wrong before
//   node scripts/check-structure.mjs --list         also shows every circle, with types too, and all big files
//   node scripts/check-structure.mjs --allowed      prints what "allowed" in structure.json should be today
//   node scripts/check-structure.mjs --sheets       prints what "sheets" in there should be today
//   node scripts/check-structure.mjs --reexports    the same for "reexports"
//   node scripts/check-structure.mjs --typecircles  the same for "typeCircles"
//
// The rules are in games/crime-or-die/structure.json. What is wrong today is in there under "allowed". That list may
// only get shorter: take a line out when its import is gone, and never add one. Who renames a file changes its name there.
//
// Red:     - a folder that takes a value from a folder it may not use, and the same for what the host loads
//          - a circle of files that take values from each other, and a file that changes another file when it loads
//          - who takes something, a type too, through a file under "barrels" and is in no folder that is named there
//          - a style sheet that loads at another place than under "sheets". There, two entries that disagree about an order, and a sheet of
//            one of them between two that both have. What loads later with `import()`, and a page that is not there, it does not check
//          - a feature folder that breaks a rule: see "A feature folder" below, and "features" in structure.json
//          - a file under "contracts" that takes a value
//          - an `export … from` that is not under "reexports"
//          - a file in a circle, types counted too, that is not in that circle under "typeCircles"
//          - a screen, chance, a clock or a timer in the folders under "pure", and a package under "screens" there
// Counted: types the wrong way, and the biggest files.
//
// Tests are left out, and so are their helpers (`test*.ts`): nothing in the game imports them. They only count for the
// barrels, as who takes one thing there gets everything behind it, and for a feature that uses another one.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const RULES = "games/crime-or-die/structure.json";
const CODE = /(?<!\.d)\.tsx?$/;
const TEST = /(^|\/)test[^/]*$|\.test\.tsx?$/;

/** The code of the game by name: `play/town.ts` for what is in `src`, and `cli/page.ts`. Or only its tests and helpers. */
export function read(game, tests = false) {
  const files = new Map();
  for (const [dir, before] of [
    ["src", ""],
    ["cli", "cli/"],
  ]) {
    for (const found of readdirSync(path.join(game, dir), { recursive: true }).sort()) {
      const name = before + found.split(path.sep).join("/");
      if (!CODE.test(name) || TEST.test(name) !== tests) continue;
      files.set(name, readFileSync(path.join(game, dir, found), "utf8"));
    }
  }
  return files;
}

/** Every file in the feature folders by name, whatever it is. What begins with a dot is of an editor, or of a Mac. */
function namesOfFeatures(game) {
  const at = path.join(game, "src/features");
  if (!existsSync(at)) return [];
  return readdirSync(at, { recursive: true, withFileTypes: true })
    .filter((one) => !one.isDirectory() && !one.name.startsWith("."))
    .map((one) => path.relative(path.join(game, "src"), path.join(one.parentPath, one.name)))
    .map((name) => name.split(path.sep).join("/"))
    .sort();
}

// --- The code as TypeScript sees it

const ROOT = "/game/";
const pathOf = (name) => ROOT + (name.startsWith("cli/") ? name : `src/${name}`);
const nameOf = (at) => at.slice(ROOT.length).replace(/^src\//, "");
const fileOf = (node) => nameOf(node.getSourceFile().fileName);
const lineOf = (node) => {
  const source = node.getSourceFile();
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
};

const OPTIONS = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  allowImportingTsExtensions: true,
  jsx: ts.JsxEmit.Preserve,
  noLib: true,
  types: [],
};

/** A file is only read as a tree once, also when the test looks at the whole game again. */
const trees = new Map();
function treeOf(at, text, how) {
  const known = trees.get(at);
  if (known?.text === text) return known;
  const tree = ts.createSourceFile(at, text, how, true);
  trees.set(at, tree);
  return tree;
}

/** These files as one program. No types are worked out: only which name means what, so it is quick. */
function programOf(files, manifest) {
  const texts = new Map([...files].map(([name, text]) => [pathOf(name), text]));
  texts.set(`${ROOT}package.json`, manifest);
  const dirs = new Set();
  for (const at of texts.keys()) {
    for (let dir = path.posix.dirname(at); !dirs.has(dir); dir = path.posix.dirname(dir)) {
      dirs.add(dir);
    }
  }
  const host = {
    fileExists: (at) => texts.has(at),
    readFile: (at) => texts.get(at),
    directoryExists: (at) => dirs.has(at.replace(/(.)\/$/, "$1")),
    // `how` also says that every file is a module, with names of its own.
    getSourceFile: (at, how) => (texts.has(at) ? treeOf(at, texts.get(at), how) : undefined),
    resolveModuleNameLiterals: (names, from) => names.map(({ text }) => resolve(from, text)),
    getCanonicalFileName: (at) => at,
    useCaseSensitiveFileNames: () => true,
    getCurrentDirectory: () => "/game",
    getDefaultLibFileName: () => "lib.d.ts",
    getNewLine: () => "\n",
    writeFile: () => {},
  };
  const resolved = new Map();
  const resolve = (from, to) => {
    const key = `${path.posix.dirname(from)} ${to}`;
    if (!resolved.has(key)) resolved.set(key, ts.resolveModuleName(to, from, OPTIONS, host));
    return resolved.get(key);
  };
  const program = ts.createProgram({
    rootNames: [...files.keys()].map(pathOf),
    options: OPTIONS,
    host,
  });
  /** Which file an import means, or undefined for a package, a style sheet and what is not code of the game. */
  const target = (from, to) => {
    const found = resolve(pathOf(from), to).resolvedModule;
    const name = found && nameOf(found.resolvedFileName);
    return files.has(name) ? name : undefined;
  };
  return {
    checker: program.getTypeChecker(),
    sources: [...files.keys()].map((name) => program.getSourceFile(pathOf(name))),
    target,
  };
}

// --- What a file imports

/**
 * The imports of one file, as `{ to, line, kind, names }`:
 * - "value": the other file loads first. `import { type A } from` counts too: with `verbatimModuleSyntax` it still loads.
 *   So does an `import()` that runs while the file loads: those are in `onLoad`.
 * - "type": gone when the game is built.
 * - "lazy": any other `import()`, so only when somebody asks.
 */
export function importsOf(source, onLoad = new Set()) {
  const found = [];
  const add = (node, to, kind, names) => {
    if (to && ts.isStringLiteralLike(to)) {
      found.push({ to: to.text, line: lineOf(node), kind, names });
    }
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      const kind = node.importClause?.isTypeOnly ? "type" : "value";
      add(node, node.moduleSpecifier, kind, takenBy(node.importClause));
    } else if (ts.isExportDeclaration(node)) {
      const names = node.exportClause ? takenIn(node.exportClause) : ["*"];
      add(node, node.moduleSpecifier, node.isTypeOnly ? "type" : "value", names);
    } else if (ts.isImportTypeNode(node)) {
      add(node, node.argument.literal, "type", ["import()"]);
    } else if (isImportCall(node)) {
      add(node, node.arguments[0], onLoad.has(node) ? "value" : "lazy", ["import()"]);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const isImportCall = (node) =>
  ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword;

/** The names that are taken, as the other file calls them. `(loads it)` when it is only loaded. */
function takenBy(clause) {
  const names = clause?.name ? ["default"] : [];
  if (clause?.namedBindings) names.push(...takenIn(clause.namedBindings));
  return names.length > 1 ? names.filter((n) => n !== "(loads it)") : [names[0] ?? "(loads it)"];
}
function takenIn(bindings) {
  if (!bindings.elements) return ["*"];
  const names = bindings.elements
    .filter((e) => !e.isTypeOnly)
    .map((e) => (e.propertyName ?? e.name).text);
  return names.length > 0 ? names : ["(loads it)"];
}

/**
 * What a file gives on that it took from another one, as `{ to, name, line }`: `export … from`, and `export { a }` or
 * `export default a` of something it imported. Types too. `const b = a; export { b }` is not seen.
 */
export function reexportsOf(source) {
  const [brought, found] = [new Map(), []];
  const nameOfPart = (e) => (e.propertyName ?? e.name).text;
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || !node.importClause) continue;
    const { name, namedBindings } = node.importClause;
    const to = node.moduleSpecifier.text;
    if (name) brought.set(name.text, { to, name: "default" });
    if (!namedBindings) continue;
    if (ts.isNamespaceImport(namedBindings)) {
      brought.set(namedBindings.name.text, { to, name: "*" });
      continue;
    }
    for (const e of namedBindings.elements) brought.set(e.name.text, { to, name: nameOfPart(e) });
  }
  for (const node of source.statements) {
    const line = lineOf(node);
    if (ts.isExportAssignment(node) && ts.isIdentifier(node.expression)) {
      const own = brought.get(node.expression.text);
      if (own) found.push({ ...own, line });
    }
    if (!ts.isExportDeclaration(node)) continue;
    const { exportClause: clause, moduleSpecifier } = node;
    const all = clause && ts.isNamedExports(clause) ? clause.elements.map(nameOfPart) : ["*"];
    for (const name of all) {
      const own = moduleSpecifier ? { to: moduleSpecifier.text, name } : brought.get(name);
      if (own) found.push({ ...own, line });
    }
  }
  return found;
}

// --- A screen, chance, a clock and timers

/** Nothing of these may be used, and of `Math` and `Date` not this. */
const NEVER = new Set([
  ...["setTimeout", "setInterval", "requestAnimationFrame", "crypto", "performance"],
  ...["window", "document", "navigator", "localStorage", "sessionStorage"],
]);
const IN_PART = new Map([
  ["Math", "random"],
  ["Date", "now"],
]);
const AROUND = new Set(["globalThis", "self"]);

/**
 * Where a file uses the screen, asks for chance, looks at a clock or starts a timer, as `{ line, code }`. It goes by what a name means,
 * so a `crypto` or a `window` of the file itself is fine. `const m = Math; m.random()` is not seen, and neither is what a package does.
 */
function impureIn(source, checker) {
  const found = [];
  const isGlobal = (name) => {
    const symbol = ts.isShorthandPropertyAssignment(name.parent)
      ? checker.getShorthandAssignmentValueSymbol(name.parent)
      : checker.getSymbolAtLocation(name);
    return !symbol?.declarations?.length;
  };
  const isKnown = (name) => NEVER.has(name) || IN_PART.has(name) || AROUND.has(name);
  /** `Math` for `Math` and for `globalThis.Math`. */
  const globalOf = (node) => {
    const e = bare(node);
    if (ts.isIdentifier(e)) return isKnown(e.text) && isGlobal(e) ? e.text : "";
    return isAccess(e) && AROUND.has(globalOf(e.expression)) ? (keyOf(e) ?? "") : "";
  };
  /** Whether `of.key` is one of them. */
  const isImpure = (of, key) =>
    NEVER.has(of) || (AROUND.has(of) ? NEVER.has(key) : !!of && IN_PART.get(of) === key);
  const add = (node) => found.push({ line: lineOf(node), code: node.getText().split("\n")[0] });
  const visit = (node) => {
    if (ts.isTypeNode(node)) return;
    if (isAccess(node)) {
      if (isImpure(globalOf(node.expression), keyOf(node))) {
        add(node);
        return;
      }
      visit(node.expression);
      if (ts.isElementAccessExpression(node)) visit(node.argumentExpression);
      return;
    }
    if (ts.isBindingElement(node)) {
      // `{ performance: p }` is a name of something else.
      if (node.initializer) visit(node.initializer);
      if (!ts.isIdentifier(node.name)) visit(node.name);
      return;
    }
    if (ts.isIdentifier(node) && NEVER.has(globalOf(node))) add(node);
    // `new Date(0)` says which moment it means. `new Date()` and `Date()` are now.
    const makes = ts.isNewExpression(node) || ts.isCallExpression(node);
    if (makes && globalOf(node.expression) === "Date") {
      if (ts.isCallExpression(node) || !node.arguments?.length) add(node);
    }
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name)) {
      const of = node.initializer ? globalOf(node.initializer) : "";
      const taken = node.name.elements.map((e) => (e.propertyName ?? e.name).getText());
      if (!NEVER.has(of) && taken.some((name) => isImpure(of, name))) add(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// --- A feature folder
//
// `features/<feature>/<layer>.ts`. The first word of the name of a file says its layer, and `rules-ring.ts` is a second file of the
// layer `rules`. Each layer has a line under "features" in structure.json:
//
//   values   the folder that it is like: it may take values from there, and from whatever that folder may use. Null: from nowhere
//   types    the same for types
//   screen   false: nothing of what the host never loads, and no package under "screens"
//   own      which other layers of its own folder it may use. Its own layer always, but never in a circle
//   second   the same, but only the second files of those layers. The main one of `app` has a style sheet, and the order of those does not
//            show who took it: the list loads the apps first anyway. So such a second file takes nothing from its main one either
//   pure     no chance, no clock, no timers and no screen
//   endings  when a file of it may end in something else than `.ts`
//   taken    a list has to take something of its main file, or somebody forgot its line. "folder": or another main file of its own folder
//            does, as a sound that only its own screen makes. What the list takes is not looked at: with `SIZE` alone it is green too
//   whole    a list has to take every value that its main file exports, because nobody else uses those
//
// Under "lists" is who takes something from a feature: which file, and from which layer. "*" is from all. Everybody else only gets
// types, from `types.ts`.

const FEATURES = "features/";
const NO_FEATURES = { layers: {}, lists: {} };
const featuresOf = (rules) => rules.features ?? NO_FEATURES;

/** Where a file of a feature stands: `{ feature, layer, isMain }`. Without a layer its name is wrong. Undefined: it is of none. */
function placeOf(file, { layers }) {
  if (!file.startsWith(FEATURES)) return undefined;
  const [, feature, name, deeper] = file.split("/");
  if (!name || deeper) return { feature };
  const [, layer, more, ending] = /^([a-z]+)((?:-[a-z0-9]+)*)\.([a-z]+)$/.exec(name) ?? [];
  if (!layer || !Object.hasOwn(layers, layer)) return { feature };
  if (!(layers[layer].endings ?? ["ts"]).includes(ending)) return { feature };
  return { feature, layer, isMain: !more };
}

/** What is wrong with the names of these files. */
function nameProblems(names, rules) {
  const { layers } = featuresOf(rules);
  const all = new Set(names);
  const right = Object.entries(layers)
    .flatMap(([layer, { endings = ["ts"] }]) => endings.map((ending) => `${layer}.${ending}`))
    .join(", ");
  const problems = [];
  for (const file of names) {
    if (!file.startsWith(FEATURES) || placeOf(file, { layers }).layer) continue;
    const [, feature, name, deeper] = file.split("/");
    const base = file.replace(/\.json$/, "");
    const isPins = base !== file && [".ts", ".tsx"].some((end) => all.has(`${base}.test${end}`));
    if (name && !deeper && (TEST.test(file) || isPins)) continue;
    let why = `The name of a file says its layer: ${right}. A second file of a layer is \`rules-ring.ts\`.\n    Else it is a test, or \`rules.json\` with the pins of \`rules.test.ts\`.`;
    if (!name) why = `It is in no feature. Give it a folder: ${FEATURES}<feature>/.`;
    else if (deeper) {
      why = `A feature has no folders in it. A second file of a layer is \`rules-ring.ts\`.`;
    } else if (/^scene\b/.test(name)) {
      why =
        "A scene stays in scenes/, in one of its lists: the lock plays the scenes of a pull request on the base too, and takes only that folder there.";
    }
    problems.push(`${file} has no place in the feature ${feature}.\n    ${why}`);
  }
  return problems;
}

/** The names of all values that a file exports. A type is none. */
function valuesOf(source, checker) {
  const file = checker.getSymbolAtLocation(source);
  const isValue = (one) => {
    const own = one.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(one) : one;
    return (own.flags & ts.SymbolFlags.Value) !== 0;
  };
  if (!file) return [];
  const all = checker.getExportsOfModule(file).filter(isValue);
  return all.map((one) => one.name).sort();
}

/**
 * What stands in a feature and in no list, as `{ file, names, lists, inFolder }`: somebody forgot its line, and then it does nothing at
 * all. `names` is empty when it is about the whole file, and `lists` says where the line goes. `inFolder`: its own folder may use it
 * instead. `values`: all imports that are more than a type.
 */
function forgottenIn({ sources, checker }, values, rules) {
  const { layers, lists } = featuresOf(rules);
  const files = new Set(sources.map(fileOf));
  // One that is gone is red for that already. And who takes all, with "*", is the list of no layer.
  const there = Object.keys(lists).filter((list) => files.has(list));
  return sources.flatMap((source) => {
    const file = fileOf(source);
    const { feature, layer, isMain } = placeOf(file, { layers }) ?? {};
    const { taken, whole } = layers[layer] ?? {};
    const mine = there.filter((list) => lists[list].includes(layer));
    if (!isMain || (!taken && !whole) || mine.length === 0) return [];
    const inFolder = taken === "folder";
    const isOwn = (from) => {
      const other = placeOf(from, { layers });
      return other?.feature === feature && other.isMain;
    };
    // Who only loads it, or takes nothing but a type from it, gives it no line.
    const by = new Set(
      values
        .filter(({ from, to }) => to === file && (mine.includes(from) || (inFolder && isOwn(from))))
        .flatMap((e) => e.names.map(({ name }) => name))
        .filter((name) => name !== "(loads it)"),
    );
    if (!whole) return by.size > 0 ? [] : [{ file, names: [], lists: mine, inFolder }];
    const names = by.has("*") ? [] : valuesOf(source, checker).filter((name) => !by.has(name));
    return names.length > 0 ? [{ file, names, lists: mine, inFolder }] : [];
  });
}

/** Why this import may not be there, or undefined. Only for what goes into a feature or comes out of one. */
function whyNot({ from, to, kind }, rules) {
  const { layers, lists } = featuresOf(rules);
  const [a, b] = [placeOf(from, { layers }), placeOf(to, { layers })];
  const isType = kind === "type";
  if (a && b) {
    if (a.feature !== b.feature) {
      return "A feature never uses another feature, no type either. What both need goes to play/, room/ or draw/.";
    }
    if (!a.layer || !b.layer) return undefined;
    if (a.layer === b.layer) {
      const by = Object.keys(layers).filter((one) => layers[one].second?.includes(b.layer));
      if (a.isMain || !b.isMain || by.length === 0) return undefined;
      return `\`${by.join("` and `")}\` may use a second file of \`${b.layer}\`, and would load the main one with it. So it takes nothing from that.`;
    }
    const { own, second = [] } = layers[a.layer];
    if (own.includes(b.layer) || (second.includes(b.layer) && !b.isMain)) return undefined;
    const more = second.map((one) => ` And a second file of \`${one}\`, such as \`${one}-cards\`.`);
    return `Of its own folder \`${a.layer}\` may use: ${own.join(", ") || "nothing"}.${more.join("")}`;
  }
  if (b) {
    const may = lists[from];
    // What has no right name is red for that already.
    if (may === "*" || !b.layer) return undefined;
    if (b.isMain && (may?.includes(b.layer) || (isType && b.layer === "types"))) return undefined;
    if (isType) return "Of a feature others know only the types, and only those in its `types.ts`.";
    if (may) return `This list takes only the file \`${may.join("` and `")}\` of a feature.`;
    const all = Object.entries(lists).map(([list, of]) => `${list} (${of === "*" ? "all" : of})`);
    return (
      `Only a list takes a value from a feature: ${all.join(", ")}.\n` +
      `    Is this a new list? Then it gets its line under "lists" in ${RULES}, and the lead has to agree to it first.`
    );
  }
  if (!a?.layer) return undefined;
  const contract = Object.keys(rules.contracts ?? {}).find((c) => rules.contracts[c].includes(to));
  if (contract)
    return `${to} loads the features. What it asks of one is in ${contract}: take that.`;
  if (lists[to] && !isType) return `${to} loads the features, so take only types from it.`;
  const { values, types, screen } = layers[a.layer];
  const like = isType ? types : values;
  if (!like) return `\`${a.layer}\` takes only types.`;
  const may = [like, ...rules.folders[like]].filter(
    (folder) => isType || screen !== false || !rules.host.never.includes(folder),
  );
  if (may.includes(folderOf(to)) || !(folderOf(to) in rules.folders)) return undefined;
  return `\`${a.layer}\` may take ${isType ? "types" : "values"} from: ${may.join(", ")}. Move what it needs to one of those.`;
}

/** The same for a style sheet. */
function whyNoSheet({ from, to }, rules) {
  const [a, b] = [from, to].map((file) => placeOf(file, featuresOf(rules)));
  if (!a && !b) return undefined;
  // Not a second file: another layer may use that, and would load the sheet with it.
  if (a?.feature === b?.feature && a.isMain && a.layer === b.layer) return undefined;
  return (
    "The style sheet of a feature is `hud.css`, and that of its app on the phone `app.css`. Only the file of the same name loads" +
    " that (`hud.tsx`, or `hud.ts` when it has no picture), and no other one. That one loads a second sheet too, such as `hud-line.css`."
  );
}

// --- Circles

/** Groups of files that all reach each other over these imports, the biggest first. */
export function circlesOf(edges) {
  const next = new Map();
  for (const { from, to } of edges) {
    for (const file of [from, to]) if (!next.has(file)) next.set(file, []);
    next.get(from).push(to);
  }
  // Tarjan: `low` is the earliest file that can be reached from here and is still open.
  const [index, low, stack, open, found] = [new Map(), new Map(), [], new Set(), []];
  const visit = (file) => {
    index.set(file, index.size);
    low.set(file, index.get(file));
    stack.push(file);
    open.add(file);
    for (const to of next.get(file)) {
      if (!index.has(to)) visit(to);
      if (open.has(to)) low.set(file, Math.min(low.get(file), low.get(to)));
    }
    if (low.get(file) !== index.get(file)) return;
    const group = stack.splice(stack.indexOf(file));
    for (const one of group) open.delete(one);
    if (group.length > 1 || next.get(file).includes(file)) found.push(group.sort());
  };
  for (const file of next.keys()) if (!index.has(file)) visit(file);
  return found.sort((a, b) => b.length - a.length || (a[0] < b[0] ? -1 : 1));
}

/** The shortest circle that this import is part of, as imports. */
function around(edge, inside) {
  const by = new Map([[edge.to, null]]);
  for (const file of by.keys()) {
    if (file === edge.from) break;
    for (const e of inside) if (e.from === file && !by.has(e.to)) by.set(e.to, e);
  }
  const back = [];
  for (let e = by.get(edge.from); e; e = by.get(e.from)) back.unshift(e);
  return [edge, ...back];
}

// --- The order of the style sheets

/**
 * The style sheets that load with this file, in their order, as `{ sheet, through }`: the files that lead to it, and the last one
 * imports it. What a file imports loads before it, in the order in which it says so, and nothing loads twice. Of two rules that are
 * as strong the one that loaded later wins, so **this order is a part of what the game looks like**, and it is made by who imports
 * whom. `loads`: of each file what it imports, in its order.
 */
export function sheetsFrom(entry, loads) {
  const [seen, sheets] = [new Set([entry]), []];
  const visit = (file, through) => {
    for (const to of loads.get(file) ?? []) {
      if (seen.has(to)) continue;
      seen.add(to);
      if (to.endsWith(".css")) sheets.push({ sheet: to, through });
      else visit(to, [...through, to]);
    }
  };
  visit(entry, [entry]);
  return sheets;
}

/** What is wrong with the sheets of one entry. `was`: their names in the order they should have. */
function sheetProblems(entry, was, now) {
  const by = new Map(now.map(({ sheet, through }) => [sheet, through.join(" > ")]));
  const names = [...by.keys()];
  const problems = [];
  for (const sheet of was) {
    if (by.has(sheet)) continue;
    problems.push(
      `${sheet} no longer loads with ${entry}.\n` +
        `    If it is gone, or has another name, change that line under "sheets" in ${RULES}. Else somebody has to import it.`,
    );
  }
  for (const [i, sheet] of names.entries()) {
    if (was.includes(sheet)) continue;
    problems.push(
      `${sheet} is new, and loads ${i > 0 ? `behind ${names[i - 1]}` : "first"} with ${entry}.\n` +
        `    It comes through ${by.get(sheet)}.\n` +
        `    When that is where it belongs, add it at that place under "sheets" in ${RULES}.`,
    );
  }
  const [x, y] = [was.filter((s) => by.has(s)), names.filter((s) => was.includes(s))];
  const k = x.findIndex((sheet, i) => sheet !== y[i]);
  // One that moved moves all others. The first is enough to find it.
  if (k >= 0) {
    problems.push(
      `${y[k]} loads before ${x[k]} with ${entry}, and it has to be the other way round.\n` +
        `    It comes through ${by.get(y[k])}.\n` +
        `    ${x[k]} comes through ${by.get(x[k])}.\n` +
        "    Of two rules that are as strong the later one wins, so another order is another look, and no test sees that.\n" +
        "    The order of the imports makes it. Look for the file that both ways have in common, and what it imports first.",
    );
  }
  return problems;
}

/**
 * Two entries that load the same two sheets the other way round. The bundler of the site (Turbopack) takes that for a sign that their order
 * makes no difference. Then it may put both in one file, in the order of one of the two, and the other page gets that file as well. Whether
 * it does hangs on how big they are, so it can begin with a change somewhere else. `sheets`: as in the rules, what each entry should load.
 */
export function sheetsThatDisagree(sheets) {
  const all = Object.entries(sheets);
  return all.flatMap(([entry, own], i) =>
    all.slice(i + 1).flatMap(([other, theirs]) => {
      const both = own.filter((sheet) => theirs.includes(sheet));
      const k = both.findIndex(
        (sheet, n) => n > 0 && theirs.indexOf(sheet) < theirs.indexOf(both[n - 1]),
      );
      if (k < 0) return [];
      // The first is enough to find it: one that moved passes all others.
      const [first, second] = [both[k - 1], both[k]];
      return [
        `${first} loads before ${second} with ${entry}, and behind it with ${other}.\n` +
          "    When two pages do not agree, the bundler takes it that the order makes no difference. It may join such sheets in one file that\n" +
          "    both pages get, and then one of them looks different. Only the built site shows that.\n" +
          `    Let both load them in the same order, and put them so under "sheets" in ${RULES}.`,
      ];
    }),
  );
}

/**
 * A sheet of one entry that stands between two that another entry has as well. What both share goes in one file, when it is small enough, and
 * this one then loads behind all of it, or before. So it moved, though both entries agree: in part Q6 that was `room.css`, with the casino.
 */
export function sheetsBetween(sheets) {
  const all = Object.entries(sheets);
  return all.flatMap(([entry, own]) =>
    all.flatMap(([other, theirs]) => {
      if (other === entry) return [];
      const shared = own.map((sheet) => theirs.includes(sheet));
      const [first, last] = [shared.indexOf(true), shared.lastIndexOf(true)];
      const between = own.slice(first, last).filter((_, i) => !shared[first + i]);
      if (between.length === 0) return [];
      return [
        `${entry} loads ${between.join(" and ")} between two sheets that ${other} has too.\n` +
          "    The bundler can join all that both pages share in one file, and then this loads behind all of that. Only the built site shows it.\n" +
          `    What both share stands together: ${own[first]} up to ${own[last]}. Import what only ${entry} has behind that.`,
      ];
    }),
  );
}

// --- What a file does to another file when it loads

const CHANGES = new Set(
  "push unshift splice pop shift sort reverse fill copyWithin set add delete clear".split(" "),
);
const LOOPS = new Set(
  "forEach map flatMap filter reduce some every find findIndex from".split(" "),
);
const ON_OBJECT = new Set("assign defineProperty defineProperties setPrototypeOf set".split(" "));
/** What these give is a part of the list itself, not a copy. */
const GIVES = new Set(["get", "find", "at"]);

/**
 * Follows the code that runs while a file loads, into the functions it calls, in whichever file of the game they are.
 * Gives `{ changes, onLoad }`: where a file changes something that belongs to another file, as
 * `{ from, to, line, name, code }`, and every `import()` that runs.
 *
 * A change is `theirs.x = 1`, `LIST.push(x)`, `Object.assign(theirs, x)`, a call of a function that does one of those to
 * something at the top of its file, and a call of something of theirs that cannot be looked into when nobody uses the
 * answer. Names are those of TypeScript, so a local `LIST` is not the imported one, and `const l = LIST` is.
 *
 * It is a net with holes, not a proof. It cannot see: a name that gets its value later (`let l; l = LIST`), one of two
 * (`(a ?? LIST).push(x)`), a list that a function hands out (`listOf().push(x)`), a part of a copy (`[...LIST][0].x = 1`),
 * a method that is only known by its type, `LIST.push.call(…)`, getters, decorators, a default inside `{ a = … }`, what
 * runs after a `then` or a timer, and what is told to a package.
 */
function followLoading({ checker, sources }) {
  const changes = [];
  const onLoad = new Set();
  const busy = new Set();

  const real = (symbol) =>
    symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  const symbolOf = (name) => real(checker.getSymbolAtLocation(name));

  /**
   * What an expression stands for: `at` is where that was made. With `fn` or `cls` it can be called, `value` is what it
   * was made as, and `local` means that it is gone when its function is done. `env` knows the parameters.
   */
  const origin = (expression, env) => {
    const e = bare(expression);
    if (e.kind === ts.SyntaxKind.ThisKeyword) return env.get("this");
    if (isFunction(e)) return { at: e, fn: e, env };
    if (ts.isClassExpression(e)) return { at: e, cls: e, env };
    if (ts.isIdentifier(e)) return fromSymbol(symbolOf(e), env);
    if (isAccess(e)) {
      const key = keyOf(e);
      const inner = bare(e.expression);
      const space = ts.isIdentifier(inner) ? symbolOf(inner) : undefined;
      if (space && space.flags & ts.SymbolFlags.ValueModule) {
        const member = key && checker.tryGetMemberInModuleExports(key, space);
        return fromSymbol(real(member), env);
      }
      const of = origin(inner, env);
      return of && memberOf(of, key, env);
    }
    if (ts.isCallExpression(e)) {
      const callee = bare(e.expression);
      if (isAccess(callee) && GIVES.has(keyOf(callee))) {
        const of = origin(callee.expression, env);
        return of && { ...of, value: undefined };
      }
    }
    return undefined;
  };

  const fromSymbol = (symbol, env) => {
    if (!symbol) return undefined;
    if (env.has(symbol)) return env.get(symbol);
    const at = symbol.declarations?.find((d) => ts.isFunctionDeclaration(d) && d.body);
    if (at) return { at, fn: at, env };
    const made = symbol.valueDeclaration;
    if (!made || busy.has(made)) return undefined;
    if (ts.isClassDeclaration(made)) return { at: made, cls: made, env };
    const variable = ts.findAncestor(made, (n) => !ts.isBindingElement(n) && !isPattern(n));
    if (!variable || !ts.isVariableDeclaration(variable)) return undefined;
    // `[...copy] = LIST` is a list of its own.
    if (made.dotDotDotToken) return { at: made, local: isLocal(made) };
    // Another name for something, or a part of it?
    busy.add(made);
    const loop = variable.parent.parent;
    const source = ts.isForOfStatement(loop) ? loop.expression : variable.initializer;
    const of = source && origin(source, env);
    busy.delete(made);
    if (of)
      return variable === made && source === variable.initializer
        ? of
        : { ...of, value: undefined };
    const value = variable === made && source ? bare(source) : undefined;
    return { at: made, value, local: isLocal(made) };
  };

  /** `of.key`: a function when that can be found, and else a part of `of`. */
  const memberOf = (of, key, env) => {
    const part = { at: of.at, local: of.local };
    let members = [];
    if (of.cls) members = of.cls.members.filter(isStatic);
    else if (of.value && ts.isObjectLiteralExpression(of.value)) members = of.value.properties;
    else if (of.value && ts.isNewExpression(of.value)) {
      members = origin(of.value.expression, env)?.cls?.members.filter((m) => !isStatic(m)) ?? [];
    }
    const member = members.find((m) => key && m.name?.text === key && (m.body || !isFunction(m)));
    if (!member) return part;
    if (isFunction(member)) return { ...part, fn: member, env, self: of };
    if (ts.isShorthandPropertyAssignment(member)) {
      return fromSymbol(real(checker.getShorthandAssignmentValueSymbol(member)), env) ?? part;
    }
    const value = member.initializer && bare(member.initializer);
    if (!value) return part;
    if (isFunction(value)) return { ...part, fn: value, env, self: of };
    return origin(value, env) ?? { ...part, value };
  };

  for (const source of sources) {
    const file = fileOf(source);
    const entered = new Set();
    const told = new Set();

    const change = (thing, site) => {
      if (!thing || thing.local) return;
      const to = fileOf(thing.at);
      const key = `${site.pos} ${site.end} ${to}`;
      if (to === file || told.has(key)) return;
      told.add(key);
      const what = site.expression ?? site.left ?? site.operand;
      const code = site.getText().split("\n")[0].slice(0, 60);
      changes.push({ from: file, to, line: lineOf(site), name: what.getText(), code });
    };

    /** `x = 1` gives the name itself something else, `x.y = 1` changes what it stands for. */
    const write = (left, env, site) => {
      const e = bare(left);
      if (ts.isIdentifier(e)) {
        const made = symbolOf(e)?.valueDeclaration;
        if (made) change({ at: made, local: isLocal(made) }, site);
      } else if (isAccess(e)) {
        change(origin(e.expression, env), site);
      } else if (ts.isArrayLiteralExpression(e)) {
        for (const one of e.elements)
          write(ts.isSpreadElement(one) ? one.expression : one, env, site);
      } else if (ts.isObjectLiteralExpression(e)) {
        for (const one of e.properties)
          write(one.initializer ?? one.expression ?? one.name, env, site);
      } else if (ts.isBinaryExpression(e)) write(e.left, env, site);
    };

    /** Runs a function with what it is given. `site` is the last place in this file, where the report points. */
    const enter = ({ fn, env, self }, given, site, unused) => {
      if (!fn.body) return;
      const from = fileOf(fn) === file ? "" : `${site.pos} ${site.end}`;
      const key = [from, unused, fileOf(fn), fn.pos, ...[self, ...given].map(idOf)].join(" ");
      if (entered.has(key)) return;
      entered.add(key);
      const inside = new Map(env).set("unused", unused);
      if (!ts.isArrowFunction(fn)) inside.set("this", self);
      fn.parameters.forEach((parameter, i) => {
        const whole = ts.isIdentifier(parameter.name);
        const left = i >= given.length ? parameter.initializer : undefined;
        if (left) run(left, inside, site);
        const from = left ? origin(left, inside) : given[i];
        for (const name of namesIn(parameter.name)) {
          const symbol = checker.getSymbolAtLocation(name);
          const thing = name.parent.dotDotDotToken ? undefined : from;
          inside.set(symbol, thing && !whole ? { ...thing, value: undefined } : thing);
        }
      });
      run(fn.body, inside, site);
    };

    const construct = ({ cls, env }, given, site) => {
      const base = baseOf(cls);
      const above = base && origin(base, env);
      const parent = above?.cls && above.cls !== cls ? above : undefined;
      const inside = new Map(env).set("super", parent);
      // Without a constructor of its own, the one above gets the same. Else `super(…)` says what it gets.
      if (parent && !cls.members.some(ts.isConstructorDeclaration)) construct(parent, given, site);
      for (const member of cls.members) {
        if (ts.isConstructorDeclaration(member)) {
          enter({ fn: member, env: inside }, given, site, true);
        } else if (ts.isPropertyDeclaration(member) && member.initializer && !isStatic(member)) {
          run(member.initializer, env, site);
        }
      }
    };

    const call = (node, env, site) => {
      if (isImportCall(node)) {
        onLoad.add(node);
        return;
      }
      const callee = bare(node.expression);
      const args = [...(node.arguments ?? [])];
      const isSuper = callee.kind === ts.SyntaxKind.SuperKeyword;
      const target = isSuper ? env.get("super") : origin(callee, env);
      const given = () => args.map((arg) => origin(arg, env));
      if (isSuper || ts.isNewExpression(node)) {
        if (target?.cls) construct(target, given(), site);
        return;
      }
      const unused = isUnused(node, env.get("unused"));
      if (target?.fn) {
        enter(target, given(), site, unused);
        return;
      }
      const on = isAccess(callee) ? callee.expression : undefined;
      const method = on && keyOf(callee);
      const isObject = on && ts.isIdentifier(on) && ["Object", "Reflect"].includes(on.text);
      if (isObject && ON_OBJECT.has(method) && args[0]) change(origin(args[0], env), site);
      else if (CHANGES.has(method)) change(origin(on, env), site);
      else if (target && unused && !LOOPS.has(method)) change(target, site);
      if (!LOOPS.has(method)) return;
      const list = origin(method === "from" ? args[0] : on, env);
      const item = list && { ...list, value: undefined };
      for (const f of given()) {
        if (!f?.fn) continue;
        enter(f, method === "reduce" ? [undefined, item] : [item], site, method === "forEach");
      }
    };

    const run = (node, env, before) => {
      if (ts.isTypeNode(node) || isFunction(node)) return;
      const site = node.getSourceFile() === source ? node : before;
      if (ts.isClassLike(node)) {
        const base = baseOf(node);
        if (base) run(base, env, before);
        for (const m of node.members) {
          if (ts.isClassStaticBlockDeclaration(m)) run(m.body, env, before);
          else if (ts.isPropertyDeclaration(m) && m.initializer && isStatic(m)) {
            run(m.initializer, env, before);
          }
        }
        return;
      }
      if (ts.isBinaryExpression(node) && isAssignment(node.operatorToken.kind)) {
        write(node.left, env, site);
      } else if (ts.isDeleteExpression(node)) write(node.expression, env, site);
      else if (
        (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
        (node.operator === ts.SyntaxKind.PlusPlusToken ||
          node.operator === ts.SyntaxKind.MinusMinusToken)
      ) {
        write(node.operand, env, site);
      } else if (ts.isCallExpression(node) || ts.isNewExpression(node)) call(node, env, site);
      ts.forEachChild(node, (child) => run(child, env, before));
    };
    for (const statement of source.statements) run(statement, new Map(), statement);
  }
  return { changes, onLoad };
}

const idOf = (thing) => (thing ? `${fileOf(thing.at)}:${(thing.fn ?? thing.at).pos}` : "-");
const isFunction = (node) => ts.isFunctionLike(node) && !ts.isTypeNode(node);
const isPattern = (node) => ts.isObjectBindingPattern(node) || ts.isArrayBindingPattern(node);
const isAccess = (node) =>
  ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node);
/** `push` in `list.push` and in `list["push"]`. Nothing when that is only known while it runs. */
const keyOf = (access) => {
  if (ts.isPropertyAccessExpression(access)) return access.name.text;
  const key = access.argumentExpression;
  return ts.isStringLiteralLike(key) ? key.text : undefined;
};
/** What a class extends, as it is written. */
const baseOf = (cls) =>
  cls.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression;
const isStatic = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword);
const isAssignment = (kind) =>
  kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
const isLocal = (made) => ts.findAncestor(made.parent, isFunction) !== undefined;

/** The names in `{ a, b: [c] }`, or the one name itself. */
const namesIn = (name) =>
  ts.isIdentifier(name) ? [name] : name.elements.flatMap((e) => (e.name ? namesIn(e.name) : []));

/** Without brackets, `!` and `as`. */
function bare(node) {
  let at = node;
  while (
    ts.isParenthesizedExpression(at) ||
    ts.isNonNullExpression(at) ||
    ts.isAsExpression(at) ||
    ts.isSatisfiesExpression(at)
  ) {
    at = at.expression;
  }
  return at;
}

/** Whether what this gives is thrown away. `arrow` says so for what the short arrow function around it gives. */
function isUnused(node, arrow = false) {
  const up = node.parent;
  if (ts.isExpressionStatement(up) || ts.isVoidExpression(up)) return true;
  if (ts.isArrowFunction(up)) return arrow;
  if (ts.isConditionalExpression(up)) return up.condition !== node && isUnused(up, arrow);
  if (ts.isBinaryExpression(up)) {
    const { kind } = up.operatorToken;
    if (kind === ts.SyntaxKind.CommaToken) return up.left === node || isUnused(up, arrow);
    const maybe = [
      ts.SyntaxKind.AmpersandAmpersandToken,
      ts.SyntaxKind.BarBarToken,
      ts.SyntaxKind.QuestionQuestionToken,
    ];
    return maybe.includes(kind) && up.right === node && isUnused(up, arrow);
  }
  return (ts.isParenthesizedExpression(up) || ts.isAwaitExpression(up)) && isUnused(up, arrow);
}

// --- The rules

const folderOf = (file) => (file.includes("/") ? file.slice(0, file.indexOf("/")) : ".");

/**
 * Everything the guard knows about these files. `manifest` is the package.json of the game, `tests` its tests and helpers, and `names`
 * every file in the feature folders.
 */
export function look(files, rules, manifest = "{}", tests = new Map(), names = []) {
  const features = featuresOf(rules);
  const placeIn = (file) => placeOf(file, features);
  /** The folder of a file. For one of a feature the folder that its layer is like. */
  const kindOf = (file) => features.layers[placeIn(file)?.layer]?.values ?? folderOf(file);
  const program = programOf(files, manifest);
  const { changes, onLoad } = followLoading(program);
  const edges = [];
  const [ofSheets, fromContracts, reexports, impure, drawing] = [[], [], [], [], []];
  /** What each file loads before itself, with its style sheets. An `import()` comes later, so it is not in here. */
  const inOrder = new Map();
  for (const source of program.sources) {
    const from = fileOf(source);
    const own = new Map();
    const layer = features.layers[placeIn(from)?.layer];
    const isPure = layer?.pure || rules.pure?.includes(folderOf(from));
    const isBlind = isPure || layer?.screen === false;
    inOrder.set(from, []);
    for (const { to: spec, line, kind, names } of importsOf(source, onLoad)) {
      const isSheet = spec.startsWith(".") && spec.endsWith(".css");
      const to = isSheet
        ? path.posix.join(path.posix.dirname(from), spec)
        : program.target(from, spec);
      if (to && kind === "value" && names[0] !== "import()") inOrder.get(from).push(to);
      if (kind !== "type" && rules.contracts?.[from]) fromContracts.push({ from, to: spec, line });
      if (isSheet) ofSheets.push({ from, to, line });
      if (
        isBlind &&
        kind !== "type" &&
        rules.screens?.some((s) => `${spec}/`.startsWith(`${s}/`))
      ) {
        drawing.push({ from, line, spec });
      }
      if (!to || isSheet) continue;
      const key = `${kind} ${to}`;
      if (!own.has(key)) own.set(key, { from, to, line, kind, names: [] });
      const known = own.get(key).names;
      for (const name of names) if (!known.some((n) => n.name === name)) known.push({ name, line });
    }
    edges.push(...own.values());
    // A barrel is there to give things on, and so is who has a "*".
    if (!rules.barrels?.[from] && rules.reexports?.[from] !== "*") {
      for (const { to, name, line } of reexportsOf(source)) {
        reexports.push({ from, to: program.target(from, to) ?? to, name, line });
      }
    }
    if (isPure) {
      impure.push(...impureIn(source, program.checker).map((one) => ({ from, ...one })));
    }
  }
  const values = edges.filter((e) => e.kind === "value");
  const types = edges.filter((e) => e.kind === "type");
  const loads = edges.filter((e) => e.kind !== "type");

  // A folder without a rule is a low one: who has a rule may use it, and it uses no other folder.
  const isWrong = ({ from: a, to: b, kind }) => {
    const [from, to] = [folderOf(a), folderOf(b)];
    // What goes into a feature or comes out of one has rules of its own.
    if (from === to || placeIn(a) || placeIn(b)) return false;
    const may = rules.folders[from];
    if (!may) return true;
    if (may.includes("*") || may.includes(to) || !(to in rules.folders)) return false;
    return !(kind === "lazy" && rules.later?.[from]?.includes(to));
  };

  const { start, never } = rules.host;
  const host = new Set([start]);
  const hostTakes = [];
  for (const file of host) {
    for (const e of loads) {
      if (e.from !== file) continue;
      if (never.includes(kindOf(e.to))) hostTakes.push(e);
      else host.add(e.to);
    }
  }

  // Of a test only its paths are read, and not what they bring: that is enough here, and quick.
  const ofTests = [...tests].flatMap(([from, text]) =>
    ts.preProcessFile(text, true, true).importedFiles.map(({ fileName, pos }) => ({
      ...{ from, to: program.target(from, fileName), names: [] },
      line: text.slice(0, pos).split("\n").length,
    })),
  );
  const throughBarrel = [...edges, ...ofTests].filter(({ from, to }) => {
    const may = rules.barrels?.[to];
    return may && !may.includes(folderOf(from));
  });

  /** Every circle with the imports that are in it. */
  const withEdges = (all) =>
    circlesOf(all).map((circle) => {
      const own = new Set(circle);
      return { circle, inside: all.filter((e) => own.has(e.from) && own.has(e.to)) };
    });
  const ofValues = withEdges(values);
  const circles = ofValues.map(({ circle }) => circle);
  const inCircles = ofValues.map(({ inside }) => inside);

  // A list takes a feature, and the feature takes the type of the town that has the list. So all of them are in one circle, and that
  // is how it has to be. Only what others know of it, `types.ts`, leans on nothing that leans on it.
  const counts = (file) => !placeIn(file) || placeIn(file).layer === "types";
  const ofBoth = [...values, ...types].filter((e) => counts(e.from) && counts(e.to));
  const isWithin = ({ from, to }) =>
    placeIn(from) && placeIn(from).feature === placeIn(to)?.feature;

  const ofFeatures = [
    ...edges.map((e) => ({ ...e, why: whyNot(e, rules) })),
    ...ofSheets.map((e) => ({ names: [], ...e, why: whyNoSheet(e, rules) })),
    ...ofTests
      .filter(({ from, to }) => to && placeIn(from) && placeIn(to) && !isWithin({ from, to }))
      .map((e) => ({ ...e, why: whyNot(e, rules) })),
  ].filter(({ why }) => why);
  return {
    files,
    changes,
    names: nameProblems(names, rules),
    features: new Set(names.map((name) => placeIn(name)?.feature)).size,
    ofFeatures,
    forgotten: forgottenIn(program, values, rules),
    circlesInFeatures: withEdges(edges.filter(isWithin)),
    fromContracts,
    reexports,
    impure,
    drawing,
    typeCircles: withEdges(ofBoth),
    throughBarrel,
    sheets: new Map(
      Object.keys(rules.sheets ?? {}).map((entry) => [entry, sheetsFrom(entry, inOrder)]),
    ),
    circles,
    inCircles,
    hostStarts: files.has(start),
    // Once is enough for what is red already.
    hostTakes: hostTakes.filter((e) => !isWrong(e) && !whyNot(e, rules)),
    wrongWay: loads.filter(isWrong),
    wrongTypes: types.filter(isWrong),
    sizes: [...files]
      .map(([file, text]) => ({ file, lines: text.split("\n").length - 1 }))
      .sort((a, b) => b.lines - a.lines),
  };
}

/** The same for the game in this folder, with all that is in it. */
export function lookAt(game, rules) {
  const manifest = readFileSync(path.join(game, "package.json"), "utf8");
  return look(read(game), rules, manifest, read(game, true), namesOfFeatures(game));
}

/** Every name that is taken, as one thing of its own. */
const eachName = (edges) => edges.flatMap((e) => e.names.map((n) => ({ ...e, ...n })));

const sorted = (things) => [...things].sort((a, b) => (a.from < b.from ? -1 : 1));
/** `{ from: { to: [name] } }`, as structure.json has it. */
function byName(things) {
  const by = {};
  for (const { from, to, name } of sorted(things)) {
    by[from] ??= {};
    by[from][to] ??= [];
    by[from][to].push(name);
  }
  return by;
}

/** What `allowed` in structure.json should be for these files, in its three parts. */
export function allowedOf(seen) {
  const circles = {};
  for (const { from, to } of sorted(seen.inCircles.flat())) {
    circles[from] ??= [];
    circles[from].push(to);
    circles[from].sort();
  }
  return {
    wrongWay: byName(eachName([...seen.wrongWay, ...seen.hostTakes])),
    circles,
    changesOnLoad: byName(seen.changes),
  };
}

/** The lines of `allowed` one by one. A circle has no names: there it is about the two files. */
const linesOf = (allowed) =>
  Object.entries(allowed).flatMap(([part, by]) =>
    Object.entries(by).flatMap(([from, all]) =>
      Array.isArray(all)
        ? all.map((to) => ({ part, from, to, name: "" }))
        : Object.entries(all).flatMap(([to, names]) =>
            names.map((name) => ({ part, from, to, name })),
          ),
    ),
  );

/** What is wrong and was not allowed, and which allowed lines are no longer needed. `text` is structure.json itself. */
export function judge(seen, rules, text = "") {
  const { allowed, folders, host } = rules;
  const over = linesOf(allowed);
  const fresh = [];
  /** Each allowed line is good for one thing: a second call of the same is new. */
  const isNew = (part, { from, to, name = "" }) => {
    const i = over.findIndex(
      (o) => o.part === part && o.from === from && o.to === to && o.name === name,
    );
    if (i >= 0) over.splice(i, 1);
    else fresh.push({ part, from, to, name });
    return i < 0;
  };
  const problems = [];

  if (!seen.hostStarts) {
    problems.push(`${host.start} is gone. Name the file the host starts with, under "host".`);
  }
  for (const e of eachName(seen.wrongWay)) {
    if (!isNew("wrongWay", e)) continue;
    const from = folderOf(e.from);
    const may = folders[from];
    problems.push(
      `${at(e)} takes ${e.name} from ${e.to}, the wrong way.\n` +
        (may
          ? `    ${from}/ may use: ${may.join(", ") || "nothing"}.`
          : `    ${from}/ is not under "folders", so it may use no other folder. Say there what it may use.`) +
        " Move what it needs to a folder both may use.",
    );
  }
  for (const e of eachName(seen.hostTakes)) {
    if (!isNew("wrongWay", e)) continue;
    problems.push(
      `${at(e)} takes ${e.name} from ${e.to}, and the host loads that file.\n` +
        `    The host runs without a screen: nothing from ${host.never.join(", ")}.` +
        " Move what it needs to a lower folder.",
    );
  }
  for (const barrel of Object.keys(rules.barrels ?? {})) {
    if (!seen.files.has(barrel)) {
      problems.push(`${barrel} is gone. Name the file it is now, under "barrels", or take it out.`);
    }
  }
  for (const e of seen.throughBarrel) {
    const what = e.names.length > 0 ? `${e.names.map(({ name }) => name).join(", ")} ` : "";
    problems.push(
      `${at(e)} takes ${what}through ${e.to}, and gets all of ${folderOf(e.to)}/ with it.\n` +
        "    Import each thing from the file where it is made.",
    );
  }
  for (const [entry, was] of Object.entries(rules.sheets ?? {})) {
    if (seen.files.has(entry)) problems.push(...sheetProblems(entry, was, seen.sheets.get(entry)));
    else {
      problems.push(`${entry} is gone. Name the file it is now, under "sheets", or take it out.`);
    }
  }
  problems.push(...sheetsThatDisagree(rules.sheets ?? {}), ...sheetsBetween(rules.sheets ?? {}));
  for (const inside of seen.inCircles) {
    const added = new Set(inside.filter((e) => isNew("circles", { from: e.from, to: e.to })));
    const shown = new Set();
    for (const e of added) {
      const circle = around(e, inside);
      const files = circle
        .map((c) => c.from)
        .sort()
        .join();
      // One import can close many circles. A few are enough to find it.
      if (shown.has(files) || shown.size === 3) continue;
      shown.add(files);
      problems.push(
        `A new circle of ${circle.length} files that take values from each other:\n` +
          circle
            .map((c) => `    ${at(c)} imports ${c.to}${added.has(c) ? "" : " (was there)"}`)
            .join("\n") +
          "\n    Cut one: move what both need to a small file of its own, or write `import type`.",
      );
    }
  }
  for (const e of seen.changes) {
    if (!isNew("changesOnLoad", e)) continue;
    problems.push(
      `${at(e)} changes ${e.to} when it loads: ${e.code}\n` +
        "    Then the order of loading counts. Write the list by hand, or call it where the game is put together.",
    );
  }
  problems.push(...featureProblems(seen, rules));
  for (const { from, line, code } of seen.impure) {
    problems.push(
      `${from}:${line} uses ${code}.\n` +
        "    The rules are the same on every device: no screen, no chance, no clock and no timers. Chance comes from `hash`, `unit`" +
        " and `Rng` in map/num.ts, and time from the step of the town.",
    );
  }
  for (const { from, line, spec } of seen.drawing) {
    problems.push(
      `${from}:${line} uses ${spec}, and that draws.\n` +
        "    The rules and the host run without a screen. What is drawn goes to draw/ or designer/, and in a feature to `draw.ts` or" +
        " `hud.tsx`.",
    );
  }
  const given = reexportProblems(seen.reexports, rules.reexports ?? {});
  const groups = rules.typeCircles ?? [];
  // Without those lists there is no such rule. That they are there says the test about the game itself.
  if (rules.reexports) problems.push(...given.problems);
  if (rules.typeCircles) {
    for (const one of seen.typeCircles) problems.push(...typeCircleProblems(one, groups));
  }
  if (problems.length > 0)
    problems.push(...renames(seen.files, linesOf(allowed), over, fresh, text));

  const still = new Set(seen.typeCircles.flatMap(({ circle }) => circle));
  const free = groups.flat().filter((name) => !name.endsWith("/*") && !still.has(name));
  return {
    problems,
    over: over.map((o) => `${o.part}: ${o.from} -> ${o.to}${o.name && `: ${o.name}`}`),
    /** The same outside of `allowed`. */
    hints: [...given.over, ...free.map((file) => `typeCircles: ${file}`)],
  };
}

const at = (e) => `${e.from}:${e.line}`;
/** A way round, one import on a line. */
const wayOf = (circle) =>
  circle
    .map((e) => `    ${at(e)} imports ${e.kind === "type" ? "a type from " : ""}${e.to}`)
    .join("\n");
/** The shortest circle that one of these imports is part of. */
const shortest = (edges, inside) =>
  edges.map((e) => around(e, inside)).sort((a, b) => a.length - b.length)[0];

/** What is wrong in the feature folders, and with the files that they hang on. */
function featureProblems(seen, rules) {
  const problems = [...seen.names];
  const { lists } = featuresOf(rules);
  for (const [file, under] of [
    ...Object.keys(lists).map((file) => [file, "lists"]),
    ...Object.keys(rules.contracts ?? {}).map((file) => [file, "contracts"]),
  ]) {
    if (seen.files.has(file)) continue;
    problems.push(
      `${file} is not there. Name the file it is now, under "${under}", or take it out.`,
    );
  }
  for (const e of seen.ofFeatures) {
    const what = e.names.length > 0 ? `${e.names.map(({ name }) => name).join(", ")} from ` : "";
    problems.push(`${at(e)} takes ${what}${e.to}.\n    ${e.why}`);
  }
  for (const { file, names, lists: where, inFolder } of seen.forgotten) {
    const what = names.length > 0 ? `${names.map((n) => `\`${n}\``).join(", ")} of ${file}` : file;
    const own = inFolder ? " Or its own `hud.tsx` calls it, and then it needs none." : "";
    problems.push(
      `${what} is in no list, so it does nothing.\n    Its line goes in ${where.join(" or ")}. The top of that file says where it stands.${own}`,
    );
  }
  for (const { inside } of seen.circlesInFeatures) {
    const way = shortest(inside, inside);
    // One of values only is red as every other circle.
    if (way.every((e) => e.kind === "value")) continue;
    problems.push(
      `Files of a feature that go round in a circle, types counted too:\n${wayOf(way)}\n` +
        "    Inside of a feature it only goes down. What both need goes to `types.ts`, or to a second file such as `rules-ring.ts`.",
    );
  }
  for (const e of seen.fromContracts) {
    problems.push(
      `${at(e)} takes a value from ${e.to}, and that file is a contract: only types.\n` +
        "    The features take their types from it, and the lists load the features. Write `import type`, or put it in the list.",
    );
  }
  return problems;
}

/** What is given on and not in the list, and which lines of the list are no longer needed. */
function reexportProblems(found, known) {
  const over = linesOf({
    reexports: Object.fromEntries(Object.entries(known).filter(([, by]) => by !== "*")),
  });
  const fresh = new Map();
  for (const e of found) {
    const i = over.findIndex((o) => o.from === e.from && o.to === e.to && o.name === e.name);
    if (i >= 0) {
      over.splice(i, 1);
      continue;
    }
    const key = `${e.from} ${e.to}`;
    if (!fresh.has(key)) fresh.set(key, { ...e, names: [] });
    fresh.get(key).names.push(e.name);
  }
  const problems = [...fresh.values()].map(
    (e) =>
      `${at(e)} gives on ${e.names.join(", ")} from ${e.to}.\n` +
      "    Then others take it through here, and nobody sees where it lives. Let them import it from the file where it is made.\n" +
      `    Is it meant so, as in a file that is cut in parts? Then add it under "reexports" in ${RULES}:\n` +
      `    "${e.from}": { "${e.to}": ${JSON.stringify(e.names)} }`,
  );
  return { problems, over: over.map((o) => `reexports: ${o.from} -> ${o.to}: ${o.name}`) };
}

/** Whether a name stands in a group: by itself, or by its folder, as `play/town/*`. */
const isIn = (group, file) =>
  group.some((name) => (name.endsWith("/*") ? file.startsWith(name.slice(0, -1)) : name === file));

/**
 * What is new in one circle, types counted too. `groups` are those of today by name, because a number says nothing: two pull requests
 * that both raise it to the same one merge without a word.
 */
function typeCircleProblems({ circle, inside }, groups) {
  const groupOf = (file) => groups.findIndex((group) => isIn(group, file));
  const problems = [];
  const [told, fresh, ways] = [new Set(), [], []];
  const strangers = new Set(circle.filter((file) => groupOf(file) < 0));
  for (const file of strangers) {
    if (told.has(file)) continue;
    const way = shortest(
      inside.filter((e) => e.from === file),
      inside,
    );
    const names = way.map((e) => e.from).filter((one) => strangers.has(one) && !told.has(one));
    for (const one of names) told.add(one);
    // One of values only is red as a circle of values.
    if (way.every((e) => e.kind === "value")) continue;
    fresh.push(...names);
    ways.push(way);
  }
  if (fresh.length > 0) {
    // One type at the wrong place can pull in many files. A few ways round are enough to find it.
    const shown = ways.slice(0, 3).map(wayOf).join("\n    and\n");
    problems.push(
      `${fresh.join(", ")}: new in a circle of ${circle.length} files, types counted too. The shortest way round:\n${shown}\n` +
        "    Cut one: a type that many need goes in a small file of its own.\n" +
        "    Is it a part of a file that is in that circle already, or a new name for one? Then put it in the same group under" +
        ` "typeCircles" in ${RULES}.`,
    );
  }
  const own = groups.map((_, i) => i).filter((i) => circle.some((file) => groupOf(file) === i));
  if (own.length > 1) {
    const isBoth = (way) => new Set(way.map((e) => groupOf(e.from)).filter((i) => i >= 0)).size > 1;
    const [way] = inside
      .filter((e) => groupOf(e.from) !== groupOf(e.to))
      .map((e) => around(e, inside))
      .filter(isBoth)
      .sort((a, b) => a.length - b.length);
    problems.push(
      `Circles that were apart became one: ${own.map((i) => `the one with ${groups[i][0]}`).join(", ")}.\n` +
        `${way ? `${wayOf(way)}\n` : ""}` +
        "    Cut one: a type that both need goes in a small file of its own.",
    );
  }
  return problems;
}

/** What `reexports` should be for these files. Who has a "*" keeps it. */
export function reexportsNow(seen, rules) {
  const all = Object.entries(rules.reexports ?? {}).filter(([, by]) => by === "*");
  return { ...Object.fromEntries(all), ...byName(seen.reexports) };
}

/** What `typeCircles` should be for these files. A folder that is named there stays, for as long as something in it is in the circle. */
export function typeCirclesNow(seen, rules) {
  const folders = (rules.typeCircles ?? []).flat().filter((name) => name.endsWith("/*"));
  return seen.typeCircles.map(({ circle }) => [
    ...circle.filter((file) => !isIn(folders, file)),
    ...folders.filter((folder) => circle.some((file) => isIn([folder], file))),
  ]);
}

/** A file that is allowed something and is gone may only have a new name. Then its lines have to change with it. */
function renames(files, lines, over, fresh, text) {
  const known = new Set(lines.flatMap((l) => [l.from, l.to]));
  const gone = [...known].filter((file) => !files.has(file));
  return gone.map((old) => {
    let now;
    for (const o of over) {
      const [side, other] = o.from === old ? ["from", "to"] : ["to", "from"];
      if (o[side] !== old) continue;
      const same = (f) => f.part === o.part && f.name === o.name && f[other] === o[other];
      now ??= fresh.find((f) => same(f) && !known.has(f[side]))?.[side];
    }
    const where = text
      .split("\n")
      .flatMap((line, i) => (line.includes(`"${old}"`) ? [i + 1] : []))
      .join(", ");
    return (
      `${old} is gone, and ${RULES} still names it. Did you rename or move it?\n` +
      `    Then change "${old}" to ${now ? `"${now}"` : "its new name"} there${where && `, on line ${where}`}. ` +
      "That is not a new line."
    );
  });
}

// --- The report

const count = (circles) => `${circles.length} with ${circles.flat().length} files`;

/** What is there for now, and nothing when there is none of it. */
const forNow = (n) => (n > 0 ? " (allowed for now)" : "");

export function report(seen, all) {
  const typeCircles = seen.typeCircles.map(({ circle }) => circle);
  const wrongWay = seen.wrongWay.length + seen.hostTakes.length;
  const out = [
    `Structure of Crime or Die: ${seen.files.size} files, nothing new is wrong.`,
    `  Features in a folder:       ${seen.features}`,
    `  Values the wrong way:       ${wrongWay}${forNow(wrongWay)}`,
    `  Circles of values:          ${count(seen.circles)}${forNow(seen.circles.length)}`,
    `  Files changed on load:      ${seen.changes.length}${forNow(seen.changes.length)}`,
    `  Circles, with types too:    ${count(typeCircles)}${forNow(typeCircles.length)}`,
    `  Names given on:             ${seen.reexports.length} (by name in structure.json)`,
    `  Style sheets in order:      ${[...seen.sheets].map(([entry, all]) => `${all.length} with ${entry}`).join(", ")}`,
    `  Types the wrong way:        ${seen.wrongTypes.length} (only counted)`,
    `  Files over 1,000 lines:     ${seen.sizes.filter((s) => s.lines > 1000).length} (only counted)`,
  ];
  if (all) {
    for (const e of seen.wrongTypes) out.push(`Type the wrong way: ${e.from}:${e.line} ${e.to}`);
    for (const c of seen.circles) out.push(`Circle of values, ${c.length}: ${c.join(" ")}`);
    for (const c of typeCircles) out.push(`Circle with types, ${c.length}: ${c.join(" ")}`);
  }
  const big = all ? seen.sizes.filter((s) => s.lines > 1000) : seen.sizes.slice(0, 5);
  out.push(`  The biggest: ${big.map((s) => `${s.file} ${s.lines}`).join(", ")}`);
  return out.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const game = path.resolve(import.meta.dirname, "../games/crime-or-die");
  const text = readFileSync(path.join(game, "structure.json"), "utf8");
  const rules = JSON.parse(text);
  const seen = lookAt(game, rules);
  const sheets = [...seen.sheets].map(([entry, all]) => [entry, all.map(({ sheet }) => sheet)]);
  for (const [asked, now] of [
    ["--allowed", () => allowedOf(seen)],
    ["--sheets", () => Object.fromEntries(sheets)],
    ["--reexports", () => reexportsNow(seen, rules)],
    ["--typecircles", () => typeCirclesNow(seen, rules)],
  ]) {
    if (!process.argv.includes(asked)) continue;
    console.log(JSON.stringify(now(), null, 2));
    process.exit(0);
  }
  const { problems, over, hints } = judge(seen, rules, text);
  if (problems.length > 0) {
    console.error(
      `The structure of Crime or Die got worse (files are in games/crime-or-die/src):\n\n${problems.join("\n\n")}\n\n` +
        `The rules are in ${RULES}. Do not add a line under "allowed": that list only gets shorter.`,
    );
    process.exit(1);
  }
  console.log(report(seen, process.argv.includes("--list")));
  if (over.length > 0) {
    console.log(
      `Better than before. Take these out of "allowed" in ${RULES}:\n  ${over.join("\n  ")}`,
    );
  }
  if (hints.length > 0) {
    console.log(`No longer needed in ${RULES}, take them out:\n  ${hints.join("\n  ")}`);
  }
}
