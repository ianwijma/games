// Moves a section of `play/world.ts` or `play/indoors.ts` out as a part of its own: `play/part.ts` in Crime or Die says what that is.
// Written in part K4 of the refactor, for climbing. Part H9 added what `Indoors` needs, and functions for a section without state. A
// next section is one more plan, in `part-plans-world.mjs` or `part-plans-indoors.mjs`: each has its own owner. Functions can come out of
// any class: those of `CityView` in `draw/view.ts` are in `part-plans-view.mjs`. There `me` is the view.
//
// What is in a plan:
//   from, of   The file and the class that the section is in. With `of: "Indoors"` it becomes a `Part<Indoors>`, that only takes the
//              type of `Indoors`.
//   to, about  The new file, and the comment at its top.
//   names      What moves, in the order of the class. `outside`: what stands outside of the class and goes along.
//   stays      What others call: it stays in the class as one line that hands it on. A field needs its type, and gets a line to read it
//              and one to write it. `{ reads: "number" }`: only the first. `{ takes: ["haul"] }`: what the line that hands it on calls its
//              parameters, for a method that takes one apart: `hauled({ what, much }: Haul)`.
//   head       The line above those.
//   heads      What the lines in between say, when more than one section goes: `["Hotels"]` for `// --- Hotels ---`. They go along.
//   through    Of `stays`: what the code that moved goes on calling on the player. For what a test, a page or a class on top of this one
//              puts something else in the place of. Without this the section calls its own, and goes past that. The move stops when
//              somebody does that with a name that is not in here: see `missedBy`.
//   others     Why a name that somebody uses through a cast is not that of a player, by name and file:
//              `{ "lit casino/pusher.test.ts": "that of a slot machine" }`.
// For a part:
//   part       The name of its class.
//   field      The field of the class that makes it, `after` this other one, and `says`: what is said about it.
// For functions, that get `me` first:
//   as         "functions"
//   named      Another name for one of them, when its own is also that of a constant in there: `const sale = this.sale()`.
//
// Something hidden that stays, while what moved uses it, loses the word `private` or `protected`. The proof names each of those.
//
//   node scripts/refactor/part-out.mjs <plan>                 moves it
//   node scripts/refactor/part-out.mjs <plan> --verify <ref>  checks that since that commit the code only moved, see "The proof"
//   node scripts/refactor/part-out.mjs <plan> --writes        before the move: every place that may write one of its names, or replace it
//
// After the move: the formatter on the two files, as a commit of its own. The lines in `MOVED` and `WITHOUT` in `scenes/door.ts` are
// written by hand: the first for every field of the section, the second for its `me`.
//
// It reads the code as a tree. A member moves as its own piece of text, with the comment above it. In there `this.hero` becomes
// `this.me.hero`, and what moved along stays `this.above`. In the class that is left `this.above` becomes `this.climbs.above`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { PLANS as INDOORS } from "./part-plans-indoors.mjs";
import { PLANS as VIEW } from "./part-plans-view.mjs";
import { PLANS as WORLD } from "./part-plans-world.mjs";

const ROOT = join(import.meta.dirname, "../..");
const SRC = "games/crime-or-die/src";

const fail = (why) => {
  throw new Error(why);
};
/** All plans of the files beside this one. A name in two of them could move the wrong section. */
export function together(...lists) {
  const all = {};
  for (const list of lists) {
    for (const [name, plan] of Object.entries(list)) {
      if (name in all) fail(`There are two plans called ${name}`);
      all[name] = plan;
    }
  }
  return all;
}
const PLANS = together(WORLD, INDOORS, VIEW);
const { SyntaxKind } = ts;
const treeOf = (text) => ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
const classIn = (tree, name) =>
  tree.statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === name) ??
  fail(`There is no class ${name}`);
const isThis = (node) => node?.kind === SyntaxKind.ThisKeyword;
const isHiding = ({ kind }) =>
  kind === SyntaxKind.PrivateKeyword || kind === SyntaxKind.ProtectedKeyword;
const isOverride = ({ kind }) => kind === SyntaxKind.OverrideKeyword;
const isFunctions = (plan) => plan.as === "functions";
/** What the function is called that a member becomes. */
const calledNow = (plan, name) => plan.named?.[name] ?? name;
const nameOf = (member) => member.name?.getText();
/** The line above a section, such as `// --- Climbing ---`. */
const isHead = (comment) => /^\/\/ --- .* ---$/.test(comment);
/** The name of a constant, a function, a type or a class outside of a class. */
const outerName = (s) =>
  ts.isVariableStatement(s) ? s.declarationList.declarations[0].name.getText() : s.name?.text;

/** Every name that it makes there: `const [WALK, RUN] = [4, 7]` makes two. */
function outerNames(s) {
  if (!ts.isVariableStatement(s)) return s.name ? [s.name.text] : [];
  const all = [];
  const visit = (name) => {
    if (ts.isIdentifier(name)) all.push(name.text);
    else for (const e of name.elements) if (ts.isBindingElement(e)) visit(e.name);
  };
  for (const d of s.declarationList.declarations) visit(d.name);
  return all;
}
/** `outside` in a plan says one name of it, or the whole list as it stands there. */
const isCalled = (s, name) =>
  !ts.isImportDeclaration(s) && (outerName(s) === name || outerNames(s).includes(name));
const isExported = (s) => s.modifiers?.some(({ kind }) => kind === SyntaxKind.ExportKeyword);
const isType = (s) => ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s);

/** `text` with pieces of it replaced: each is `[from, to, by]`. */
function edited(text, edits) {
  let out = text;
  for (const [from, to, by] of [...edits].sort(([a], [b]) => b - a)) {
    out = out.slice(0, from) + by + out.slice(to);
  }
  return out;
}

// --- The move ---

