// Part K3 of the refactor of Crime or Die: the private fields of `CityView` (`draw/view.ts`) go to small objects of state in
// `draw/viewstate.ts`. A part of the view that moves out later gets the ones it needs, and not the whole view.
//
//   node scripts/refactor/view-state.mjs                 makes the move. A second run changes nothing
//   node scripts/refactor/view-state.mjs --dry           only says what it would do
//   node scripts/refactor/view-state.mjs --verify <ref>  proves that the view of that commit is still the same. Also after the formatter
//
// A field moves as its own piece of text, with the comment above it, its type and what it begins with. Only the word `private` goes.
// Of the rest of the class two things are written new: `this.hills` is `this.laid.hills`, and `const { flow, alive } = this` is taken
// from both. The shared tools move statements between files. This one is about the fields of one class, so it has a proof of its own.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { byName } from "./shared/move.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const [VIEW, STATE] = ["view", "viewstate"].map((n) => `games/crime-or-die/src/draw/${n}.ts`);
const CLASS = "CityView";
/** Types of `view.ts` that those fields have. */
const TYPES = ["Layer", "Stacked", "Patch", "Things"];

const ABOUT = `/**
 * What \`CityView\` knows, in small objects by what it is for. They only hold fields. What happens with those is in \`view.ts\`, so a part
 * of the view can stand on its own and say which of these it needs.
 */`;
/** Every object: how the view calls it, its class, what it is for, and its fields. */
const GROUPS = [
  {
    ...{ at: "kit", name: "Kit", about: "What the graphics card has for every city the same." },
    fields: "programs box square drop sheet looks landSheet wholeBox signs",
  },
  {
    ...{
      at: "known",
      name: "Known",
      about: "The city, as far as it came in, and what follows from it.",
    },
    fields: "terrain spans parts steps totals index widths pavement",
  },
  {
    ...{
      at: "laid",
      name: "Laid",
      about: "All that stands and lies in this city, on the graphics card.",
    },
    fields:
      "hills coasts bays blocks lots paths piers fences marks fields roads trails bridges crossings tracks viaducts stops " +
      "sunk lids stopGlows below waiting dug bigs buildings",
  },
  {
    ...{
      at: "patches",
      name: "Patches",
      about: "The small things on the street, patch by patch. Made when somebody comes near.",
    },
    fields: "things stale half examples frame",
  },
  {
    ...{ at: "indoors", name: "Indoors", about: "The shop or the car park somebody is in." },
    fields: "rooms rest shop gone peeked peekedAt parking parkParts ramp beside within",
  },
  {
    ...{
      at: "lens",
      name: "Lens",
      about: "How the camera hangs over who plays, and how big the picture is.",
    },
    fields: "width height screen pixel level storey climb zoom zoomed aimed drove woke wakes",
  },
  {
    ...{
      at: "live",
      name: "Live",
      about: "What lives on the street. Filled again for every picture.",
    },
    fields: "spray sprayed alive living low ghost tipped beams inner above until ready bites",
  },
  {
    ...{
      at: "drawn",
      name: "Drawn",
      about: "The water, and what moves by itself. Filled again for every picture too.",
    },
    fields: "sea washes torn wakePack waves diving riding movers",
  },
].map((g) => ({ ...g, fields: g.fields.split(" ") }));
const HOME = new Map(GROUPS.flatMap(({ at, fields }) => fields.map((f) => [f, at])));
/** Comments that spoke of the field above or below them, which is in another object now. The proof expects exactly these. */
const SAYS = new Map(
  Object.entries({
    city: "The city, once it is complete.",
    spans: "The bridges, for what drives over the water on its line.",
    sunk: "The railway in its cutting, and the roads over it that hide what is there.",
    rooms: "The shops close to who plays.",
    living: "Cars, people and traffic lights near the camera.",
    inner: "Who and what moves in the shop, the car park or the station somebody is in.",
    until: "The moment on which this picture has used its `spare` milliseconds.",
    diving: "The trains in the cutting of the railway.",
  }).map(([name, text]) => [name, `/** ${text} */`]),
);

const fail = (why) => {
  throw new Error(why);
};
if (HOME.size !== GROUPS.flatMap(({ fields }) => fields).length) fail("A field is in two objects");

