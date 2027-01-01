// Moves a section of `play/world.ts` or `play/indoors.ts` out as a part of its own: `play/part.ts` in Crime or Die says what that is.
// Written in part K4 of the refactor, for climbing. Part H9 added what `Indoors` needs, and functions for a section without state. A
// next section is one more plan, in `part-plans-world.mjs` or `part-plans-indoors.mjs`: each has its own owner. Functions can come out of
// any class: those of `CityView` in `draw/view.ts` are in `part-plans-view.mjs`. There `me` is the view. Those of `Town` in `play/town.ts`
// are in `part-plans-town.mjs`, and they get the `town`. Those of `Mirror` in `room/mirror.ts` are in `part-plans-mirror.mjs`: the `page`.
// Those of `Patrol` in `play/patrol.ts` are in `part-plans-patrol.mjs`, and they get the `unit`. Those of `Police` in `play/police.ts` are in
// `part-plans-police.mjs`: the `police`. Those of `Fight` in `play/fight.ts` are in `part-plans-fight.mjs`: the `fight`.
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
//   at         In the place of which name they come, when that is not the first: a field can stand at the top of the class, far from the
//              section that it is of.
//   heads      What the lines in between say, when more than one section goes: `["Hotels"]` for `// --- Hotels ---`. They go along.
//   through    Of `stays`: what the code that moved goes on calling on the player. For what a test, a page or a class on top of this one
//              puts something else in the place of. Without this the section calls its own, and goes past that. The move stops when
//              somebody does that with a name that is not in here: see `missedBy`.
//   others     Why something that `missedBy` stops at is no harm, one line of code at a time:
//              `["lit", "casino/pusher.test.ts", "own.lit = 3;", "that of a slot machine"]`.
// For a part:
//   part       The name of its class.
//   field      The field of the class that makes it, `after` this other one, and `says`: what is said about it.
// For functions, that get `me` first:
//   as         "functions"
//   named      Another name for one of them, when its own is also that of a constant in there: `const sale = this.sale()`.
//   self       What the functions call it, when that is not `me`: "town". A part with a `base` has it as `this.town` then.
// For whoever may not know the class that it came from, because that would close a circle of types:
//   host       For functions, the type that they get in its place, `{ name: "ThisPage", from: "room/mirror/piece" }`: only what moved uses.
//   base       For a part, the class that it extends in the place of `Part`, also with `name` and `from`. That one says what its `self` is.
//
// Something hidden that stays, while what moved uses it, loses the word `private` or `protected`. So does what moves and keeps its line in
// the class. The proof names each of those, and what was hidden and is now there for the class to use. They go in the pull request.
//
//   node scripts/refactor/part-out.mjs <plan>                 moves it
//   node scripts/refactor/part-out.mjs <plan> --verify <ref>  checks that since that commit the code only moved, see "The proof"
//                                                             `--also <file>`, more than once: what else changed, and is read by hand
//   node scripts/refactor/part-out.mjs <plan> --writes        before the move: every place that may write one of its names, or replace it
//
// What this does not see, so types, tests, the scenes and whoever reviews it have to. None of it is in these classes today:
//   - `#private` names, and `delete me.wild` from outside
//   - two getters that only read, asked in another order
//   - a player that goes into something of another package, that looks at all that is in it
//   - what somebody works out from the text of the code: `me.jump.toString()`, or the name of a class
//   - a player under another name of which somebody takes the rest: `const { score, ...rest } = me`
//   - a player inside something else that goes in whole: `structuredClone({ a: this })`, `JSON.stringify([this])`, and one behind a cast
//     to `object`: `Object.values(this as object)`
//   - a helper that puts a record over a player, with a type that only has some of the names: `Pick<World, "hits">`. What looks like that
//     is nearly always a function that only reads them. `Partial<Record<keyof World, unknown>>` it does see
//   - what changed outside of `games/` and `packages/`: `--verify` does not stop at that
//
// After the move: the formatter on the two files, as a commit of its own. The lines in `MOVED` and `WITHOUT` in `scenes/shape.ts` are
// written by hand: the first for every field of the section, the second for its `me`.
//
// It reads the code as a tree. A member moves as its own piece of text, with the comment above it. In there `this.hero` becomes
// `this.me.hero`, and what moved along stays `this.above`. In the class that is left `this.above` becomes `this.climbs.above`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { PLANS as FIGHT } from "./part-plans-fight.mjs";
import { PLANS as INDOORS } from "./part-plans-indoors.mjs";
import { PLANS as MIRROR } from "./part-plans-mirror.mjs";
import { PLANS as NEARBY } from "./part-plans-nearby.mjs";
import { PLANS as PATROL } from "./part-plans-patrol.mjs";
import { PLANS as POLICE } from "./part-plans-police.mjs";
import { PLANS as SHOPS } from "./part-plans-shops.mjs";
import { PLANS as TOWN } from "./part-plans-town.mjs";
import { PLANS as TRAFFIC } from "./part-plans-traffic.mjs";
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
const PLANS = together(
  ...[WORLD, INDOORS, VIEW, TOWN, MIRROR, TRAFFIC, NEARBY, PATROL, POLICE],
  ...[SHOPS, FIGHT],
);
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
/** What the functions call whoever they get first, and a part whose it is. */
const selfOf = ({ self = "me" }) => self;
/** As which type the functions get that, and the file it comes from. */
const hostOf = ({ host, of, from }) => host ?? { name: of, from: from.replace(/\.ts$/, "") };
/** The class that a part extends. */
const baseOf = ({ base }) => base ?? { name: "Part", from: "play/part" };
const nameOf = (member) => member.name?.getText();
/** The line above a section, such as `// --- Climbing ---`. */
const isHead = (comment) => /^\/\/ --- .* ---$/.test(comment);
/** The name of a constant, a function, a type or a class outside of a class. */
const outerName = (s) =>
  ts.isVariableStatement(s) ? s.declarationList.declarations[0].name.getText() : s.name?.text;

/** Every name that it makes there: `const [WALK, RUN] = [4, 7]` makes two. */
function outerNames(s) {
  if (!ts.isVariableStatement(s)) return s.name ? [s.name.text] : [];
  return s.declarationList.declarations.flatMap((d) => namesOf(d.name));
}
/** Every name in what is taken apart: `{ x, at: [a, b] }` makes `x`, `a` and `b`. Of one name only that. */
function namesOf(name) {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((e) => (ts.isBindingElement(e) ? namesOf(e.name) : []));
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

// --- What cannot move ---
//
// Each of these would give code that runs, and that does something else. The move and the proof both ask them.

const some = (node, is) =>
  is(node) || (ts.forEachChild(node, (n) => some(n, is) || undefined) ?? false);
const isSuper = (n) => n.kind === SyntaxKind.SuperKeyword;
/** A function, a method in `{ … }` or a class: a `this` in there is another one. Not an arrow. */
const isScope = (n) =>
  ts.isFunctionExpression(n) ||
  ts.isFunctionDeclaration(n) ||
  ts.isClassLike(n) ||
  (ts.isObjectLiteralExpression(n.parent) && (ts.isMethodDeclaration(n) || ts.isAccessor(n)));
const hasOwnThis = (n) => isScope(n) && some(n, isThis);
const isAsync = (m) => m.modifiers?.some(({ kind }) => kind === SyntaxKind.AsyncKeyword) ?? false;
const isStatic = ({ kind }) => kind === SyntaxKind.StaticKeyword;
/** `this`, also when it stands in a cast or between brackets. */
function isPlayer(n) {
  if (isThis(n)) return true;
  const isAround =
    ts.isAsExpression(n) || ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n);
  return (isAround || ts.isSatisfiesExpression(n)) && isPlayer(n.expression);
}
/**
 * Whether a value is the same whenever it is worked out, because it asks nobody: a number, a text, an empty container, a function that
 * runs later, and lists and objects of those. Everything else may be another one at another moment, `settings.next` too.
 */