/** What has to change inside a node, when `homeOf` says where something of `this` is now. `bare`: what `this` by itself becomes. */
function rehomed(node, homeOf, bare) {
  const edits = [];
  const visit = (n) => {
    if (ts.isPropertyAccessExpression(n) && isThis(n.expression)) {
      const home = homeOf(n.name.text);
      if (home !== "this") edits.push([n.expression.getStart(), n.expression.end, home]);
      return;
    }
    if (ts.isVariableDeclaration(n) && isThis(n.initializer)) {
      if (!ts.isObjectBindingPattern(n.name)) {
        if (bare !== "this") edits.push([n.initializer.getStart(), n.initializer.end, bare]);
        return;
      }
      edits.push(...taken(n, homeOf));
      return;
    }
    if (isThis(n) && bare !== "this") edits.push([n.getStart(), n.end, bare]);
    hasNoOther(n);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return edits;
}
function hasNoOther(n) {
  if (ts.isFunctionExpression(n) || ts.isClassLike(n)) fail("A `this` of its own in there");
}
const hasSuper = (n) =>
  n.kind === SyntaxKind.SuperKeyword || (ts.forEachChild(n, hasSuper) ?? false);

/**
 * The same for functions. `this.sale()` becomes `sale(me)` for each name that `isDirect`, and `this.car` becomes `me.car`. `self`: what
 * the player is called here, `me` in a function and `this` in the class that is left.
 */
function calledDirectly(node, all, plan, isDirect, self) {
  const edits = [];
  const calls = new Set();
  const visit = (n) => {
    if (ts.isPropertyAccessExpression(n) && isThis(n.expression) && isDirect(n.name.text)) {
      const name = n.name.text;
      const now = calledNow(plan, name);
      calls.add(now);
      if (ts.isGetAccessor(all.get(name))) {
        edits.push([n.getStart(), n.end, `${now}(${self})`]);
        return;
      }
      const { parent } = n;
      const isCall = ts.isCallExpression(parent) && parent.expression === n;
      if (!isCall || parent.questionDotToken)
        fail(`${name} is not only called: ${parent.getText()}`);
      const isMore = parent.arguments.length > 0;
      edits.push([n.getStart(), parent.arguments.pos, `${now}(${self}${isMore ? ", " : ""}`]);
      return;
    }
    if (ts.isVariableDeclaration(n) && isThis(n.initializer) && ts.isObjectBindingPattern(n.name)) {
      for (const e of n.name.elements) {
        const name = (e.propertyName ?? e.name).getText();
        // The line that hands it on is still there, so the player has it.
        if (isDirect(name) && !(name in plan.stays)) fail(`Cannot take ${name} out of the player`);
      }
    }
    if (isThis(n) && self !== "this") edits.push([n.getStart(), n.end, self]);
    hasNoOther(n);
    ts.forEachChild(n, visit);
  };
  visit(node);
  // `const sale = sale(me)` reads itself.
  const own = new Set();
  const look = (n) => {
    if ((ts.isVariableDeclaration(n) || ts.isBindingElement(n) || ts.isParameter(n)) && n.name) {
      if (ts.isIdentifier(n.name)) own.add(n.name.text);
    }
    ts.forEachChild(n, look);
  };
  look(node);
  for (const name of calls) {
    if (own.has(name)) fail(`${nameOf(node)} has a ${name} of its own: give the function a name`);
  }
  if (self !== "this" && own.has(self)) fail(`${nameOf(node)} has a ${self} of its own`);
  return edits;
}
/** A member as a function. */
function functionOf(m, all, plan, isDirect, isSeen) {
  const text = m.getSourceFile().text;
  const name = nameOf(m);
  if (m.modifiers?.some((x) => !isHiding(x) && !isOverride(x))) fail(`What is ${name}?`);
  const start = m.getFullStart();
  const inside = calledDirectly(m, all, plan, isDirect, "me");
  const isMore = m.parameters.length > 0;
  inside.push([
    ...[m.getStart(), m.name.end],
    `${isSeen ? "export " : ""}function ${calledNow(plan, name)}`,
  ]);
  inside.push([m.parameters.pos, m.parameters.pos, `me: ${plan.of}${isMore ? ", " : ""}`]);
  const at = inside.map(([from, to, by]) => [from - start, to - start, by]);
  return edited(text.slice(start, m.end), at);
}
/** `const { hero, leapt } = this`: one line for each place where those are now. */
function taken(declaration, homeOf) {
  const homes = new Map();
  for (const e of declaration.name.elements) {
    if (e.dotDotDotToken || e.initializer) fail(`Cannot split ${declaration.getText()}`);
    const home = homeOf((e.propertyName ?? e.name).getText());
    homes.set(home, [...(homes.get(home) ?? []), e.getText()]);
  }
  if (homes.size === 1 && homes.has("this")) return [];
  const list = declaration.parent;
  if (list.declarations.length !== 1) fail(`Cannot split ${list.getText()}`);
  const statement = list.parent;
  const lines = [...homes].map(([home, names]) => `const { ${names.join(", ")} } = ${home};`);
  return [[statement.getStart(), statement.end, lines.join("\n")]];
}

/** Whether a name in the text means something from outside, and is not only the name of a field. */
function isMeant(node) {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)) {
    return parent.name !== node;
  }
  if (ts.isBindingElement(parent)) return parent.propertyName !== node && parent.name !== node;
  if (ts.isImportSpecifier(parent) || ts.isImportClause(parent)) return false;
  return !(ts.isClassElement(parent) && parent.name === node) && !ts.isPropertySignature(parent);
}
/**
 * Every name that a file takes from outside of the functions in it: what it imports, what stands at its top, and what nobody made. A
 * `const unit` of a function is not the `unit` of an import, so TypeScript says which one it is.
 */