const treeOf = (text) => ts.createSourceFile("a.ts", text, ts.ScriptTarget.ES2022, true);
const isThis = (node) => node?.kind === ts.SyntaxKind.ThisKeyword;
const viewIn = (tree) =>
  tree.statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === CLASS) ??
  fail(`There is no ${CLASS}`);
const nameOf = (node) => node.name?.getText() ?? "constructor";
const isPrivate = (m) =>
  ts.getModifiers(m)?.some(({ kind }) => kind === ts.SyntaxKind.PrivateKeyword) ?? false;
const holds = (node, is) =>
  is(node) || ts.forEachChild(node, (one) => holds(one, is) || undefined) === true;
/** Everything that a file takes: how it is called here, and from where. */
function importsOf(tree) {
  const out = new Map();
  for (const s of tree.statements) {
    if (!ts.isImportDeclaration(s)) continue;
    const { importClause: clause, moduleSpecifier: from } = s;
    const named = clause?.namedBindings;
    if (!named || !ts.isNamedImports(named) || clause.name) fail(`Another import: ${s.getText()}`);
    for (const e of named.elements) {
      const type = clause.isTypeOnly || e.isTypeOnly;
      out.set(e.name.text, { from: from.text, name: (e.propertyName ?? e.name).text, type });
    }
  }
  return out;
}
/** A name of something in an object or a class: behind a dot, or where it is made. A field can be called as a function of another file. */
function isInside(node) {
  const { parent } = node;
  if (ts.isBindingElement(parent)) return parent.propertyName === node;
  const isMade =
    ts.isPropertyDeclaration(parent) ||
    ts.isPropertySignature(parent) ||
    ts.isPropertyAssignment(parent) ||
    ts.isMethodDeclaration(parent);
  return parent.name === node && (isMade || ts.isPropertyAccessExpression(parent));
}
/** Every name that some code takes from around it, and whether it is there while the code runs. */
function namesIn(nodes) {
  const out = new Map();
  const see = (node, inType) => {
    if (ts.isIdentifier(node)) {
      if (isInside(node)) return;
      out.set(node.text, (out.get(node.text) ?? false) || !inType);
    }
    const isType = inType || ts.isTypeNode(node) || ts.isInterfaceDeclaration(node);
    ts.forEachChild(node, (one) => see(one, isType));
  };
  for (const node of nodes) see(node, false);
  return out;
}
function printed(from, names) {
  const sorted = [...names].sort((a, b) => byName(a.as, b.as));
  const all = sorted.every(({ type }) => type);
  const each = sorted.map(({ name, as, type }) => {
    return `${type && !all ? "type " : ""}${name === as ? "" : `${name} as `}${as}`;
  });
  const start = all ? "import type" : "import";
  const line = `${start} { ${each.join(", ")} } from "${from}";`;
  if (line.length <= 100) return line;
  return `${start} {\n${each.map((one) => `  ${one},\n`).join("")}} from "${from}";`;
}
/** Makes all edits of a text at once. They never lie over each other. What is only added goes before what begins there. */
function edited(text, edits) {
  let out = text;
  let last = Number.POSITIVE_INFINITY;
  for (const [from, to, is] of [...edits].sort((a, b) => b[0] - a[0] || b[1] - a[1])) {
    if (to > last) fail("Two edits of the same text");
    out = out.slice(0, from) + is + out.slice(to);
    last = from;
  }
  return out;
}

// --- The move ---