function isStill(n) {
  const { NullKeyword, TrueKeyword, FalseKeyword } = SyntaxKind;
  if ([NullKeyword, TrueKeyword, FalseKeyword].includes(n.kind)) return true;
  if (ts.isStringLiteralLike(n) || ts.isNumericLiteral(n) || ts.isBigIntLiteral(n)) return true;
  if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return true;
  if (ts.isIdentifier(n)) return n.text === "undefined";
  if (ts.isPropertyAccessExpression(n)) return /^Number\.[A-Z_]+$/.test(n.getText());
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n)) return isStill(n.expression);
  if (ts.isPrefixUnaryExpression(n)) return isStill(n.operand);
  if (ts.isArrayLiteralExpression(n)) return n.elements.every(isStill);
  if (ts.isObjectLiteralExpression(n)) {
    return n.properties.every(
      (p) =>
        ts.isPropertyAssignment(p) && !ts.isComputedPropertyName(p.name) && isStill(p.initializer),
    );
  }
  // A new list with nothing in it.
  const isList = ts.isNewExpression(n) && /^(Weak)?(Map|Set)$/.test(n.expression.getText());
  return isList && (n.arguments?.length ?? 0) === 0;
}
/** Whether what somebody takes when nothing is given can be another thing the second time. A constant of the file cannot. */
const canDiffer = (n) =>
  some(n, (c) => ts.isCallExpression(c) || ts.isNewExpression(c) || isThis(c)) ||
  some(n, ts.isTaggedTemplateExpression);

