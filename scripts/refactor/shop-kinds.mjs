// Part F2 of the refactor of Crime or Die: the 38 shops that all others are made from leave the one big array in `shops/kinds.ts` for
// six files by sector. The array stays there as a list of their names.
//
//   node scripts/refactor/shop-kinds.mjs                 moves them. Then the formatter on those files, as a commit of its own
//   node scripts/refactor/shop-kinds.mjs --verify <ref>  proves that since that commit nothing but their place changed
//
// When develop changed `shops/kinds.ts` in the meantime: take that file from develop as it is, and run this again.
//
// The order of that list is how the game works: which shop stands where is a roll over all kinds in their order. The sectors stand
// through each other in it, so it names every kind by itself and nothing here sorts it.
//
// The tools in `shared/` move whole statements, and these are parts of one. Only their check of the order of loading is used here.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { fail, filesNow, filesOf, GAME, ROOT } from "./shared/files.mjs";
import { compareOrder, loadingOf } from "./shared/order.mjs";

export const PLAN = {
  from: "shops/kinds.ts",
  list: "OWN",
  // What the big file says about itself, and about the list.
  top: `/**
 * Every kind of shop you can walk into, in one list. The shops that all others are made from are in \`kinds/\`, a file for each
 * sector. The others say only what is different from one of those: \`chains.ts\`, \`family.ts\`, \`streets.ts\` and more.
 *
 * Which shop stands where is a roll over this list in its order. So whatever changes the order, or a weight of a kind, or adds one,
 * gives every city other shops. \`kinds.test.ts\` is red then.
 *
 * \`layout.ts\` turns a kind into a room, \`draw/shopthings.ts\` draws the things. The names and the ideas are in
 * docs/crime-or-die/research/31-shops-and-interiors.md.
 */`,
  says: "/** The shops all others are made from. Not sorted by sector, and never to be: every city follows from this order. */",
  shared: {
    to: "shops/kinds/shades.ts",
    about:
      "/** The light and the colours that the shops in this folder share, and how one of their goods is written. */",
    names: ["WARM", "WHITE", "COLD", "DIM", "NEON", "MIXED", "item"],
  },
  sectors: [
    {
      to: "shops/kinds/daily.ts",
      about: "/** Shops for every day: food to take home, medicine, drink and petrol. */",
      ids: ["supermarket", "corner", "gas", "drugs", "liquor"],
    },
    {
      to: "shops/kinds/fastfood.ts",
      about: "/** Food that is quick: a counter, a kitchen and a few tables. */",
      ids: ["chicken", "burger", "pizza", "wraps", "noodles"],
    },
    {
      to: "shops/kinds/cafes.ts",
      about: "/** Where you sit down for a while, and what is baked, scooped or poured. */",
      ids: ["coffee", "cafe", "bakery", "icecream", "bubbletea", "brunch", "bar", "diner"],
    },
    {
      to: "shops/kinds/bigstores.ts",
      about: "/** Stores as big as their building. */",
      ids: ["aimless", "club", "furniture", "department"],
    },
    {
      to: "shops/kinds/style.ts",
      about: "/** How you look: clothes, shoes, rings, hair, ink, and a clean shirt. */",
      ids: ["fashion", "shoes", "thrift", "jeweller", "barber", "tattoo", "laundry"],
    },
    {
      to: "shops/kinds/goods.ts",
      about: "/** Things to have: from guns to goldfish. */",
      ids: [
        ...["guns", "surplus", "pawn", "electronics", "hardware"],
        ...["carparts", "toys", "pets", "video"],
      ],
    },
  ],
};

const { SyntaxKind } = ts;
const treeOf = (text) => ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
/** The name of the only thing that a statement makes. */
const nameOf = (s) =>
  ts.isVariableStatement(s) && s.declarationList.declarations.length === 1
    ? s.declarationList.declarations[0].name.getText()
    : undefined;
const madeOf = (s) => s.declarationList.declarations[0].initializer;
const isConst = (s) => (s.declarationList.flags & ts.NodeFlags.BlockScoped) === ts.NodeFlags.Const;
/** The name of a kind in the code: `ICECREAM` for `icecream`. */
const calledOf = (id) => id.toUpperCase();
const idOf = (kind) => {
  const id =
    ts.isObjectLiteralExpression(kind) &&
    kind.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === "id");
  return id && ts.isStringLiteral(id.initializer)
    ? id.initializer.text
    : fail(`A kind without an id of its own: ${kind.getText().slice(0, 60)}`);
};