function meantIn(text) {
  const tree = ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
  const host = {
    getSourceFile: (name) => (name === "it.ts" ? tree : undefined),
    getDefaultLibFileName: () => "none.d.ts",
    writeFile() {},
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    fileExists: (name) => name === "it.ts",
    readFile: () => undefined,
  };
  const options = { noLib: true, noResolve: true, target: ts.ScriptTarget.ESNext };
  const checker = ts.createProgram(["it.ts"], options, host).getTypeChecker();
  const all = new Set();
  const visit = (n) => {
    if (ts.isIdentifier(n) && isMeant(n)) {
      const made = ts.isShorthandPropertyAssignment(n.parent)
        ? checker.getShorthandAssignmentValueSymbol(n.parent)
        : checker.getSymbolAtLocation(n);
      const isInside = made?.declarations?.some((d) => !isAtTop(d));
      if (!isInside) all.add(n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return all;
}
/** An import, or something at the top of the file. */
function isAtTop(declaration) {
  let at = declaration;
  while (at && !ts.isSourceFile(at)) {
    if (ts.isFunctionLike(at) || ts.isClassLike(at) || ts.isBlock(at)) {
      return at === declaration && ts.isSourceFile(at.parent);
    }
    at = at.parent;
  }
  return true;
}
/** Every name that the imports bring: `[as, { name, type, from }]`, with `from` as a file of the game. */
function broughtBy(tree, file) {
  const all = new Map();
  for (const s of tree.statements) {
    if (!ts.isImportDeclaration(s)) continue;
    const { importClause: clause, moduleSpecifier } = s;
    if (!clause?.namedBindings || !ts.isNamedImports(clause.namedBindings) || clause.name) {
      fail(`An import of another kind: ${s.getText()}`);
    }
    const path = moduleSpecifier.text;
    const from = path.startsWith(".") ? posix.join(posix.dirname(file), path) : path;
    for (const e of clause.namedBindings.elements) {
      const type = clause.phaseModifier === SyntaxKind.TypeKeyword || e.isTypeOnly;
      all.set(e.name.text, { name: (e.propertyName ?? e.name).text, type, from });
    }
  }
  return all;
}
/** The lines that bring these. */
function importsFor(names, brought, file) {
  const files = new Map();
  for (const as of names) {
    const { name, type, from } = brought.get(as);
    files.set(from, [
      ...(files.get(from) ?? []),
      { type, text: name === as ? as : `${name} as ${as}` },
    ]);
  }
  return [...files].map(([from, all]) => {
    // By its folder first: from `play/world/`, `play/world.ts` is `../world` and not the folder itself.
    const folder = posix.relative(posix.dirname(file), posix.dirname(from));
    const way = posix.join(folder, posix.basename(from));
    const path =
      !from.includes("/") || from.startsWith("@") ? from : way.startsWith(".") ? way : `./${way}`;
    const types = all.every((e) => e.type);
    const list = all.map((e) => (e.type && !types ? `type ${e.text}` : e.text)).sort();
    return `import ${types ? "type " : ""}{ ${list.join(", ")} } from "${path}";`;
  });
}

/** One line in the class for whoever calls it from outside. */
function handsOn(member, type, plan) {
  const { field } = plan;
  const name = nameOf(member);
  if (ts.isPropertyDeclaration(member)) {
    if (!type) fail(`${name} is a field: say its type in the plan`);
    const get = `  get ${name}(): ${type.reads ?? type} {\n    return this.${field}.${name};\n  }`;
    // Whoever writes it all the same is told: by the compiler, and through a cast by an error when it runs.
    if (type.reads) return get;
    return `${get}\n  set ${name}(${name}: ${type}) {\n    this.${field}.${name} = ${name};\n  }`;
  }
  const text = member.getSourceFile().text;
  const skip = member.modifiers?.find(isHiding);
  const start = skip ? skip.end + 1 : member.getStart();
  const { takes } = type;
  if (takes && takes.length !== member.parameters.length) {
    fail(`${name} takes ${member.parameters.length}, and the plan has a name for ${takes.length}`);
  }
  const renamed = [];
  const given = member.parameters.map((p, k) => {
    if (p.dotDotDotToken) fail(`${name} takes any number: that cannot be handed on`);
    if (ts.isIdentifier(p.name) && !takes) return p.name.text;
    if (!takes) fail(`${name} takes something apart: give it a name with \`takes\``);
    // Then there would be two places for one value: in the line that hands it on, and in what it hands it to.
    const isBinding = (e) => ts.isBindingElement(e) && e.initializer !== undefined;
    if (p.initializer || (!ts.isIdentifier(p.name) && p.name.elements.some(isBinding))) {
      fail(`${name} takes something with a value of its own: that cannot be handed on`);
    }
    renamed.push([p.name.getStart() - start, p.name.end - start, takes[k]]);
    return takes[k];
  });
  const signature = edited(text.slice(start, member.body.getStart()), renamed).trim();
  const to = isFunctions(plan)
    ? `${calledNow(plan, name)}(${["this", ...given].join(", ")})`
    : `this.${field}.${ts.isGetAccessor(member) ? name : `${name}(${given.join(", ")})`}`;
  return `  ${signature} {\n    return ${to};\n  }`;
}

/** `Part` alone is one of `World`. */
const partOf = ({ of }) => (of === "World" ? "Part" : `Part<${of}>`);
/** The names of the functions may not be there yet, in the old file or among what it imports. */
function nameIsFree(tree, plan) {
  const all = new Set([
    ...broughtBy(tree, plan.from).keys(),
    ...tree.statements.flatMap(outerNames),
  ]);
  for (const name of plan.names.map((n) => calledNow(plan, n))) {
    if (all.has(name)) fail(`There is a ${name} already: give the function a name`);
  }
}

/** The members that stay and are hidden, while something that moves uses them. They have to become visible. */
function openedBy(plan, all) {
  const used = new Set();
  const visit = (n) => {
    if (ts.isPropertyAccessExpression(n) && isThis(n.expression)) used.add(n.name.text);
    if (ts.isVariableDeclaration(n) && isThis(n.initializer) && ts.isObjectBindingPattern(n.name)) {
      for (const e of n.name.elements) used.add((e.propertyName ?? e.name).getText());
    }
    ts.forEachChild(n, visit);
  };
  for (const name of plan.names) if (all.has(name)) visit(all.get(name));
  const isHidden = (name) => all.get(name)?.modifiers?.some(isHiding);
  return [...used].filter((name) => !plan.names.includes(name) && isHidden(name)).sort();
}
/** The lines above a member that begin a section, such as `// --- Climbing ---`: what each says. */
function headsOf(member) {
  const text = member.getSourceFile().text;
  return (ts.getLeadingCommentRanges(text, member.getFullStart()) ?? [])
    .map(({ pos, end }) => text.slice(pos, end))
    .filter(isHead)
    .map((line) => line.slice("// --- ".length, -" ---".length));
}

/** Both files after the move. */
export function moved(text, plan) {
  const { names, field, part, outside, stays, through = [], heads = [] } = plan;
  const tree = treeOf(text);
  const own = classIn(tree, plan.of);
  const all = new Map(own.members.map((m) => [nameOf(m), m]));
  const goes = names.map((name) => all.get(name) ?? fail(`${plan.of} has no ${name}`));
  for (const name of Object.keys(stays)) if (!names.includes(name)) fail(`${name} does not move`);
  for (const name of through) if (!(name in stays)) fail(`${name} has to stay to go through it`);
  for (const m of goes)
    if (hasSuper(m)) fail(`${nameOf(m)} has a \`super\`: outside it is another`);
  const isMoved = new Set(names);
  const isAlone = isFunctions(plan);
  if (isAlone) {
    nameIsFree(tree, plan);
    for (const m of goes) {
      if (!ts.isGetAccessor(m) && !ts.isMethodDeclaration(m))
        fail(`${nameOf(m)} is state: that needs a part`);
    }
  }

  // The class that is left.
  const homeLeft = (name) =>
    isMoved.has(name) && !through.includes(name) ? `this.${field}` : "this";
  const edits = [];
  const calledFromLeft = new Set();
  const opened = openedBy(plan, all);
  for (const m of own.members) {
    if (isMoved.has(nameOf(m))) continue;
    if (opened.includes(nameOf(m))) {
      const hides = m.modifiers.find(isHiding);
      edits.push([hides.getStart(), hides.end + 1, ""]);
    }
    // What stays as a line of its own is called there, as everybody else does.
    const isDirect = (name) => {
      if (!isMoved.has(name) || name in stays) return false;
      calledFromLeft.add(name);
      return true;
    };
    if (isAlone) {
      edits.push(...calledDirectly(m, all, plan, isDirect, "this"));
      continue;
    }
    edits.push(
      ...rehomed(
        m,
        (name) => {
          if (isMoved.has(name)) calledFromLeft.add(name);
          return homeLeft(name);
        },
        "this",
      ),
    );
  }
  const leaves = [
    `${plan.head}\n`,
    ...Object.entries(stays).map(([n, t]) => handsOn(all.get(n), t, plan)),
  ];
  const lost = heads.filter((head) => !goes.slice(1).some((m) => headsOf(m).includes(head)));
  if (lost.length > 0) fail(`Nothing that moves has this above it: ${lost.join(", ")}`);
  for (const [k, m] of goes.entries()) {
    // That of the first one makes place for the new one. Another one would be lost, and what stays below it with it.
    if (k > 0 && headsOf(m).some((head) => !heads.includes(head))) {
      fail(`${nameOf(m)} is the first of a section of its own`);
    }
    edits.push([m.getFullStart(), m.end, k === 0 ? `\n\n${leaves.join("\n")}` : ""]);
  }
  if (!isAlone) {
    if (all.has(field)) fail(`${plan.of} has a ${field} already`);
    const last = all.get(plan.after) ?? fail(`${plan.of} has no ${plan.after}`);
    edits.push([last.end, last.end, `\n  ${plan.says}\n  readonly ${field} = new ${part}(this);`]);
  }
  const outer = [
    ...new Set(
      outside.map(
        (name) => tree.statements.find((s) => isCalled(s, name)) ?? fail(`There is no ${name}`),
      ),
    ),
  ];
  // Others import it from the old file, and nothing is handed on from there.
  for (const s of outer) if (isExported(s)) fail(`${outerName(s)} is exported: it has to stay`);
  for (const s of outer) edits.push([s.getFullStart(), s.end, ""]);

  // The part, or the functions.
  const goesDirect = (name) => isMoved.has(name) && !through.includes(name);
  const homePart = (name) => (goesDirect(name) ? "this" : "this.me");
  const isSeen = (m) => calledFromLeft.has(nameOf(m)) || nameOf(m) in stays;
  // Only the head of the first one is gone: the new file has a comment at its top.
  const withoutHead = (piece, k) => (k > 0 ? piece : piece.replace(/^\s*\/\/ --- .* ---\n/, ""));
  const body = goes.map((m, k) => {
    if (isAlone) return withoutHead(functionOf(m, all, plan, goesDirect, isSeen(m)), k);
    const start = m.getFullStart();
    const inside = rehomed(m, homePart, "this.me");
    const hides = m.modifiers?.find(isHiding);
    if (hides && isSeen(m)) inside.push([hides.getStart(), hides.end + 1, ""]);
    // A part has nothing under it that it could replace.
    const over = m.modifiers?.find(isOverride);
    if (over) inside.push([over.getStart(), over.end + 1, ""]);
    const piece = text.slice(start, m.end);
    const at = inside.map(([from, to, by]) => [from - start, to - start, by]);
    return withoutHead(edited(piece, at), k);
  });
  const left = edited(text, edits);
  const meantLeft = meantIn(left);
  const pieces = outer.map((s) => {
    const word = outerNames(s).some((name) => meantLeft.has(name)) ? "export " : "";
    const above = text.slice(s.getFullStart(), s.getStart());
    return `${above}${word}${text.slice(s.getStart(), s.end)}`.trim();
  });
  const first = body.join("").replace(/^\n+/, "");
  const code = isAlone
    ? `${pieces.join("\n")}\n\n${first}\n`
    : `${pieces.join("\n")}\n\nexport class ${part} extends ${partOf(plan)} {\n${first}\n}\n`;

  // What each of them takes from elsewhere.
  const brought = broughtBy(tree, plan.from);
  const module = plan.to.replace(/\.ts$/, "");
  const forPart = new Map(brought);
  // Functions do not need it, and something else can be called that where they come from.
  if (!isAlone) forPart.set("Part", { name: "Part", type: false, from: "play/part" });
  // Only its type: the class makes the part, so its value would be a circle.
  forPart.set(plan.of, { name: plan.of, type: true, from: plan.from.replace(/\.ts$/, "") });
  const uses = meantIn(code);
  for (const s of tree.statements) {
    if (ts.isImportDeclaration(s) || s === own || outer.includes(s)) continue;
    const name = outerNames(s).find((n) => uses.has(n));
    if (!name) continue;
    // A type may be taken from the old file. A value may not: that would be a circle.
    if (isType(s) && isExported(s))
      forPart.set(name, { name, type: true, from: plan.from.slice(0, -3) });
    else
      fail(
        `It needs ${name}, that stays: add it to \`outside\`${isType(s) ? ", or export it" : ""}`,
      );
  }
  const top = importsFor(
    [...forPart.keys()].filter((n) => uses.has(n)),
    forPart,
    plan.to,
  );
  // What nobody used before stays as well: this only moves.
  const meantBefore = meantIn(text);
  const forLeft = new Map([...brought].filter(([as]) => meantLeft.has(as) || !meantBefore.has(as)));
  const functions = isAlone ? goes.filter(isSeen).map((m) => calledNow(plan, nameOf(m))) : [part];
  for (const name of functions) forLeft.set(name, { name, type: false, from: module });
  for (const s of outer) {
    for (const name of outerNames(s)) {
      if (meantLeft.has(name)) forLeft.set(name, { name, type: isType(s), from: module });
    }
  }
  const lines = treeOf(left).statements.filter(ts.isImportDeclaration);
  const imports = importsFor([...forLeft.keys()], forLeft, plan.from).join("\n");
  const [from, to] = [lines[0].getStart(), lines.at(-1).end];
  return {
    left: edited(left, [[from, to, imports]]),
    out: `${plan.about}\n${top.join("\n")}\n\n${code}`,
  };
}

// --- The proof ---
//
// Both files are read as rows of words, comments too. `this.me` and `this.climbs` are read as `this`, and so are the `me` of a function
// and `sale(me)`. So it does not see whether something goes through the player, as `through` in the plan asks. Then every member of the class
// and everything outside of it has to be there once, with the same words as before. What is new in the class is the field and the lines
// that hand something on, and those have to be exactly what the plan makes. Every name has to come from the same file as before.

/** The words of a piece of code in a row. */
function wordsOf(node, homes) {
  const text = node.getSourceFile().text;
  const words = [];
  const says = (comments) => {
    for (const { pos, end } of comments ?? []) {
      const said = text.slice(pos, end);
      if (!isHead(said)) words.push(said.replace(/\s+/g, " "));
    }
  };
  // A comment with two stars is a node too. Those are read as comments, before the word that comes after them.
  const { FirstJSDocNode, LastJSDocNode } = SyntaxKind;
  const visit = (n) => {
    if (n.kind >= FirstJSDocNode && n.kind <= LastJSDocNode) return;
    if (n.getChildCount() > 0) {
      for (const c of n.getChildren()) visit(c);
      return;
    }
    if (n.end === n.getStart()) return;
    says(ts.getLeadingCommentRanges(text, n.getFullStart()));
    words.push(n.getText());
    says(ts.getTrailingCommentRanges(text, n.end));
  };
  visit(node);
  let row = words.join(" ");
  // `this` alone is the player. In a part it may not be the part.
  if (homes.includes("me") && / this (?!\.|;)/.test(row)) fail(`A part gives itself away: ${row}`);
  for (const home of homes) row = row.replace(new RegExp(`\\bthis \\. ${home}\\b`, "g"), "this");
  return settled(row);
}
/**
 * Two lines that take something out of `this` are the same as one, in any order: nothing runs in between. And the formatter puts commas
 * at the end of a list when it is on more than one line.
 */
function settled(row) {
  const takes = /(?:const \{ [^{}]* \} = this ; ?)+/g;
  return row.replace(/, ([)\]}])/g, "$1").replace(takes, (all) => {
    const names = [...all.matchAll(/const \{ ([^{}]*) \}/g)].flatMap(([, list]) =>
      list.trim().split(" , "),
    );
    return `const { ${names.sort().join(" , ")} } = this ; `;
  });
}
const withoutHiding = (row) =>
  row.replace(/^((?:\/\*.*?\*\/ )*)(?:private |protected )?(?:override )?/, "$1");