function move(text) {
  const tree = treeOf(text);
  const view = viewIn(tree);
  const edits = [];

  // The fields, in the order of today.
  const own = view.members.filter((m) => ts.isPropertyDeclaration(m) && HOME.has(nameOf(m)));
  if (own.length !== HOME.size) {
    const there = own.map(nameOf);
    fail(`Too old: no ${[...HOME.keys()].filter((f) => !there.includes(f))}`);
  }
  const textOf = (m) => {
    if (!isPrivate(m)) fail(`${nameOf(m)} is not private`);
    if (holds(m, isThis)) fail(`${nameOf(m)} needs the view`);
    const word = ts.getModifiers(m).find(({ kind }) => kind === ts.SyntaxKind.PrivateKeyword);
    const says = SAYS.get(nameOf(m));
    const above = says ? `  ${says}\n  ` : text.slice(m.getFullStart(), m.getStart());
    const all = above + text.slice(m.getStart(), word.getStart()) + text.slice(word.end + 1, m.end);
    return `\n${all.replace(/^\s*\n/, "")}`;
  };
  for (const m of view.members) {
    if (HOME.has(nameOf(m)) || !SAYS.has(nameOf(m))) continue;
    edits.push([m.getFullStart(), m.getStart(), `\n  ${SAYS.get(nameOf(m))}\n  `]);
  }
  const classes = GROUPS.map(({ name, about, fields }) => {
    const mine = own.filter((m) => fields.includes(nameOf(m))).map(textOf);
    return `/** ${about} */\nexport class ${name} {${mine.join("")}\n}`;
  });
  for (const m of own) edits.push([m.getFullStart(), m.end, ""]);
  const first = own[0];
  const makes = GROUPS.map(({ at, name }) => `\n  private readonly ${at} = new ${name}();`);
  const say = "\n  // What it knows, by what it is for: see `viewstate.ts`.";
  edits.push([first.getFullStart(), first.getFullStart(), say + makes.join("")]);

  const types = tree.statements.filter(
    (s) => ts.isInterfaceDeclaration(s) && TYPES.includes(s.name.text),
  );
  if (types.length !== TYPES.length) fail("Too old: a type is gone");
  const typeTexts = types.map((s) => {
    const above = text.slice(s.getFullStart(), s.getStart()).trim();
    return `${above && `${above}\n`}export ${s.getText()}`;
  });
  for (const s of types) edits.push([s.getFullStart(), s.end, ""]);

  // Everybody who takes one of them.
  const see = (node) => {
    if (own.includes(node)) return;
    if (
      ts.isPropertyAccessExpression(node) &&
      isThis(node.expression) &&
      HOME.has(node.name.text)
    ) {
      const at = node.name.getStart();
      edits.push([at, at, `${HOME.get(node.name.text)}.`]);
    }
    if (ts.isVariableDeclaration(node) && isThis(node.initializer)) edits.push(...taken(node));
    ts.forEachChild(node, see);
  };
  const taken = (node) => {
    const [list, statement] = [node.parent, node.parent.parent];
    const isPlain = ts.isObjectBindingPattern(node.name) && ts.isVariableStatement(statement);
    if (!isPlain || list.declarations.length > 1) fail(`Another way to take: ${node.getText()}`);
    const by = Map.groupBy(
      node.name.elements,
      (e) => HOME.get((e.propertyName ?? e.name).getText()) ?? "",
    );
    if (by.size === 1 && by.has("")) return [];
    const from = statement.getStart();
    const gap = `\n${" ".repeat(tree.getLineAndCharacterOfPosition(from).character)}`;
    const rows = [...by]
      .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0))
      .map(([at, all]) => {
        const names = all.map((e) => e.getText()).join(", ");
        return `const { ${names} } = this${at && `.${at}`};`;
      });
    return [[from, statement.end, rows.join(gap)]];
  };
  ts.forEachChild(view, see);

  // What both files take from others.
  const takes = importsOf(tree);
  const inState = namesIn([...own, ...types]);
  const mine = [...takes].flatMap(([as, one]) =>
    inState.has(as) ? [{ ...one, as, type: one.type || !inState.get(as) }] : [],
  );
  const rows = [...Map.groupBy(mine, ({ from }) => from)].map(([from, all]) => printed(from, all));
  const state = `${[ABOUT, rows.join("\n"), "", typeTexts.join("\n"), "", classes.join("\n\n")].join("\n")}\n`;

  const without = edited(text, edits);
  return { view: withImports(without), state: state.replace("*/\n\n", "*/\n") };
}
/** Only takes what it still needs, and the new file. */
function withImports(text) {
  const tree = treeOf(text);
  const uses = namesIn(tree.statements.filter((s) => !ts.isImportDeclaration(s)));
  const edits = [];
  const news = [...GROUPS.map(({ name }) => name), ...TYPES]
    .filter((n) => uses.has(n))
    .map((n) => ({ name: n, as: n, type: TYPES.includes(n) }));
  const line = `${printed("./viewstate", news)}\n`;
  let isIn = false;
  for (const s of tree.statements.filter(ts.isImportDeclaration)) {
    const from = s.moduleSpecifier.text;
    if (!isIn && from.startsWith("./") && byName(from, "./viewstate") > 0) {
      edits.push([s.getStart(), s.getStart(), line]);
      isIn = true;
    }
    const all = [...importsOf({ statements: [s] })].map(([as, one]) => ({ ...one, as }));
    const left = all.filter(({ as }) => uses.has(as));
    if (left.length === all.length) continue;
    const end = left.length > 0 ? s.end : s.end + 1;
    edits.push([s.getStart(), end, left.length > 0 ? printed(from, left) : ""]);
  }
  if (!isIn) fail("Where does the import go?");
  return edited(text, edits);
}