/** The big file in its parts: imports, what goes to the shared file, the list, and what is below it. */
function partsOf(text, { list, shared }) {
  const tree = treeOf(text);
  const imports = tree.statements.filter(ts.isImportDeclaration);
  const own = tree.statements.find((s) => nameOf(s) === list) ?? fail(`There is no ${list}`);
  const above = tree.statements.filter((s) => s.pos < own.pos && !ts.isImportDeclaration(s));
  if (above.map(nameOf).join() !== shared.names.join()) {
    fail(`Above ${list} stands something else: ${above.map(nameOf)}`);
  }
  const below = tree.statements.filter((s) => s.pos > own.pos);
  return { tree, imports, above, own, below, kinds: [...madeOf(own).elements] };
}

/** What the imports of a file bring: `name` to `{ from, type }`, with `from` as a file of the game. */
function broughtBy(imports, file) {
  const all = new Map();
  for (const { importClause: clause, moduleSpecifier } of imports) {
    if (!clause?.namedBindings || !ts.isNamedImports(clause.namedBindings) || clause.name) {
      fail(`${file} has an import of another sort`);
    }
    const from = posix.join(posix.dirname(file), moduleSpecifier.text);
    for (const e of clause.namedBindings.elements) {
      if (e.propertyName) fail(`${file} gives ${e.propertyName.text} another name`);
      const type = clause.phaseModifier === SyntaxKind.TypeKeyword || e.isTypeOnly;
      all.set(e.name.text, { from, type });
    }
  }
  return all;
}

// --- The move ---

/** Every name that the code uses, not those of fields. */
function usedIn(text) {
  const used = new Set();
  const visit = (n) => {
    const isField =
      (ts.isPropertyAssignment(n.parent ?? n) || ts.isPropertyAccessExpression(n.parent ?? n)) &&
      n.parent?.name === n;
    if (ts.isIdentifier(n) && !isField) used.add(n.text);
    ts.forEachChild(n, visit);
  };
  visit(treeOf(text));
  return used;
}
/** The imports that a piece of code needs, out of all there are. */
function importsFor(code, all, file) {
  const [used, files] = [usedIn(code), new Map()];
  for (const [name, { from, type }] of all) {
    if (used.has(name)) files.set(from, [...(files.get(from) ?? []), { name, type }]);
  }
  const lines = [...files].map(([from, names]) => {
    const way = posix.relative(posix.dirname(file), from);
    const types = names.every((one) => one.type);
    const list = names
      .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
      .map(({ name, type }) => (type && !types ? `type ${name}` : name));
    const path = way.startsWith(".") ? way : `./${way}`;
    return { path, line: `import ${types ? "type " : ""}{ ${list.join(", ")} } from "${path}";` };
  });
  return lines
    .sort((a, b) => (a.path < b.path ? -1 : 1))
    .map(({ line }) => line)
    .join("\n");
}
const moduleOf = (file) => file.replace(/\.ts$/, "");

/** All files after the move, by name. */
export function moved(text, plan) {
  const { imports, above, own, below, kinds } = partsOf(text, plan);
  const ids = kinds.map(idOf);
  const planned = plan.sectors.flatMap((one) => one.ids);
  if ([...planned].sort().join() !== [...ids].sort().join()) {
    const odd = [...ids, ...planned].filter((id) => !ids.includes(id) || !planned.includes(id));
    fail(`The plan and the list do not have the same kinds: ${odd.join(" ") || "one is twice"}`);
  }
  const all = broughtBy(imports, plan.from);
  const files = new Map();
  const put = (file, about, code, names) =>
    files.set(file, `${about}\n${importsFor(code, names, file)}\n\n${code}\n`);

  const shared = above.map((s) => {
    const whole = text.slice(s.getFullStart(), s.end).trim();
    const at = s.getStart() - s.getFullStart() - text.slice(s.getFullStart()).search(/\S/);
    return `${whole.slice(0, at)}export ${whole.slice(at)}`;
  });
  put(plan.shared.to, plan.shared.about, shared.join("\n"), all);
  const names = new Map(all);
  for (const name of plan.shared.names) {
    names.set(name, { from: moduleOf(plan.shared.to), type: false });
  }
  const named = new Map(all);
  for (const { to, about, ids: some } of plan.sectors) {
    const code = kinds
      .filter((kind) => some.includes(idOf(kind)))
      .map((kind) => {
        const above = text.slice(kind.getFullStart(), kind.getStart()).trim();
        const own = `export const ${calledOf(idOf(kind))}: ShopKind = ${kind.getText()};`;
        return above ? `${above}\n${own}` : own;
      });
    put(to, about, code.join("\n\n"), names);
    for (const id of some) named.set(calledOf(id), { from: moduleOf(to), type: false });
  }
  const type = own.declarationList.declarations[0].type?.getText() ?? fail("A list without a type");
  const list = `${plan.says}\nconst ${plan.list}: ${type} = [\n${ids.map((id) => `  ${calledOf(id)},`).join("\n")}\n];`;
  const rest = text.slice(own.end, below.at(-1)?.end ?? own.end);
  put(plan.from, plan.top, `${list}${rest}`, named);
  return files;
}