/** The row of words of a function, as that of the member it was. */
function asMember(row, name, all, plan) {
  const isGetter = ts.isGetAccessor(all.get(name));
  const now = calledNow(plan, name);
  const begins = new RegExp(
    `^((?:/\\*.*?\\*/ )?)(?:export )?function ${now} (.*?)\\( me : ${plan.of} (?:, )?`,
  );
  if (!begins.test(row))
    fail(`${now} does not begin as a function of ${plan.of}: ${row.slice(0, 200)}`);
  const own = row.replace(begins, `$1${isGetter ? "get " : ""}${name} $2( `);
  // A dot between two names stands alone. One at the end of a comment does not.
  const alone = /(?<! \. )\bme\b(?= (?!:))/g;
  return settled(calledOnThis(own, "me", all, plan).replace(alone, "this"));
}
/** `sale ( me , 3 )` as `this . sale ( 3 )`. */
function calledOnThis(row, self, all, plan) {
  let out = row;
  for (const name of plan.names) {
    const now = calledNow(plan, name);
    const call = new RegExp(`(?<! \\. |function )\\b${now} \\( ${self} (, )?`, "g");
    out = ts.isGetAccessor(all.get(name))
      ? out.replace(new RegExp(`(?<! \\. )\\b${now} \\( ${self} \\)`, "g"), `this . ${name}`)
      : out.replace(call, `this . ${name} ( `);
  }
  return out;
}