// --- The proof ---

/**
 * Some code as the words in it, each with the comment above it. `this.laid.hills` is `this.hills` again, and what is taken from `this`
 * is one row for each name, in alphabetical order, whether that was one statement or three. So a view before and after has the same
 * words. Two things of the formatter do not count: a comma at the end of a list, and brackets round all of what an arrow gives back.
 */
function wordsOf(node, text) {
  const out = [];
  const add = (word, from) => {
    const above = text.slice(from.getFullStart(), from.getStart()).replace(/\s+/g, " ").trim();
    if (above) out.push(`(${above})`);
    if (/^[)\]}]$/.test(word) && out.at(-1) === ",") out.pop();
    out.push(word);
  };
  const homeOf = (one) =>
    ts.isPropertyAccessExpression(one) && isThis(one.expression) ? one.name.text : null;
  const rowsOf = (one) => {
    if (!ts.isVariableStatement(one) || one.declarationList.declarations.length !== 1) return null;
    const [{ name, initializer: from }] = one.declarationList.declarations;
    if (!from || !ts.isObjectBindingPattern(name)) return null;
    const at = isThis(from) ? "" : homeOf(from);
    if (at === null || (at !== "" && !GROUPS.some((g) => g.at === at))) return null;
    return name.elements.map((e) => {
      const what = (e.propertyName ?? e.name).getText();
      if (at !== "" && HOME.get(what) !== at) fail(`${what} is not in ${at}`);
      return `take ${what} as ${e.name.getText()}`;
    });
  };
  const see = (one) => {
    // It is above the first word already.
    if (ts.isJSDoc(one)) return;
    if (ts.isParenthesizedExpression(one) && ts.isArrowFunction(one.parent)) {
      see(one.expression);
      return;
    }
    if (ts.isPropertyAccessExpression(one)) {
      const at = homeOf(one.expression);
      if (at !== null && HOME.get(one.name.text) === at) {
        see(one.expression.expression);
        out.push(".", one.name.text);
        return;
      }
    }
    const at = homeOf(one);
    if (at !== null && GROUPS.some((g) => g.at === at)) {
      const field = ts.isPropertyAccessExpression(one.parent) ? one.parent.name.text : "";
      const home = HOME.get(field);
      if (home) fail(`${field} is taken from this.${at}, and it is in this.${home}`);
      fail(field ? `this.${at} has no ${field}` : `Somebody takes the whole of this.${at}`);
    }
    const all = one.getChildren();
    if (all.length === 0) {
      if (one.getText() !== "") add(one.getText(), one);
      return;
    }
    let rows = [];
    const flush = () => {
      out.push(...rows.sort());
      rows = [];
    };
    for (const child of all) {
      const own = rowsOf(child);
      if (own === null) {
        flush();
        see(child);
        continue;
      }
      const above = text.slice(child.getFullStart(), child.getStart()).trim();
      if (above) {
        flush();
        out.push(`(${above.replace(/\s+/g, " ")})`);
      }
      rows.push(...own);
    }
    flush();
  };
  see(node);
  return out;
}
/** A field as its words, without `private`. */
const fieldWords = (m, text) =>
  text(m)
    .filter((w) => w !== "private")
    .join(" ");
/** A member of the view of before, with the comment that it has to have now. */
function expected(m, text) {
  const all = wordsOf(m, text);
  const says = SAYS.get(nameOf(m));
  if (!says) return all;
  return [`(${says})`, ...(all[0]?.startsWith("(/**") ? all.slice(1) : all)];
}

function same(what, a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const near = (all) => all.slice(Math.max(0, i - 6), i + 6).join(" ");
    fail(`${what} is not the same.\n  was ${near(a)}\n  is  ${near(b)}`);
  }
}