// --- The proof ---
//
// It does not make the move again. It puts the old file together from the new ones: every name in the list gives way to what is made
// under that name, and what the files share goes back above it. That has to be the old file, word by word and comments too, but for the
// comments and imports that the plan writes. The new files may have nothing else in them.

/** A piece of code as a row of words and comments. The formatter only moves those, and puts commas at the end of a list. */
function wordsOf(text) {
  const scanner = ts.createScanner(ts.ScriptTarget.ESNext, false, undefined, text);
  const words = [];
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    if (kind === SyntaxKind.WhitespaceTrivia || kind === SyntaxKind.NewLineTrivia) continue;
    // Those cannot be read without knowing what stands before them.
    if ([SyntaxKind.SlashToken, SyntaxKind.TemplateHead].includes(kind)) fail("Too hard to read");
    words.push(scanner.getTokenText().replace(/\s*\n\s*/g, "\n"));
  }
  return words.filter((word, i) => !(word === "," && /^[)\]}]$/.test(words[i + 1] ?? "")));
}
function differs(what, was, is) {
  const [a, b] = [wordsOf(was), wordsOf(is)];
  const k = a.findIndex((word, i) => word !== b[i]);
  if (k < 0 && a.length === b.length) return;
  const at = k < 0 ? a.length : k;
  const near = (words) => words.slice(Math.max(0, at - 8), at + 4).join(" ");
  fail(`${what} is not the same.\n  was: ${near(a)}\n  is:  ${near(b)}`);
}

export function verify(was, files, plan) {
  const before = partsOf(was, plan);
  const textOf = (file) => files.get(file) ?? fail(`${file} is not there`);
  const all = broughtBy(before.imports, plan.from);

  /** What a new file makes, by name, after a look at all that stands in it. */
  const madeIn = (file, about) => {
    const text = textOf(file);
    const { statements } = treeOf(text);
    if (!text.startsWith(`${about}\nimport `)) fail(`${file} begins with something else`);
    const code = statements.filter((s) => !ts.isImportDeclaration(s));
    const imports = statements.filter(ts.isImportDeclaration);
    if (statements.slice(0, imports.length).some((s) => !ts.isImportDeclaration(s))) {
      fail(`${file} has an import below its code`);
    }
    for (const [name, { from }] of broughtBy(imports, file)) {
      const isShared = plan.shared.names.includes(name);
      const right = isShared ? moduleOf(plan.shared.to) : all.get(name)?.from;
      if (from !== right) fail(`${file} takes ${name} from ${from}`);
    }
    return code.map((s) => {
      const mods = s.modifiers?.map((m) => m.getText()).join() ?? "";
      if (!nameOf(s) || mods !== "export") fail(`${file} has more in it: ${s.getText()}`);
      if (!isConst(s)) fail(`${nameOf(s)} is no const`);
      return { name: nameOf(s), s, text };
    });
  };

  const shared = madeIn(plan.shared.to, plan.shared.about);
  const own = ({ s, text }) => {
    const [from, at] = [s.getFullStart(), s.getStart()];
    return text.slice(from, at) + text.slice(at, s.end).replace(/^export /, "");
  };
  differs(
    "What the shops share",
    before.above.map((s) => was.slice(s.getFullStart(), s.end)).join("\n"),
    shared.map(own).join("\n"),
  );

  const made = new Map();
  for (const { to, about, ids } of plan.sectors) {
    const here = madeIn(to, about);
    if (
      here
        .map((one) => one.name)
        .sort()
        .join() !== ids.map(calledOf).sort().join()
    ) {
      fail(`${to} does not have the kinds of its sector`);
    }
    for (const { name, s, text } of here) {
      if (s.declarationList.declarations[0].type?.getText() !== "ShopKind") {
        fail(`${name} is not typed as a kind`);
      }
      if (made.has(name)) fail(`${name} is made twice`);
      const value = madeOf(s);
      made.set(name, {
        file: moduleOf(to),
        text: text.slice(s.getFullStart(), s.getStart()) + value.getText(),
      });
    }
  }

  const left = textOf(plan.from);
  if (!left.startsWith(`${plan.top}\nimport `)) fail(`${plan.from} begins with something else`);
  const tree = treeOf(left);
  const imports = tree.statements.filter(ts.isImportDeclaration);
  for (const [name, { from }] of broughtBy(imports, plan.from)) {
    const right = made.get(name)?.file ?? all.get(name)?.from;
    if (from !== right) fail(`${plan.from} takes ${name} from ${from}`);
  }
  const code = tree.statements.filter((s) => !ts.isImportDeclaration(s));
  const list = nameOf(code[0]) === plan.list ? code[0] : fail(`${plan.list} is not the first`);
  if (left.slice(list.getFullStart(), list.getStart()).trim() !== plan.says) {
    fail(`${plan.list} has another comment`);
  }
  if (list.modifiers || !isConst(list)) fail(`${plan.list} is no private const any more`);
  const names = madeOf(list).elements.map((e) => {
    return ts.isIdentifier(e)
      ? e.text
      : fail(`In the list stands more than a name: ${e.getText()}`);
  });
  const whole = names.map((name) => (made.get(name) ?? fail(`Nobody makes ${name}`)).text);
  const ids = before.kinds.map((kind) => calledOf(idOf(kind)));
  if (names.join() !== ids.join()) {
    const k = ids.findIndex((id, i) => id !== names[i]);
    fail(`Another order. Number ${k + 1} was ${ids[k]} and is ${names[k]}`);
  }
  for (const [k, kind] of before.kinds.entries()) {
    differs(names[k], was.slice(kind.getFullStart(), kind.end), whole[k]);
  }
  const { name, type } = list.declarationList.declarations[0];
  const old = before.own.declarationList.declarations[0];
  differs(
    "The list",
    `${old.name.getText()}: ${old.type?.getText()}`,
    `${name.getText()}: ${type?.getText()}`,
  );
  differs("What stands below the list", was.slice(before.own.end), left.slice(list.end));
  return `The same: ${names.length} kinds in the same order, now in ${plan.sectors.length} files, and ${shared.length} things that they share.`;
}