export function verify(was, left, out, plan) {
  const [before, after, part] = [was, left, out].map(treeOf);
  const [old, rest] = [classIn(before, plan.of), classIn(after, plan.of)];
  const isAlone = isFunctions(plan);
  const own = isAlone ? undefined : classIn(part, plan.part);
  const isMoved = new Set(plan.names);
  const all = new Map(old.members.map((m) => [nameOf(m), m]));
  const differs = (what, a, b) => {
    if (a === b) return;
    let k = 0;
    while (k < a.length && a[k] === b[k]) k++;
    const near = (row) => row.slice(Math.max(0, k - 60), k + 80);
    fail(`${what} is not the same.\n  was: ${near(a)}\n  is:  ${near(b)}`);
  };
  const listOf = (c, homes) => c.members.map((m) => [nameOf(m), wordsOf(m, homes)]);
  // Members that stayed, in their order, and those that moved, in theirs.
  const stayed = listOf(old, []).filter(([name]) => !isMoved.has(name));
  const isNew = ([name]) => (!isAlone && name === plan.field) || isMoved.has(name);
  const now = listOf(rest, isAlone ? [] : [plan.field]);
  const kept = now
    .filter((m) => !isNew(m))
    .map(([name, words]) => [name, isAlone ? calledOnThis(words, "this", all, plan) : words]);
  differs("The list of members", stayed.map(([n]) => n).join(" "), kept.map(([n]) => n).join(" "));
  const opened = openedBy(plan, all);
  for (const [k, [name, words]] of stayed.entries()) {
    // Only the word that hides it is gone, and only when something that moved uses it.
    const now = /^((?:\/\*.*?\*\/ )*)(?:private|protected) /;
    differs(name, opened.includes(name) ? words.replace(now, "$1") : words, kept[k][1]);
  }
  const went = listOf(old, []).filter(([name]) => isMoved.has(name));
  const oldName = new Map(plan.names.map((name) => [calledNow(plan, name), name]));
  const functions = part.statements.filter((s) => isAlone && oldName.has(s.name?.text));
  const there = isAlone
    ? functions.map((s) => {
        const name = oldName.get(s.name.text);
        return [name, asMember(wordsOf(s, []), name, all, plan)];
      })
    : listOf(own, ["me"]);
  if (own) {
    const extending = own.heritageClauses?.map((h) => h.getText()).join(" ");
    differs("What the part extends", `extends ${partOf(plan)}`, extending ?? "");
  }
  differs("The list of the part", went.map(([n]) => n).join(" "), there.map(([n]) => n).join(" "));
  for (const [k, [name, words]] of went.entries()) {
    differs(name, withoutHiding(words), withoutHiding(there[k][1]));
  }
  // The heads in between, that the rows of words leave out.
  const membersNow = isAlone ? functions : [...own.members];
  for (const [k, name] of plan.names.entries()) {
    if (k === 0) continue;
    const [a, b] = [all.get(name), membersNow[k]].map((m) => headsOf(m).join(", "));
    differs(`What stands above ${name}`, a, b);
  }
  // The new lines: exactly those that the plan makes.
  const lines = Object.entries(plan.stays).map(([name, type]) => {
    return handsOn(
      old.members.find((m) => nameOf(m) === name),
      type,
      plan,
    );
  });
  const field = isAlone ? "" : `${plan.says}\nreadonly ${plan.field} = new ${plan.part}(this);`;
  const made = classIn(treeOf(`class ${plan.of} {\n${field}\n${lines.join("\n")}\n}`), plan.of);
  const fresh = (c) =>
    listOf(c, [])
      .filter(isNew)
      .map(([, words]) => words)
      .join("\n");
  differs("What is new in the class", fresh(made), fresh(rest));
  // Outside of the classes.
  const outer = (tree, not) =>
    tree.statements
      .filter((s) => !ts.isImportDeclaration(s) && s !== not && !functions.includes(s))
      .map((s) => `${outerName(s) ?? ""}: ${wordsOf(s, [])}`);
  const bare = (row) => row.replace(/(: (?:\/\*.*?\*\/ )?)export /, "$1");
  const gone = before.statements.filter((s) => plan.outside.some((name) => isCalled(s, name)));
  const goes = (row) => gone.some((s) => row.startsWith(`${outerName(s)}: `));
  const outerWas = outer(before, old);
  differs(
    "What stands outside",
    outerWas.filter((r) => !goes(r)).join("\n"),
    outer(after, rest).join("\n"),
  );
  differs(
    "What went along",
    outerWas.filter(goes).map(bare).join("\n"),
    outer(part, own).map(bare).join("\n"),
  );
  // The names from elsewhere.
  const brought = broughtBy(before, plan.from);
  const [player, module] = [plan.from, plan.to].map((file) => file.replace(/\.ts$/, ""));
  for (const [tree, file] of [
    [after, plan.from],
    [part, plan.to],
  ]) {
    for (const [as, from] of broughtBy(tree, file)) {
      if (from.from === player && !from.type) fail(`${plan.to} takes a value of ${plan.from}`);
      const isPart = !isAlone && as === "Part" && from.from === "play/part";
      const isOurs = from.from === module || from.from === player || isPart;
      if (from.from === module && from.name !== as) fail(`${from.name} is called ${as}`);
      if (!isOurs)
        differs(`Where ${as} comes from`, JSON.stringify(brought.get(as)), JSON.stringify(from));
    }
  }
  // And every name that one of them uses is made in there or imported, and what they take from each other is exported there.
  const known = new Set([...brought.keys(), ...before.statements.flatMap(outerNames)]);
  for (const [tree, file, other] of [
    [after, plan.from, part],
    [part, plan.to, after],
  ]) {
    const taken = broughtBy(tree, file);
    const own = new Set([...taken.keys(), ...tree.statements.flatMap(outerNames)]);
    for (const name of meantIn(tree.text)) {
      if (known.has(name) && !own.has(name)) fail(`${file} needs ${name}, and does not import it`);
    }
    for (const [name, { from }] of taken) {
      if (from !== (other === part ? module : player)) continue;
      const made = other.statements.find((s) => outerNames(s).includes(name));
      if (!made || !isExported(made)) fail(`${file} takes ${name}, and it is not exported`);
    }
  }
  const seen = opened.length > 0 ? ` Visible now: ${opened.join(", ")}.` : "";
  return `The same: ${went.length} members of ${plan.of} are in ${plan.to} now, ${stayed.length} stayed, and ${lines.length} hand something on.${seen}`;
}