/** Stops a plan that would change what the game does. `own`: the class before the move. */
function mayMove(plan, own) {
  const { names, stays, through = [] } = plan;
  const isMoved = new Set(names);
  const byName = (name) => own.members.filter((m) => nameOf(m) === name);
  const isMethod = (name) => byName(name).some(ts.isMethodDeclaration);
  for (const name of Object.keys(stays)) if (!isMoved.has(name)) fail(`${name} does not move`);
  for (const name of through) if (!(name in stays)) fail(`${name} has to stay to go through it`);

  for (const name of names) {
    const [m, more] = byName(name);
    if (!m) fail(`${plan.of} has no ${name}`);
    if (more || ts.isSetAccessor(m)) fail(`${name} is there twice, or is only written`);
    if (m.modifiers?.some(isStatic)) fail(`${name} is of the class, and not of a player`);
    if (!ts.isPropertyDeclaration(m) && !m.body) fail(`${name} has no body`);
    if (some(m, isSuper)) fail(`${name} has a \`super\`: outside it is another`);
    if (some(m, hasOwnThis)) fail(`${name} has a \`this\` of its own in there`);
    if (some(m, ts.isThisTypeNode)) fail(`${name} has \`this\` as a type: outside it is another`);
    if (some(m, (n) => ts.isIdentifier(n) && n.text === "arguments" && isMeant(n))) {
      fail(`${name} counts its \`arguments\``);
    }
    if (m.modifiers?.some(isOverride) && !(name in stays)) {
      fail(
        `${name} has an \`override\`, so it has to stay: ${plan.of} would get the one below again`,
      );
    }
    if (!(name in stays) || ts.isPropertyDeclaration(m)) continue;
    // The line that hands it on has the same head, and runs first.
    if (isAsync(m) || m.asteriskToken)
      fail(`${name} gives something later: that cannot be handed on`);
    for (const p of m.parameters) {
      if (p.initializer && canDiffer(p.initializer)) {
        fail(`${name} works out what it takes: that would be done twice`);
      }
    }
  }

  // How something of the player is asked for, in what moves and in what stays.
  for (const m of own.members) {
    const goes = isMoved.has(nameOf(m));
    const says = (n) =>
      `${nameOf(m) ?? "The constructor"} has ${n.getText().replace(/\s+/g, " ").slice(0, 60)}`;
    /** Whether that name is at another place than before for the code of `m`. */
    const isElsewhere = (name) => {
      if (!isMoved.has(name) || through.includes(name)) return false;
      return goes || !isFunctions(plan) || !(name in stays);
    };
    const visit = (n) => {
      if (hasOwnThis(n)) return;
      if (ts.isPropertyAccessExpression(n) && isPlayer(n.expression)) {
        const name = n.name.text;
        const isCast = !isThis(n.expression);
        if (isMoved.has(name) && isCast) fail(`${says(n)}: a cast on something that moves`);
        const isCalled = ts.isCallExpression(n.parent) && n.parent.expression === n;
        // Such as `this.land.bind(this)`: it would get the wrong \`this\`.
        if (isElsewhere(name) && isMethod(name) && !isCalled) {
          fail(`${says(n.parent)}: ${name} is not only called`);
        }
      }
      if (ts.isElementAccessExpression(n) && isPlayer(n.expression)) {
        const name = ts.isStringLiteralLike(n.argumentExpression) && n.argumentExpression.text;
        if (name === false || isMoved.has(name)) fail(`${says(n)}: nobody can say where that is`);
      }
      if (ts.isSpreadAssignment(n) && isPlayer(n.expression)) {
        fail(`${says(n)}: a copy of the player has less in it`);
      }
      if (ts.isVariableDeclaration(n) && n.initializer && isPlayer(n.initializer)) {
        const taken = new Set();
        for (const e of ts.isObjectBindingPattern(n.name) ? n.name.elements : []) {
          const name = (e.propertyName ?? e.name).getText();
          // A getter would be asked in another order: both lines are read as one, sorted.
          if (taken.has(name)) fail(`${says(n)}: ${name} is taken twice`);
          taken.add(name);
          if (e.dotDotDotToken) fail(`${says(n)}: the rest of the player is less`);
          if (isElsewhere(name) && isMethod(name)) fail(`${says(n)}: ${name} is not only called`);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(m);
  }

  if (isFunctions(plan)) {
    for (const name of names) {
      if (byName(name).some(ts.isPropertyDeclaration)) fail(`${name} is state: that needs a part`);
    }
    return;
  }
  // A part is made where its field stands, and with it all its fields get their first value.
  const all = own.members.map(nameOf);
  const made = all.indexOf(plan.after);
  if (made < 0) fail(`${plan.of} has no ${plan.after}`);
  for (const [k, m] of own.members.entries()) {
    if (!ts.isPropertyDeclaration(m) || !m.initializer) continue;
    const between = all.slice(made + 1, k);
    if (isMoved.has(nameOf(m))) {
      const isThere = made < k && between.every((name) => isMoved.has(name));
      if (!isStill(m.initializer) && !isThere) {
        fail(`${nameOf(m)} works out its first value: then \`after\` has to be right above it`);
      }
    } else if (k <= made && asksAtOnce(m.initializer, isMoved)) {
      fail(`${nameOf(m)} asks for something that moves, before the part is there`);
    }
  }
}
/** Whether a first value looks at one of these. */
function asksAtOnce(n, names) {
  if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return false;
  if (ts.isPropertyAccessExpression(n) && isThis(n.expression)) return names.has(n.name.text);
  return ts.forEachChild(n, (c) => asksAtOnce(c, names) || undefined) ?? false;
}

// --- The move ---

/** What has to change inside a node, when `homeOf` says where something of `this` is now. `bare`: what `this` by itself becomes. */
function rehomed(node, homeOf, bare) {
  const edits = [];
  const visit = (n) => {
    // In something that stays: what is in there is not the player.
    if (hasOwnThis(n)) return;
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
    ts.forEachChild(n, visit);
  };
  visit(node);
  return edits;
}

/**
 * The same for functions. `this.sale()` becomes `sale(me)` for each name that `isDirect`, and `this.car` becomes `me.car`. `self`: what
 * the player is called here, `me` in a function and `this` in the class that is left.
 */
function calledDirectly(node, all, plan, isDirect, self) {
  const edits = [];
  const calls = new Set();
  const visit = (n) => {
    if (hasOwnThis(n)) return;
    if (ts.isPropertyAccessExpression(n) && isThis(n.expression) && isDirect(n.name.text)) {
      const name = n.name.text;
      const now = calledNow(plan, name);
      calls.add(now);
      if (ts.isGetAccessor(all.get(name))) {
        edits.push([n.getStart(), n.end, `${now}(${self})`]);
        return;
      }
      // `mayMove` made sure that it is a call.
      const { parent } = n;
      if (parent.questionDotToken) fail(`${name} is always there: ${parent.getText()}`);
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
  const start = m.getFullStart();
  const self = selfOf(plan);
  const inside = calledDirectly(m, all, plan, isDirect, self);
  const isMore = m.parameters.length > 0;
  inside.push([
    ...[m.getStart(), m.name.end],
    `${isSeen ? "export " : ""}${isAsync(m) ? "async " : ""}function${m.asteriskToken ? "*" : ""} ${calledNow(plan, name)}`,
  ]);
  const { name: host } = hostOf(plan);
  inside.push([m.parameters.pos, m.parameters.pos, `${self}: ${host}${isMore ? ", " : ""}`]);
  const at = inside.map(([from, to, by]) => [from - start, to - start, by]);
  return edited(text.slice(start, m.end), at);
}
/** `const { hero, leapt } = this`: one line for each place where those are now. */
function taken(declaration, homeOf) {
  const homes = new Map();
  for (const e of declaration.name.elements) {
    // `mayMove` stops at the rest of the player.
    if (e.initializer) fail(`Cannot split ${declaration.getText()}`);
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
 * `const unit` of a function is not the `unit` of an import, so TypeScript says which one it is. `values`: those that are more than a type.
 */
function usesIn(text) {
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
  const [all, values] = [new Set(), new Set()];
  const visit = (n) => {
    if (ts.isIdentifier(n) && isMeant(n)) {
      const made = ts.isShorthandPropertyAssignment(n.parent)
        ? checker.getShorthandAssignmentValueSymbol(n.parent)
        : checker.getSymbolAtLocation(n);
      const isInside = made?.declarations?.some((d) => !isAtTop(d));
      if (!isInside) all.add(n.text);
      if (!isInside && !isForType(n)) values.add(n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return { all, values };
}
const meantIn = (text) => usesIn(text).all;
/** Whether a name stands there only as a type: `one: Unit`, `typeof UP`, `implements Guest`. What a class extends has to be there. */
function isForType(name) {
  let at = name;
  while (at && !ts.isTypeNode(at)) at = at.parent;
  if (!at) return false;
  const { parent: clause } = at;
  const isExtended = ts.isExpressionWithTypeArguments(at) && ts.isClassLike(clause.parent);
  return !(isExtended && clause.token === SyntaxKind.ExtendsKeyword);
}
/**
 * What a file brings, as it uses that now: with `type` for a name that it only uses as one. Biome wants that (`useImportType`), and
 * `Inside` is a value for who makes one, and no more than a type for a part of that.
 */
const asUsed = (brought, { all, values }) =>
  [...brought].map(([as, from]) => {
    const isOnlyType = all.has(as) && !values.has(as);
    return [as, isOnlyType ? { ...from, type: true } : from];
  });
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
    const named = clause?.namedBindings;
    const isUsual = named && ts.isNamedImports(named) && named.elements.length > 0 && !clause.name;
    if (!isUsual || s.attributes) fail(`An import of another kind: ${s.getText()}`);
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
  /** Names that mean something else in this line: those that are not there any more, and those that the plan gives instead. */
  const others = new Set();
  const given = member.parameters.map((p, k) => {
    if (p.dotDotDotToken) fail(`${name} takes any number: that cannot be handed on`);
    if (ts.isIdentifier(p.name) && !takes) return p.name.text;
    if (!takes) fail(`${name} takes something apart: give it a name with \`takes\``);
    if (p.name.getText() !== takes[k])
      for (const n of [...namesOf(p.name), takes[k]]) others.add(n);
    renamed.push([p.name.getStart() - start, p.name.end - start, takes[k]]);
    return takes[k];
  });
  // What is taken when nothing is given: `{ gun = OFFICER }: Shot = {}`. The first of those goes with what is taken apart, so it is only in
  // the function. The second is in both, and this line works it out first: that is the same, because `mayMove` stops at one that can differ.
  for (const { initializer } of member.parameters) {
    if (
      initializer &&
      some(initializer, (n) => ts.isIdentifier(n) && isMeant(n) && others.has(n.text))
    )
      fail(`${name} works out ${initializer.getText()} from what has another name in the class`);
  }
  const signature = edited(text.slice(start, member.body.getStart()), renamed).trim();
  const to = isFunctions(plan)
    ? `${calledNow(plan, name)}(${["this", ...given].join(", ")})`
    : `this.${field}.${ts.isGetAccessor(member) ? name : `${name}(${given.join(", ")})`}`;
  return `  ${signature} {\n    return ${to};\n  }`;
}

/** `Part` alone is one of `World`. */
const partOf = ({ of, base }) => base?.name ?? (of === "World" ? "Part" : `Part<${of}>`);
/**
 * The names of the functions may not be there yet, in the old file or among what it imports. Nor what they call whoever they get: the
 * proof would take one for the other.
 */
function nameIsFree(tree, plan) {
  const all = new Set([
    ...broughtBy(tree, plan.from).keys(),
    ...tree.statements.flatMap(outerNames),
  ]);
  const self = selfOf(plan);
  if (all.has(self) || plan.names.some((n) => calledNow(plan, n) === self)) {
    fail(`There is a ${self} already: call it something else with \`self\``);
  }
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

/** Which of the names makes room for the lines that hand on: the first, or the one that the plan says. */
function placeOf({ names, at }) {
  if (at === undefined) return 0;
  const place = names.indexOf(at);
  return place < 0 ? fail(`${at} does not move, so nothing can stand in its place`) : place;
}
/**
 * What stays of the section whose heading makes room for that of the plan: it stands below the new one then. Whoever moves it puts a
 * heading above that by hand, in a commit of its own.
 */
export function leftBelow(text, { of, names, at = names[0] }) {
  const { members } = classIn(treeOf(text), of);
  const from = members.findIndex((m) => nameOf(m) === at);
  const head = headsOf(members[from]).at(-1);
  if (!head) return undefined;
  const next = members.findIndex((m, k) => k > from && headsOf(m).length > 0);
  const own = members.slice(from, next < 0 ? undefined : next).map(nameOf);
  const stays = [...new Set(own)].filter((name) => !names.includes(name));
  if (stays.length === 0) return undefined;
  return `Of "${head}" this stays, and stands below the new heading: ${stays.join(", ")}`;
}
/** Both files after the move. */
export function moved(text, plan) {
  const { names, field, part, outside, stays, through = [], heads = [] } = plan;
  const tree = treeOf(text);
  const own = classIn(tree, plan.of);
  mayMove(plan, own);
  const all = new Map(own.members.map((m) => [nameOf(m), m]));
  const goes = names.map((name) => all.get(name));
  const isMoved = new Set(names);
  const isAlone = isFunctions(plan);
  if (isAlone) nameIsFree(tree, plan);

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
  const place = placeOf(plan);
  const lost = heads.filter(
    (head) => !goes.some((m, k) => k !== place && headsOf(m).includes(head)),
  );
  if (lost.length > 0) fail(`Nothing that moves has this above it: ${lost.join(", ")}`);
  for (const [k, m] of goes.entries()) {
    // That of the one in this place makes room for the new one. Another one would be lost, and what stays below it with it.
    if (k !== place && headsOf(m).some((head) => !heads.includes(head))) {
      fail(`${nameOf(m)} is the first of a section of its own`);
    }
    edits.push([m.getFullStart(), m.end, k === place ? `\n\n${leaves.join("\n")}` : ""]);
  }
  if (!isAlone) {
    if (all.has(field)) fail(`${plan.of} has a ${field} already`);
    const last = all.get(plan.after);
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
  const owner = `this.${selfOf(plan)}`;
  const homePart = (name) => (goesDirect(name) ? "this" : owner);
  const isSeen = (m) => calledFromLeft.has(nameOf(m)) || nameOf(m) in stays;
  // Only the head that made room is gone: the new file has a comment at its top.
  const withoutHead = (piece, k) =>
    k === place ? piece.replace(/^\s*\/\/ --- .* ---\n/, "") : piece;
  const body = goes.map((m, k) => {
    if (isAlone) return withoutHead(functionOf(m, all, plan, goesDirect, isSeen(m)), k);
    const start = m.getFullStart();
    const inside = rehomed(m, homePart, owner);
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
  if (!isAlone) forPart.set(baseOf(plan).name, { ...baseOf(plan), type: false });
  // Only its type: the class makes the part, so its value would be a circle.
  forPart.set(hostOf(plan).name, { ...hostOf(plan), type: true });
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
    new Map(asUsed(forPart, usesIn(code))),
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
  const nowLeft = new Map(asUsed(forLeft, usesIn(left)));
  const imports = importsFor([...forLeft.keys()], nowLeft, plan.from).join("\n");
  const [from, to] = [lines[0].getStart(), lines.at(-1).end];
  return {
    left: edited(left, [[from, to, imports]]),
    out: `${plan.about}\n${top.join("\n")}\n\n${code}`,
  };
}

// --- The proof ---
//
// Four things, one after the other:
//
// 1. Nothing goes that cannot: the list above once more.
// 2. Both files are read as rows of words, comments too. `this.me` and `this.climbs` are read as `this`, and so are the `me` of a function
//    and `sale(me)`. Then every member of the class and everything outside of it has to be there once, with the same words as before.
//    What is new in the class is the field and the lines that hand something on, exactly as the plan makes them.
// 3. Every name comes from the same file as before, and is exported there.
// 4. The move is made again, and has to give this very code. That alone would say nothing about the move itself. The others do.
//
// By hand it also asks `missedBy`, with the class as it was: whether somebody writes or replaces a name in a way that misses it now.

/**
 * The words of a piece of code in a row. `homes`: what `this.me` or `this.climbs` is read as `this` for. `isPart`: it is of a part, so a
 * `this` in there is not the player. `calls`: how a function is read as the member that it was, see `callsOf`.
 */
function wordsOf(node, { homes = [], isPart = false, calls } = {}) {
  const text = node.getSourceFile().text;
  const words = [];
  const says = (comments) => {
    for (const { pos, end } of comments ?? []) {
      const said = text.slice(pos, end);
      if (!isHead(said)) words.push(said.replace(/\s+/g, " "));
    }
  };
  /** These words in the place of a node, with the comments around it. */
  const instead = (n, ...by) => {
    says(ts.getLeadingCommentRanges(text, n.getFullStart()));
    words.push(...by);
    says(ts.getTrailingCommentRanges(text, n.end));
  };
  // A comment with two stars is a node too. Those are read as comments, before the word that comes after them.
  const { FirstJSDocNode, LastJSDocNode } = SyntaxKind;
  const visit = (n) => {
    if (n.kind >= FirstJSDocNode && n.kind <= LastJSDocNode) return;
    if (ts.isPropertyAccessExpression(n) && isThis(n.expression) && homes.includes(n.name.text)) {
      instead(n, "this");
      return;
    }
    if (isThis(n) && isPart) {
      const { parent } = n;
      const isTaken = ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name);
      // `this` alone is the player. In a part it may not be the part.
      if (!isTaken && !(ts.isPropertyAccessExpression(parent) && parent.expression === n)) {
        fail(`A part gives itself away: ${parent.getText()}`);
      }
    }
    if (calls && ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
      const [who, ...given] = n.arguments;
      const was = calls.names.get(n.expression.text);
      if (was && who && calls.isSelf(who)) {
        if (was.isGetter && given.length > 0) fail(`${n.getText()} takes something`);
        instead(n.expression, "this", ".", was.name);
        if (was.isGetter) return;
        words.push("(");
        for (const [k, arg] of given.entries()) {
          if (k > 0) words.push(",");
          visit(arg);
        }
        words.push(")");
        says(ts.getTrailingCommentRanges(text, n.end));
        return;
      }
    }
    if (calls && ts.isIdentifier(n) && calls.isSelf(n) && isMeant(n)) {
      instead(n, "this");
      return;
    }
    if (n === node && calls && ts.isFunctionDeclaration(n)) {
      asMember(n);
      return;
    }
    if (n.getChildCount() > 0) {
      for (const c of n.getChildren()) visit(c);
      return;
    }
    if (n.end > n.getStart()) instead(n, n.getText());
  };
  /** The head of a function as that of the member it was, and then all that is in it. */
  const asMember = (f) => {
    const was = calls.names.get(f.name.text);
    const [me, ...given] = f.parameters;
    if (me?.getText() !== `${calls.self}: ${calls.of}`)
      fail(`${f.name.text} does not begin with the player`);
    says(ts.getLeadingCommentRanges(text, f.getFullStart()));
    if (isAsync(f)) words.push("async");
    if (f.asteriskToken) words.push("*");
    if (was.isGetter) words.push("get");
    words.push(was.name);
    const after = f.getChildren();
    for (const c of after.slice(after.indexOf(f.name) + 1)) {
      if (c.kind !== SyntaxKind.SyntaxList || c.getStart() !== me.getStart()) visit(c);
      else {
        for (const [k, p] of given.entries()) {
          if (k > 0) words.push(",");
          visit(p);
        }
      }
    }
  };
  visit(node);
  // The formatter puts a comma at the end of a list when it is on more than one line.
  return settled(
    words.filter((w, k) => w !== "," || !/^[)\]}]$/.test(words[k + 1] ?? "")).join(" "),
  );
}
/** How functions are read as members: `sale(me, 3)` as `this.sale(3)`, and in a function `me` as `this`. */
function callsOf(plan, all, isSelf) {
  const names = plan.names.map((name) => [
    calledNow(plan, name),
    { name, isGetter: ts.isGetAccessor(all.get(name)) },
  ]);
  return { of: hostOf(plan).name, self: selfOf(plan), names: new Map(names), isSelf };
}
/** Two lines that take something out of `this` are the same as one, in any order: nothing runs in between. */
function settled(row) {
  const takes = /(?:const \{ [^{}]* \} = this ; ?)+/g;
  return row.replace(takes, (all) => {
    const names = [...all.matchAll(/const \{ ([^{}]*) \}/g)].flatMap(([, list]) =>
      list.trim().split(" , "),
    );
    return `const { ${names.sort().join(" , ")} } = this ; `;
  });
}
const withoutHiding = (row) =>
  row.replace(/^((?:\/\*.*?\*\/ )*)(?:private |protected )?(?:override )?/, "$1");

/**
 * A piece of code as a tree: what kind of thing each part is, with the text of its words and the comments. So `return` with its value on
 * the next line is another tree, and the list `[,]` is not an empty one. Only where it stands on the page does not count, and the comma
 * that the formatter puts behind the last one of a list.
 */
function shapeOf(node) {
  const { text } = node.getSourceFile();
  const { FirstJSDocNode, LastJSDocNode, SyntaxList, CommaToken } = SyntaxKind;
  const said = (comments) =>
    (comments ?? []).map((c) => text.slice(c.pos, c.end).replace(/\s+/g, " ")).join(" ");
  const around = (n) => [
    said(ts.getLeadingCommentRanges(text, n.getFullStart())),
    said(ts.getTrailingCommentRanges(text, n.end)),
  ];
  const visit = (n) => {
    const inside = n
      .getChildren()
      .filter(({ kind }) => kind < FirstJSDocNode || kind > LastJSDocNode);
    if (inside.length === 0) {
      const [above, behind] = n.end > n.getStart() ? around(n) : ["", ""];
      return `${above}<${n.kind} ${JSON.stringify(n.getText())}>${behind}`;
    }
    const last = inside.at(-1);
    // A place that is left open, as in `[,]`, is something of its own before the comma. So that list is not an empty one.
    const isLoose = n.kind === SyntaxList && last.kind === CommaToken;
    const kept = isLoose ? inside.slice(0, -1) : inside;
    return `(${n.kind} ${kept.map(visit).join("")}${isLoose ? around(last).join("") : ""})`;
  };
  return visit(node);
}
/**
 * What a file imports: every module, every name out of it, and whether it is only a type. **Their order does not count,** because the
 * formatter sorts them, and nobody can see it: no file does something when it loads (the guard, "Files changed on load") and there is no
 * circle of values. That a module is loaded at all does count, also when nothing is taken out of it.
 */
function importsOf(tree, file) {
  const names = [...broughtBy(tree, file)].map((one) => JSON.stringify(one));
  const modules = tree.statements.filter(ts.isImportDeclaration).map((s) => {
    const isOnlyTypes = s.importClause?.phaseModifier === SyntaxKind.TypeKeyword;
    return `${isOnlyTypes ? "types of" : "loads"} ${s.moduleSpecifier.text} ${s.attributes?.getText() ?? ""}`;
  });
  return [...new Set([...modules, ...names])].sort();
}
/** A whole file: the comment at its top, its imports, and the tree of every statement. */
function wholeOf(text, file) {
  const tree = treeOf(text);
  const top = (ts.getLeadingCommentRanges(text, 0) ?? []).map((c) => text.slice(c.pos, c.end));
  const rest = tree.statements.filter((s) => !ts.isImportDeclaration(s));
  return [...top, ...importsOf(tree, file), ...rest.map(shapeOf)].join("\n");
}

export function verify(was, left, out, plan) {
  const [before, after, part] = [was, left, out].map(treeOf);
  const [old, rest] = [classIn(before, plan.of), classIn(after, plan.of)];
  mayMove(plan, old);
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
  const listOf = (c, how) => c.members.map((m) => [nameOf(m), wordsOf(m, how)]);
  // Members that stayed, in their order, and those that moved, in theirs.
  const stayed = listOf(old).filter(([name]) => !isMoved.has(name));
  const isNew = ([name]) => (!isAlone && name === plan.field) || isMoved.has(name);
  const inClass = isAlone ? { calls: callsOf(plan, all, isThis) } : { homes: [plan.field] };
  const kept = listOf(rest, inClass).filter((m) => !isNew(m));
  differs("The list of members", stayed.map(([n]) => n).join(" "), kept.map(([n]) => n).join(" "));
  const opened = openedBy(plan, all);
  for (const [k, [name, words]] of stayed.entries()) {
    // Only the word that hides it is gone, and only when something that moved uses it.
    const now = /^((?:\/\*.*?\*\/ )*)(?:private|protected) /;
    differs(name, opened.includes(name) ? words.replace(now, "$1") : words, kept[k][1]);
  }
  const went = listOf(old).filter(([name]) => isMoved.has(name));
  const oldName = new Map(plan.names.map((name) => [calledNow(plan, name), name]));
  const functions = part.statements.filter((s) => isAlone && oldName.has(s.name?.text));
  const isSelf = (n) => ts.isIdentifier(n) && n.text === selfOf(plan);
  const calls = isAlone && callsOf(plan, all, isSelf);
  const there = isAlone
    ? functions.map((s) => [oldName.get(s.name.text), wordsOf(s, { calls })])
    : listOf(own, { homes: [selfOf(plan)], isPart: true });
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
    if (k === placeOf(plan)) continue;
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
    listOf(c)
      .filter(isNew)
      .map(([, words]) => words)
      .join("\n");
  differs("What is new in the class", fresh(made), fresh(rest));
  // Outside of the classes.
  const outer = (tree, not) =>
    tree.statements
      .filter((s) => !ts.isImportDeclaration(s) && s !== not && !functions.includes(s))
      .map((s) => `${outerName(s) ?? ""}: ${wordsOf(s)}`);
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
    // A name can be only a type here, that was a value where all of it was in one file. The other way round stops it.
    const was = new Map(asUsed(brought, usesIn(tree.text)));
    for (const [as, from] of broughtBy(tree, file)) {
      if (from.from === player && !from.type) fail(`${plan.to} takes a value of ${plan.from}`);
      const isThat = (one) => as === one.name && from.name === as && from.from === one.from;
      const isPart = !isAlone && isThat(baseOf(plan));
      const isHost = isAlone && file === plan.to && isThat(hostOf(plan));
      const isOurs = from.from === module || from.from === player || isPart || isHost;
      if (isHost && !from.type) fail(`${plan.to} takes a value of ${from.from}`);
      if (from.from === module && from.name !== as) fail(`${from.name} is called ${as}`);
      if (!isOurs)
        differs(
          `Where ${as} comes from`,
          JSON.stringify(was.get(as) ?? "nowhere"),
          JSON.stringify(from),
        );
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
  // And the move once more: it has to give this very code, but for the formatter. So nothing was done by hand, and what the plan wants to
  // go `through` the player does.
  const again = moved(was, plan);
  differs("Moved again, the old file", wholeOf(again.left, plan.from), wholeOf(left, plan.from));
  differs("Moved again, the new file", wholeOf(again.out, plan.to), wholeOf(out, plan.to));
  // Whoever was hidden and is not any more. Anybody can call those now, `town.dice()` too, and that shifts the row of dice for all.
  const wasHidden = plan.names.filter((name) => all.get(name).modifiers?.some(isHiding));
  const visible = [...opened, ...wasHidden.filter((name) => name in plan.stays)].sort();
  const isOpenThere = (m) => (isAlone ? isExported(m) : !m.modifiers?.some(isHiding));
  const taking = wasHidden.filter(
    (name) => !(name in plan.stays) && isOpenThere(membersNow[plan.names.indexOf(name)]),
  );
  const seen = [
    visible.length > 0 ? ` Visible now: ${visible.join(", ")}.` : "",
    taking.length > 0 ? ` For the class to use: ${taking.join(", ")}.` : "",
  ].join("");
  return `The same: ${went.length} members of ${plan.of} are in ${plan.to} now, ${stayed.length} stayed, and ${lines.length} hand something on.${seen}`;
}

// --- Who writes it from outside ---

/**
 * Every place where a file could write one of these names on somebody, or put something else in its place: `me.wild = true`,
 * `me["wild"] = true`, `Object.assign(me, { wild: true })`, `vi.spyOn(me, "hurt")`, a cast, and a class on top that has one of its own.
 * Only by the name: whose it is it does not know, so somebody has to look. Types see none of these when there is a cast in between.
 *
 * - `name` is null when the code does not say it: `me[key] = 1`, `Object.assign(me, all)`. `given`: what the names are in then.
 * - `how`: it is written, something else is put in its place, somebody makes another one of it (`Object.create(me)`), or a function gets
 *   both the name and `on`: what it does with them it does not know.
 * - `on`: whose name it is, as it stands in the code.
 */
export function writesIn(tree, names) {
  const { text } = tree;
  const found = [];
  const adds = (node, name, on, how = "write", given = undefined) => {
    if (name !== null && !names.includes(name)) return;
    const line = tree.getLineAndCharacterOfPosition(node.getStart()).line;
    // `me.wild = 1` itself, and not a name in something that is given to a function.
    const isPlain = ts.isPropertyAccessExpression(node);
    const said = text.split("\n")[line].trim();
    const at = node.getStart();
    found.push({ name, how, at, line: line + 1, text: said, on, given, isPlain });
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
    else if (ts.isElementAccessExpression(n)) {
      adds(n, null, n.expression, "write", n.argumentExpression);
    } else if (ts.isPropertyAssignment(n)) written(n.initializer);
    else if (!ts.isIdentifier(n)) ts.forEachChild(n, written);
  };
  /** Somebody and a name in one list: whoever gets that can do anything with them. */
  const together = (list) => {
    for (const who of list) {
      for (const a of list) {
        if (ts.isStringLiteralLike(a)) adds(a, a.text, who, "given");
        if (!ts.isObjectLiteralExpression(a)) continue;
        for (const p of a.properties) if (p.name?.text) adds(p, p.name.text, who, "given");
      }
    }
  };
  const called = (n) => {
    const [name, [on, ...given]] = [n.expression.getText(), n.arguments];
    if (/^(Object|Reflect)\.(create|setPrototypeOf)$/.test(name)) {
      for (const one of n.arguments) adds(n, null, one, "copy");
      return;
    }
    const isAssign = name === "Object.assign" || name === "Reflect.set";
    const isOther = /^(Object|Reflect)\.(definePropert(y|ies)|deleteProperty)$/.test(name);
    // Also when somebody took it out of `vi`, and that of Node.
    const isSpy = /(^|\.)spyOn$|(^|\.)mock\.method$/.test(name);
    // A function of a test that puts something on whoever it gets: `fix(me, "combo", 2)`, `shows(me, { jet })`.
    if (!isAssign && !isOther && !isSpy) together(n.arguments);
    if (!on || !(isAssign || isOther || isSpy)) return;
    const how = isAssign ? "write" : "replace";
    const look = (a) => {
      if (ts.isStringLiteralLike(a)) adds(a, a.text, on, how);
      else if (ts.isObjectLiteralExpression(a)) {
        for (const p of a.properties) {
          if (ts.isSpreadAssignment(p)) look(p.expression);
          else if (ts.isComputedPropertyName(p.name)) adds(p, null, on, how, p.name.expression);
          else adds(p, p.name.text, on, how);
        }
      } else if (ts.isParenthesizedExpression(a) || ts.isAsExpression(a)) look(a.expression);
      else if (ts.isBinaryExpression(a)) look(a.right);
      else if (ts.isConditionalExpression(a))
        for (const one of [a.whenTrue, a.whenFalse]) look(one);
      else adds(a, null, on, how, a);
    };
    // Of `Object.assign` all that is given has names in it. Of the others only the first, and after that comes what it is.
    for (const a of name === "Object.assign" ? given : given.slice(0, 1)) look(a);
  };
  const visit = (n) => {
    if (ts.isBinaryExpression(n)) {
      const { kind } = n.operatorToken;
      if (kind >= SyntaxKind.FirstAssignment && kind <= SyntaxKind.LastAssignment) written(n.left);
    }
    if (ts.isPostfixUnaryExpression(n) || ts.isDeleteExpression(n))
      written(n.operand ?? n.expression);
    if (ts.isPrefixUnaryExpression(n) && /^(\+\+|--)/.test(n.getText())) written(n.operand);
    if ((ts.isForOfStatement(n) || ts.isForInStatement(n)) && ts.isExpression(n.initializer)) {
      written(n.initializer);
    }
    if (ts.isCallExpression(n)) called(n);
    if (ts.isArrayLiteralExpression(n)) together(n.elements);
    if (ts.isClassLike(n) && n.heritageClauses) {
      for (const m of n.members) if (m.name) adds(m, nameOf(m), undefined, "replace");
    }
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return found;
}

/**
 * Why a plan may not run: somebody writes one of its names on a player in a way that would miss it after the move, or puts something else
 * in its place. TypeScript says whose name it is. What it cannot say, because of a cast, counts as that of a player.
 *
 * - A name that somebody replaces has to be in `through`: what moved asks it of the player then. For a field that is `spyOn` with "get"
 *   and `defineProperty`: those change the line that hands it on, and the part keeps its own value.
 * - A field that somebody writes has to be in `stays`, and not only to read.
 * - What somebody only reads or calls through a cast has to be in `stays` too.
 * - A function that gets a player together with one of the names can do any of these: `fix(me, "combo", 2)`. In one list too.
 * - So can who gets a record with one of the names, when its type is about a player: `is({ nitro })`.
 * - A write on a player that does not say its name stops it when its type has one of these, or says nothing.
 * - Nobody may make another player out of one: its parts would go on asking the first.
 * - A player may not go whole into something built in, such as `Object.keys(me)`, `{ ...me }` or `"wild" in me`: less is in it now.
 * - `others` in the plan says why one of these is no harm: `[name, file, the line as it stands there, why]`, with `"?"` for one that says
 *   no name, and how often it is there when that is more than once. It counts for that line and no other. One that is not there, or more
 *   often than it says, stops it. The proof prints them all, and each stands in the pull request.
 */
export function missedBy(plan, program) {
  const checker = program.getTypeChecker();
  const files = program.getSourceFiles().filter((f) => !f.fileName.includes("node_modules"));
  const from = files.find((f) => f.fileName.endsWith(`/${plan.from}`)) ?? fail(`No ${plan.from}`);
  const own = classIn(from, plan.of);
  const all = new Map(own.members.map((m) => [nameOf(m), m]));
  const { stays, through = [], others = [] } = plan;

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

  /** Whether that can be a player: one of the family, or something without a name of its own. `sure`: only the first. */
  const canBePlayer = (on, sure = false) => {
    const type = checker.getApparentType(checker.getTypeAtLocation(on));
    const parts = type.isUnionOrIntersection() ? type.types : [type];
    return parts.some((t) => {
      const made = t.symbol?.declarations ?? [];
      const named = made.filter((d) => ts.isClassLike(d) || ts.isInterfaceDeclaration(d));
      if (named.length === 0) return !sure;
      return named.some((d) => family.has(d.name?.text));
    });
  };
  /** The names that a value can have in it, or that a key can be. Null: its type does not say. */
  const namesIn = (given) => {
    const type = checker.getTypeAtLocation(given);
    const parts = type.isUnion() ? type.types : [type];
    if (parts.every((t) => t.isStringLiteral())) return parts.map((t) => t.value);
    const { Any, Unknown, String: Text, NonPrimitive } = ts.TypeFlags;
    const isOpen = (t) =>
      (t.flags & (Any | Unknown | Text | NonPrimitive)) !== 0 ||
      t.getStringIndexType() !== undefined;
    return parts.some(isOpen) ? null : parts.flatMap((t) => t.getProperties().map((p) => p.name));
  };

  const why = [];
  // Also one of a class below it: `mayMove` only sees the class itself.
  if (plan.field && checker.getTypeAtLocation(own).getProperty(plan.field)) {
    why.push(`${plan.of} has a ${plan.field} already`);
  }
  /** What it found: whose name, where, that line, and what is wrong with it. */
  const hits = [];
  const hit = (name, says, file, at) => {
    const line = file.getLineAndCharacterOfPosition(at).line;
    const text = file.text.split("\n")[line].trim();
    hits.push({ name, says, file: short(file), line: line + 1, text, at });
  };
  /** What a name needs, when somebody does this with it. Nothing: it is fine as the plan has it. */
  const needs = (name, how) => {
    const m = all.get(name);
    const isWritten = m && ts.isPropertyDeclaration(m) && how === "write";
    if (through.includes(name)) return undefined;
    if (isWritten && typeof stays[name] === "string") return undefined;
    const has = isWritten ? "a line in `stays` that writes it" : "to be in `through`";
    return `${name} needs ${has}`;
  };
  for (const c of onTop) {
    const file = c.getSourceFile();
    for (const m of c.members) {
      if (!plan.names.includes(nameOf(m))) continue;
      const line = file.getLineAndCharacterOfPosition(m.getStart()).line;
      const what = needs(nameOf(m), "replace");
      // No reason helps here.
      if (what)
        why.push(`${what}: ${short(file)}:${line + 1}  ${file.text.split("\n")[line].trim()}`);
    }
  }
  const isSure = (n) => canBePlayer(n, true);
  const { Private, Protected } = ts.ModifierFlags;
  const isAsked = ({ valueDeclaration: d }) =>
    d === undefined || (ts.getCombinedModifierFlags(d) & (Private | Protected)) === 0;
  /** Everything that somebody may ask a player. */
  const asked = checker.getTypeAtLocation(own).getProperties().filter(isAsked);
  const hasAll = (type) => asked.every(({ name }) => type.getProperty(name));
  /**
   * Whether `{ … }` can have any name of a player, because of the type that it has to have there: `Partial<Record<keyof World, unknown>>`.
   * Who gets that puts it over one, by a name that only runs there: `is({ nitro })`.
   */
  const isRecord = (literal) => {
    const type = checker.getContextualType(literal);
    return type !== undefined && (type.isUnion() ? type.types : [type]).some(hasAll);
  };
  const takers = takersOf(files, family);
  /** Whether this can be one of the names. Working out the types of all `{ … }` in the game takes half a minute. */
  const canBeOne = ({ name }) =>
    !name || ts.isComputedPropertyName(name) || plan.names.includes(name.text);
  /** The same record in a variable: `is(all)`. One that has all names in its type was made elsewhere, and is asked there. */
  const isRecordLater = (n) =>
    !ts.isObjectLiteralExpression(insideOf(n)) &&
    !isSure(n) &&
    isRecord(n) &&
    !hasAll(checker.getTypeAtLocation(n));
  for (const file of files) {
    for (const { name, how, at, on, given, isPlain } of writesIn(file, plan.names)) {
      // The class writes its own names: the move changes those along. But not the names in `Object.assign(this, { … })`.
      const isOwn = isPlain && file === from && on && isThis(on);
      if (!on || isOwn) continue;
      const known = given && namesIn(given);
      if (name === null) {
        // Every list is written with a key. So here it has to be a player, or a cast on one.
        if (!isSure(on) && !isCastOf(checker, on, isSure)) continue;
        const what =
          how === "copy" ? "another player is made out of one" : "nobody says which name";
        if (!known) hit("?", what, file, at);
        if (!known) continue;
      } else if (how === "given" ? !isSure(on) : !canBePlayer(on)) continue;
      for (const one of name === null ? known.filter((o) => plan.names.includes(o)) : [name]) {
        const what = needs(one, how);
        if (what) hit(one, what, file, at);
      }
    }
    // Who only reads or calls it through a cast gets nothing any more. Without a cast the types say so.
    const look = (n) => {
      // Something that a test makes in the place of a player.
      if (
        ts.isAsExpression(n) &&
        ts.isObjectLiteralExpression(insideOf(n)) &&
        canBePlayer(n, true)
      ) {
        for (const p of insideOf(n).properties) {
          const name = p.name?.text;
          if (plan.names.includes(name) && !(name in stays)) {
            hit(name, `${name} has to be in \`stays\``, file, p.getStart());
          }
        }
      }
      const puts = (given, at) => {
        if (!given) hit("?", "nobody says which name", file, at.getStart());
        for (const name of given ?? []) {
          const what = plan.names.includes(name) && needs(name, "replace");
          if (what) hit(name, what, file, at.getStart());
        }
      };
      if (ts.isObjectLiteralExpression(n) && n.properties.some(canBeOne) && isRecord(n)) {
        for (const p of n.properties) {
          const isKey = p.name && ts.isComputedPropertyName(p.name);
          const from = isKey ? p.name.expression : ts.isSpreadAssignment(p) && p.expression;
          puts(from ? namesIn(from) : [p.name.text], p);
        }
      }
      if (ts.isCallExpression(n) && takers.has(lastNameOf(n.expression))) {
        for (const one of n.arguments.filter(isRecordLater)) puts(namesIn(one), one);
      }
      for (const whole of wholesIn(n)) {
        if (isSure(whole)) hit("?", "a player goes in whole", file, whole.getStart());
      }
      if (ts.isPropertyAccessExpression(n) && plan.names.includes(n.name.text)) {
        const name = n.name.text;
        const made = checker.getTypeAtLocation(n.expression).symbol?.declarations ?? [];
        const isBare =
          made.some(ts.isTypeLiteralNode) && isCastOf(checker, n.expression, canBePlayer);
        if (isBare && !(name in stays)) {
          hit(name, `${name} has to be in \`stays\``, file, n.getStart());
        }
      }
      ts.forEachChild(n, look);
    };
    look(file);
  }
  return [...new Set([...why, ...withoutReason(hits, others)])];
}
/** `is` of both `is(all)` and `studio.is(all)`. */
const lastNameOf = (n) => (ts.isPropertyAccessExpression(n) ? n.name.text : n.getText());
/**
 * The names of all functions that may take a record about one of these: the text of a type in there has `keyof World` or `Partial<World>`,
 * or the name of a type that has. Only the text, because the types of all calls in the game take half a minute. Whoever is in here and
 * does not take one costs nothing.
 */
function takersOf(files, family) {
  const names = [...family].join("|");
  const [aliases, takers] = [new Set(), new Set()];
  const has = (type) => {
    const text = type?.getText() ?? "";
    if (new RegExp(`\\bkeyof\\s+(${names})\\b|<[^;]*\\b(${names})\\b`).test(text)) return true;
    return aliases.size > 0 && new RegExp(`\\b(${[...aliases].join("|")})\\b`).test(text);
  };
  const scan = (n) => {
    if (ts.isTypeAliasDeclaration(n) && has(n.type)) aliases.add(n.name.text);
    if (n.name && ts.isIdentifier(n.name)) {
      const { parameters = [] } = n.initializer?.parameters ? n.initializer : n;
      if (has(n.type) || parameters.some((p) => has(p.type))) takers.add(n.name.text);
    }
    ts.forEachChild(n, scan);
  };
  // A type can have the name of another one, that stands in a file after it.
  for (let many = -1; many < aliases.size; ) {
    many = aliases.size;
    for (const file of files) scan(file);
  }
  return takers;
}
/** What nobody gave a reason for, and the reasons that do not fit what is there. */
function withoutReason(hits, others) {
  const why = [];
  const left = new Set(hits);
  for (const [name, file, text, , times = 1] of others) {
    const own = hits.filter((h) => h.name === name && h.file === file && h.text === text);
    const many = new Set(own.map((h) => h.at)).size;
    if (many !== times) {
      why.push(`A reason for ${times} of these, and there are ${many}: ${name} ${file}  ${text}`);
      continue;
    }
    for (const h of own) left.delete(h);
  }
  for (const { says, file, line, text } of left) why.push(`${says}: ${file}:${line}  ${text}`);
  return why;
}
/** What goes in whole somewhere that looks at all that is in it. The first of `Object.assign` and its friends is in `writesIn`. */
function wholesIn(n) {
  if (ts.isSpreadAssignment(n)) return [n.expression];
  if (ts.isForInStatement(n)) return [n.expression];
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === SyntaxKind.InKeyword) return [n.right];
  if (!ts.isCallExpression(n)) return [];
  const name = n.expression.getText();
  if (name === "Object.is" || !/^(Object|Reflect|JSON)\.\w+$|^structuredClone$/.test(name)) {
    return [];
  }
  const isKnown =
    /^(Object|Reflect)\.(assign|set|definePropert(y|ies)|deleteProperty|create|setPrototypeOf)$/;
  return isKnown.test(name) ? n.arguments.slice(1) : [...n.arguments];
}
const short = (file) => file.fileName.replace(/^.*\/(?:src|crime-or-die)\//, "");
/** What a cast is on. */
function insideOf(n) {
  return ts.isAsExpression(n) || ts.isParenthesizedExpression(n) ? insideOf(n.expression) : n;
}
/** Whether that is a player with a cast, or a constant that was made of one. */
function isCastOf(checker, node, canBePlayer) {
  if (ts.isParenthesizedExpression(node)) return isCastOf(checker, node.expression, canBePlayer);
  if (ts.isAsExpression(node)) return canBePlayer(insideOf(node));
  const [made] = checker.getSymbolAtLocation(node)?.declarations ?? [];
  // What came in as a parameter that can be anything: nobody can say. With a type that has a name it is that.
  if (made && ts.isParameter(made)) {
    const type = checker.getTypeAtLocation(node);
    const known = checker.getApparentType(type).symbol?.declarations ?? [];
    return !known.some((d) => ts.isClassLike(d) || ts.isInterfaceDeclaration(d));
  }
  return Boolean(
    made &&
      ts.isVariableDeclaration(made) &&
      made.initializer &&
      ts.isIdentifier(made.name) &&
      isCastOf(checker, made.initializer, canBePlayer),
  );
}
/** All of the game with its tests, as TypeScript reads it. `was`: the text of files as they were, by their name. */
function wholeGame(was = {}) {
  const config = join(ROOT, "games/crime-or-die/tsconfig.json");
  const { fileNames, options } = ts.getParsedCommandLineOfConfigFile(
    config,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: ({ messageText }) => fail(String(messageText)),
    },
  );
  const host = ts.createCompilerHost(options);
  const { readFile, getSourceFile, fileExists, directoryExists } = host;
  const old = new Map(Object.entries(was).map(([file, text]) => [join(ROOT, SRC, file), text]));
  const folders = new Set([...old.keys()].map((file) => dirname(file)));
  host.fileExists = (file) => old.has(file) || fileExists(file);
  host.directoryExists = (folder) => folders.has(folder) || directoryExists(folder);
  host.readFile = (file) => old.get(file) ?? readFile(file);
  host.getSourceFile = (file, how, ...more) =>
    old.has(file)
      ? ts.createSourceFile(file, old.get(file), how, true)
      : getSourceFile(file, how, ...more);
  return ts.createProgram([...new Set([...fileNames, ...old.keys()])], options, host);
}
/** Stops when somebody would be missed. Otherwise it gives the reasons of the plan for those that it leaves out, to print. */
export function mustMissNothing(plan, program) {
  const why = missedBy(plan, program);
  if (why.length > 0) fail(`After the move this would do something else:\n  ${why.join("\n  ")}`);
  return (plan.others ?? []).map(
    ([name, file, text, reason]) =>
      `No harm, says the plan: ${name === "?" ? "" : `${name} in `}${file}, ${text}\n    ${reason}`,
  );
}
/**
 * Stops when the types of the game are not right after the move. That finds whoever asks a player under another name for something that
 * has no line in the class: `const me = this; return me.threat`.
 */
export function mustHaveTypes(program) {
  const all = [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()];
  const says = all.slice(0, 20).map(({ file, start = 0, messageText }) => {
    const line = file ? file.getLineAndCharacterOfPosition(start).line + 1 : 0;
    const text = ts.flattenDiagnosticMessageText(messageText, " ");
    return `${file ? short(file) : ""}:${line}  ${text}`;
  });
  if (all.length > 0)
    fail(`The types are wrong after the move, ${all.length}:\n  ${says.join("\n  ")}`);
}
/**
 * What else changed since the commit from before the move. The proof only looks at the two files of the plan, so anything else stops it,
 * unless somebody named it. What they named it says again, for whoever reviews it.
 */
export function readByHand(plan, changed, also) {
  const own = [plan.from, plan.to].map((file) => `${SRC}/${file}`);
  const more = changed.filter((file) => /^(games|packages)\//.test(file) && !own.includes(file));
  const unnamed = more.filter((file) => !also.includes(file));
  if (unnamed.length > 0) {
    fail(
      `This changed too, and nobody looked at it. Name it with --also:\n  ${unnamed.join("\n  ")}`,
    );
  }
  const extra = also.filter((file) => !more.includes(file));
  if (extra.length > 0) fail(`This did not change: ${extra.join(", ")}`);
  return more.map((file) => `NOT LOOKED AT, read it by hand: ${file}`);
}

// --- By hand ---

function main([name, flag, ref, ...more]) {
  const plan = PLANS[name] ?? fail(`Which one? There is: ${Object.keys(PLANS).join(", ")}`);
  const at = (file) => join(ROOT, SRC, file);
  const read = (file) => readFileSync(at(file), "utf8");
  const git = (...args) =>
    execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  // Each reads the whole game, and that is 1.3 GB. In a function of its own, so the first is gone before the second begins: with less
  // than 8 GB for a process Node keeps to a heap of 2.
  const looks = (files) => mustMissNothing(plan, wholeGame(files));
  const types = (files) => mustHaveTypes(wholeGame(files));
  if (flag === "--verify") {
    const was = git("show", `${ref ?? fail("Of which commit?")}:${SRC}/${plan.from}`);
    if (more.some((word, k) => k % 2 === 0 && word !== "--also")) fail("Only --also <file>");
    const also = more.filter((_, k) => k % 2 === 1);
    const changed = [
      ...git("diff", "--name-only", ref).split("\n"),
      ...git("ls-files", "--others", "--exclude-standard").split("\n"),
    ];
    const hand = readByHand(plan, changed.filter(Boolean), also);
    const says = verify(was, read(plan.from), read(plan.to), plan);
    const others = looks({ [plan.from]: was });
    types();
    for (const line of [...others, ...hand, says]) console.log(line);
    return;
  }
  if (flag === "--writes") {
    for (const file of wholeGame().getSourceFiles()) {
      if (file.fileName.includes("node_modules")) continue;
      for (const { name, how, line, text } of writesIn(treeOf(file.text), plan.names)) {
        const what = name ?? (how === "copy" ? "(a copy)" : "(no name)");
        console.log(`${what.padEnd(14)} ${short(file)}:${line}  ${text}`);
      }
    }
    return;
  }
  if (existsSync(at(plan.to))) fail(`${plan.to} is there already`);
  const { left, out } = moved(read(plan.from), plan);
  const below = leftBelow(read(plan.from), plan);
  for (const line of looks()) console.log(line);
  types({ [plan.from]: left, [plan.to]: out });
  mkdirSync(dirname(at(plan.to)), { recursive: true });
  writeFileSync(at(plan.from), left);
  writeFileSync(at(plan.to), out);
  const { names, to } = plan;
  if (below) console.log(below);
  console.log(`${names.length} members to ${to}. Now the formatter on both, and then --verify.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