function verify(was, view, state) {
  const [a, b, c] = [was, view, state].map(treeOf);
  const [old, now] = [viewIn(a), viewIn(b)];
  const code = (tree) => tree.statements.filter((s) => !ts.isImportDeclaration(s));

  // The members of the class that stay.
  const isMade = (m) => GROUPS.some(({ at }) => nameOf(m) === at);
  const stay = old.members.filter((m) => !HOME.has(nameOf(m)));
  const made = now.members.filter(isMade);
  const left = now.members.filter((m) => !isMade(m));
  same("Which members there are", stay.map(nameOf), left.map(nameOf));
  let words = 0;
  for (const [i, m] of stay.entries()) {
    const own = expected(m, was);
    same(`${nameOf(m)} of the view`, own, wordsOf(left[i], view));
    words += own.length;
  }
  same(
    "What the view makes",
    GROUPS.map(({ at, name }) => `private readonly ${at} = new ${name}();`),
    made.map((m) => m.getText()),
  );

  // The fields: each one once, in the right object, in the order of before.
  for (const { name, fields } of GROUPS) {
    const own = c.statements.find((s) => ts.isClassDeclaration(s) && s.name.text === name);
    const before = old.members.filter((m) => fields.includes(nameOf(m)));
    same(
      `What is in ${name}`,
      before.map((m) => fieldWords(m, (one) => expected(one, was))),
      (own ?? fail(`No ${name}`)).members.map((m) => fieldWords(m, (one) => wordsOf(one, state))),
    );
  }

  // Beside the class: the four types go, and all else stays.
  const rest = (tree, but) =>
    code(tree).filter((s) => s.name?.getText() !== CLASS && !but.includes(s.name?.getText()));
  const beside = (all, text) => all.map((s) => wordsOf(s, text).join(" "));
  same("The code beside the class", beside(rest(a, TYPES), was), beside(rest(b, []), view));
  const typed = (tree) => TYPES.map((n) => code(tree).find((s) => s.name?.getText() === n));
  same(
    "A type",
    typed(a).map((s) => wordsOf(s, was).join(" ")),
    typed(c).map((s) =>
      wordsOf(s, state)
        .filter((w) => w !== "export")
        .join(" "),
    ),
  );
  const known = [...TYPES, ...GROUPS.map(({ name }) => name)];
  same(
    "What the new file has",
    [...known].sort(),
    code(c)
      .map((s) => s.name?.getText())
      .sort(),
  );

  // Every name still comes from the same file.
  const before = importsOf(a);
  for (const [tree, file] of [
    [b, VIEW],
    [c, STATE],
  ]) {
    for (const [as, { from, name }] of importsOf(tree)) {
      const isOurs = from === "./viewstate" && name === as && known.includes(name) && tree === b;
      const its = before.get(as);
      if (!isOurs && (its?.from !== from || its.name !== name))
        fail(`${file} takes ${as} of ${from}`);
    }
  }
  const open = (all) => all.filter((m) => !isPrivate(m)).map(nameOf);
  same("What others can see of the view", open(old.members), open(now.members));
  console.log(
    [
      `The same: ${stay.length} members of ${CLASS} stay, with ${words} words.`,
      `${HOME.size} fields moved to ${GROUPS.length} objects, each as it was and in its order.`,
      `Not a move, and exactly as planned: ${SAYS.size} comments, of ${[...SAYS.keys()].join(", ")}.`,
      `Others can see the same ${open(now.members).length} members: ${open(now.members).join(", ")}.`,
    ].join("\n"),
  );
}

// --- The command line ---

const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const [how, ref] = process.argv.slice(2);
const isDone = existsSync(path.join(ROOT, STATE));
if (how === "--verify") {
  const at = `${ref ?? fail("Which commit?")}:${VIEW}`;
  const was = execFileSync("git", ["show", at], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  verify(was, read(VIEW), read(STATE));
} else if (how !== undefined && how !== "--dry") fail(`What is ${how}?`);
else if (isDone) console.log("wrote 0 files: it is done already");
else {
  const { view, state } = move(read(VIEW));
  if (how !== "--dry") {
    writeFileSync(path.join(ROOT, VIEW), view);
    writeFileSync(path.join(ROOT, STATE), state);
  }
  const lines = (text) => text.split("\n").length - 1;
  console.log(
    `${how ? "would write" : "wrote"} 2 files: view.ts ${lines(view)} lines, viewstate.ts ${lines(state)}`,
  );
}