// --- Who writes it from outside ---

/**
 * Every place where a file could write one of these names on somebody, or put something else in its place: `me.wild = true`,
 * `me["wild"] = true`, `Object.assign(me, { wild: true })`, `vi.spyOn(me, "hurt")`, a cast, and a class on top that has one of its own.
 * Only by the name: whose it is it does not know, so somebody has to look. Types see none of these when there is a cast in between.
 */
export function writesIn(tree, names) {
  const { text } = tree;
  const found = [];
  /** `on`: whose name it is, as it stands in the code. */
  const adds = (node, name, on) => {
    if (!names.includes(name)) return;
    const line = tree.getLineAndCharacterOfPosition(node.getStart()).line;
    found.push({ name, line: line + 1, text: text.split("\n")[line].trim(), on });
  };
  const nameIn = (n) => {
    if (ts.isPropertyAccessExpression(n)) return n.name.text;
    if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression)) {
      return n.argumentExpression.text;
    }
    return undefined;
  };
  /** What is on the left: also in `[a.x, b.y] = …`, `({ x: a.x } = …)` and through a cast. */
  const written = (n) => {
    if (nameIn(n)) adds(n, nameIn(n), n.expression);
    else if (ts.isPropertyAssignment(n)) written(n.initializer);
    else if (!ts.isIdentifier(n)) ts.forEachChild(n, written);
  };
  const visit = (n) => {
    if (ts.isBinaryExpression(n)) {
      const { kind } = n.operatorToken;
      if (kind >= SyntaxKind.FirstAssignment && kind <= SyntaxKind.LastAssignment) written(n.left);
    }
    if (ts.isPostfixUnaryExpression(n) || ts.isDeleteExpression(n))
      written(n.operand ?? n.expression);
    if (ts.isPrefixUnaryExpression(n) && /^(\+\+|--)/.test(n.getText())) written(n.operand);
    if (ts.isCallExpression(n)) {
      const called = n.expression.getText();
      if (
        /^(Object\.(assign|defineProperty|defineProperties)|Reflect\.\w+|vi\.spyOn)$/.test(called)
      ) {
        const [on, ...given] = n.arguments;
        const look = (a) => {
          if (ts.isStringLiteralLike(a)) adds(a, a.text, on);
          else if (ts.isObjectLiteralExpression(a)) {
            for (const p of a.properties) {
              if (ts.isSpreadAssignment(p)) look(p.expression);
              else adds(p, p.name.text, on);
            }
          } else ts.forEachChild(a, look);
        };
        given.forEach(look);
      }
    }
    if (ts.isClassLike(n) && n.heritageClauses) for (const m of n.members) adds(m, nameOf(m));
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return found;
}