// --- By hand ---

/** Whether every file that loads this list still finds all it reads there, whichever file of the game comes first. */
function verifyOrder(ref, plan) {
  const from = `src/${moduleOf(plan.from)}`;
  const news = [plan.shared, ...plan.sectors].map(({ to }) => `src/${moduleOf(to)}`);
  const order = compareOrder(loadingOf(filesOf(ref)), loadingOf(filesNow(), true), {
    files: new Map(),
    moves: news.map((to) => ({ from, to })),
  });
  const others = order.entries.filter(({ gone, added }) => {
    return (
      gone.length > 0 || (added.length > 0 && added.toSorted().join() !== news.toSorted().join())
    );
  });
  const wrong = [...order.wrong, ...others.map(({ file }) => `${file} loads other files as well`)];
  if (wrong.length > 0) fail(["The order of loading:", ...wrong.slice(0, 40)].join("\n  "));
  const reach = order.entries.filter(({ added }) => added.length > 0).length;
  const [was, is] = order.circles.map((all) => all.length);
  return [
    `The order of loading is good with each of ${order.entries.length} files first: ${order.count.toLocaleString("en")} reads.`,
    `${reach} of them reach the list, and load just the ${news.length} new files more. Circles of values: ${was}, now ${is}.`,
  ].join("\n");
}

function main([flag, ref]) {
  const at = (file) => join(ROOT, GAME, "src", file);
  if (flag === "--verify") {
    const show = ["show", `${ref ?? fail("Of which commit?")}:${GAME}/src/${PLAN.from}`];
    const was = execFileSync("git", show, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
    const all = [PLAN.from, PLAN.shared.to, ...PLAN.sectors.map(({ to }) => to)];
    console.log(
      verify(was, new Map(all.map((file) => [file, readFileSync(at(file), "utf8")])), PLAN),
    );
    console.log(verifyOrder(ref, PLAN));
    return;
  }
  if (flag) fail(`What is ${flag}?`);
  const files = moved(readFileSync(at(PLAN.from), "utf8"), PLAN);
  for (const [file, text] of files) {
    mkdirSync(dirname(at(file)), { recursive: true });
    writeFileSync(at(file), text);
  }
  console.log(`Wrote ${files.size} files. Now the formatter on them, and then --verify.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