/**
 * Why a plan may not run: somebody writes one of its names on a player in a way that would miss it after the move, or puts something else
 * in its place. TypeScript says whose name it is. What it cannot say, because of a cast, counts as that of a player.
 *
 * - A method or a getter that somebody replaces has to be in `through`: what moved calls it on the player then.
 * - A field that somebody writes has to be in `stays`, and not only to read.
 * - A member with `override` has to be in `stays`, or the class below gets its own again.
 * - What somebody only reads or calls through a cast has to be in `stays` too.
 * - `others: { "lit casino/pusher.test.ts": "that of a slot machine" }` in the plan says why the one in that file is not a player's.
 */
export function missedBy(plan, program) {
  const checker = program.getTypeChecker();
  const files = program.getSourceFiles().filter((f) => !f.fileName.includes("node_modules"));
  const from = files.find((f) => f.fileName.endsWith(`/${plan.from}`)) ?? fail(`No ${plan.from}`);
  const own = classIn(from, plan.of);
  const all = new Map(own.members.map((m) => [nameOf(m), m]));
  const { stays, through = [], others = {} } = plan;
  const hasReason = (name, file) => `${name} ${short(file)}` in others;

  // The class, what it promises to be, and every class on top of it.
  const family = new Set([plan.of]);
  const parents = (c) =>
    (c.heritageClauses ?? []).flatMap((h) =>
      h.types.map((t) => [t.expression.getText(), h.token === SyntaxKind.ExtendsKeyword]),
    );
  const classes = files.flatMap((f) => f.statements.filter(ts.isClassDeclaration));
  let above = [own];
  while (above.length > 0) {
    for (const c of above) {
      family.add(c.name.text);
      for (const [name, isBase] of parents(c)) if (!isBase) family.add(name);
    }
    const names = above.map((c) => c.name.text);
    above = classes.filter((c) =>
      parents(c).some(([name, isBase]) => isBase && names.includes(name)),
    );
  }
  const onTop = classes.filter((c) => family.has(c.name?.text) && c !== own);

  /** Whether that can be a player: one of the family, or something without a name of its own. */
  const canBePlayer = (on) => {
    const type = checker.getApparentType(checker.getTypeAtLocation(on));
    const parts = type.isUnionOrIntersection() ? type.types : [type];
    return parts.some((t) => {
      const made = t.symbol?.declarations ?? [];
      const named = made.filter((d) => ts.isClassLike(d) || ts.isInterfaceDeclaration(d));
      return named.length === 0 || named.some((d) => family.has(d.name?.text));
    });
  };

  const why = [];
  for (const name of plan.names) {
    const m = all.get(name);
    if (m?.modifiers?.some(isOverride) && !(name in stays)) {
      why.push(
        `${name} has an \`override\`, so it has to stay: ${plan.of} would get the one below again`,
      );
    }
  }
  const says = (name, fileName, line, text) => {
    const m = all.get(name);
    const isField = m && ts.isPropertyDeclaration(m);
    if (isField && typeof stays[name] === "string") return;
    if (!isField && through.includes(name)) return;
    const has = isField ? "a line in `stays` that writes it" : "to be in `through`";
    why.push(`${name} needs ${has}: ${short({ fileName })}:${line}  ${text}`);
  };
  for (const c of onTop) {
    const file = c.getSourceFile();
    for (const m of c.members) {
      if (!plan.names.includes(nameOf(m))) continue;
      const line = file.getLineAndCharacterOfPosition(m.getStart()).line;
      says(nameOf(m), file.fileName, line + 1, file.text.split("\n")[line].trim());
    }
  }
  for (const file of files) {
    for (const { name, line, text, on } of writesIn(file, plan.names)) {
      // The class writes its own names: the move changes those along.
      const isOwn = file === from && on && isThis(on);
      if (!on || isOwn || hasReason(name, file) || !canBePlayer(on)) continue;
      says(name, file.fileName, line, text);
    }
    // Who only reads or calls it through a cast gets nothing any more. Without a cast the types say so.
    const look = (n) => {
      if (ts.isPropertyAccessExpression(n) && plan.names.includes(n.name.text)) {
        const name = n.name.text;
        const made = checker.getTypeAtLocation(n.expression).symbol?.declarations ?? [];
        const isBare =
          made.some(ts.isTypeLiteralNode) && isCastOf(checker, n.expression, canBePlayer);
        if (isBare && !(name in stays) && !hasReason(name, file)) {
          const line = file.getLineAndCharacterOfPosition(n.getStart()).line;
          why.push(
            `${name} has to be in \`stays\`: ${short(file)}:${line + 1}  ${file.text.split("\n")[line].trim()}`,
          );
        }
      }
      ts.forEachChild(n, look);
    };
    look(file);
  }
  return [...new Set(why)];
}
const short = (file) => file.fileName.replace(/^.*\/src\//, "");
/** Whether that is a player with a cast, or a constant that was made of one. */
function isCastOf(checker, node, canBePlayer) {
  if (ts.isParenthesizedExpression(node)) return isCastOf(checker, node.expression, canBePlayer);
  if (ts.isAsExpression(node)) {
    let from = node.expression;
    while (ts.isAsExpression(from) || ts.isParenthesizedExpression(from)) from = from.expression;
    return canBePlayer(from);
  }
  const [made] = checker.getSymbolAtLocation(node)?.declarations ?? [];
  // What came in as a parameter with a type like that: nobody can say.
  if (made && ts.isParameter(made)) return true;
  return Boolean(
    made &&
      ts.isVariableDeclaration(made) &&
      made.initializer &&
      ts.isIdentifier(made.name) &&
      isCastOf(checker, made.initializer, canBePlayer),
  );
}
/** All of the game with its tests, as TypeScript reads it. */
function wholeGame() {
  const config = join(ROOT, "games/crime-or-die/tsconfig.json");
  const { fileNames, options } = ts.getParsedCommandLineOfConfigFile(
    config,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: ({ messageText }) => fail(String(messageText)),
    },
  );
  return ts.createProgram(fileNames, options);
}

// --- By hand ---

function main([name, flag, ref]) {
  const plan = PLANS[name] ?? fail(`Which one? There is: ${Object.keys(PLANS).join(", ")}`);
  const at = (file) => join(ROOT, SRC, file);
  const read = (file) => readFileSync(at(file), "utf8");
  if (flag === "--verify") {
    const show = ["show", `${ref ?? fail("Of which commit?")}:${SRC}/${plan.from}`];
    const was = execFileSync("git", show, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
    console.log(verify(was, read(plan.from), read(plan.to), plan));
    return;
  }
  if (flag === "--writes") {
    for (const file of readdirSync(join(ROOT, SRC), { recursive: true })) {
      if (!/\.tsx?$/.test(file) || file === plan.from) continue;
      for (const { name, line, text } of writesIn(treeOf(read(file)), plan.names)) {
        console.log(`${name.padEnd(14)} ${file}:${line}  ${text}`);
      }
    }
    return;
  }
  if (existsSync(at(plan.to))) fail(`${plan.to} is there already`);
  const why = missedBy(plan, wholeGame());
  if (why.length > 0) fail(`After the move this would do something else:\n  ${why.join("\n  ")}`);
  const { left, out } = moved(read(plan.from), plan);
  mkdirSync(dirname(at(plan.to)), { recursive: true });
  writeFileSync(at(plan.from), left);
  writeFileSync(at(plan.to), out);
  const { names, to } = plan;
  console.log(`${names.length} members to ${to}. Now the formatter on both, and then --verify.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
