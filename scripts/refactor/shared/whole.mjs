// Who takes the whole of a file that changes in this run, `import * as town` or `export * from "./town"`. No import names what moves
// then, so the move cannot write anything new. The move stops there, and the proof says so too.
//
// 1. Somebody reads what moves away as a part of the whole. It sees `town.Hero`, `door.town.Hero` with any number of steps,
//    `door["town"]`, and `const { carOf } = door.town`, also when `door` is no import but a parameter: the scenes get theirs that
//    way. For that last one it asks the types of TypeScript, but only about names that move, so it stays quick.
// 2. A value moves away or comes, and somebody uses all of the file in another way than those: `Object.values(town)`, `f(town)`,
//    `const it = town`. They could find one less or one more, and nobody can follow that.
// 3. `export * from` such a file. All of it is handed on there, so a name is lost, or one more comes. When two files behind it
//    have that name, JavaScript gives neither, and says nothing.
// 4. The same where nobody can say what is read. Only when a value moves, and somebody takes the whole of its file, or of the one
//    that it goes to:
//    - A part with the name of what moves, of something that is `any`. TypeScript has no library here, so `Readonly<Door>` is
//      `any`, and so is what `[door].map(…)` hands on. And `Object.keys(x.town)` of such an `x`.
//    - A whole that comes out of something without its name: `door[key]`, `Object.values(door)`, `JSON.stringify(door)`, at any
//      depth. `{ ...door }` and `Object.keys(door)` are fine: there each whole keeps its name.
//
// Not seen, and for `tsc`: `keyof typeof town` and `(typeof town)["carOf"]`. And nobody sees a whole in an `any` without a name:
// `Object.keys(x)` or `x[key]` of an `x` that is `any`.
import ts from "typescript";
import { isOurs } from "./files.mjs";
import { isExported, splitBy } from "./plan.mjs";
import { eachName, isInType, isTypeOnly, isWay, namesOf, targetIn } from "./tree.mjs";

/** All of that, as sentences. What was moved already does not count. */
export function throughWhole(code, plan) {
  if (plan.handsOn) return [];
  const { changed, values, resized } = changesOf(code, plan);
  const found = new Set();
  /** Who takes the whole of a file first. */
  const takers = new Map();
  /** How the whole of a file that gets another size is called anywhere. */
  const wholes = new Map();
  const nameWhole = (via, name) => {
    if (resized.has(via)) wholes.set(name, via);
  };
  for (const [file, source] of code.sources) {
    for (const node of source.statements.filter(isWay)) {
      const isImport = ts.isImportDeclaration(node);
      const clause = isImport ? node.importClause?.namedBindings : node.exportClause;
      const via = targetIn(code.files, file, node.moduleSpecifier.text);
      if (clause && (ts.isNamespaceImport(clause) || ts.isNamespaceExport(clause))) {
        nameWhole(via, clause.name.text);
        if (!takers.has(via)) takers.set(via, file);
      } else if (clause) {
        for (const one of clause.elements) {
          const what = code.broughtBy(one);
          if (what.real === "*") nameWhole(what.file, one.name.text);
        }
      }
      const isAll = (!isImport && !clause) || node.importClause?.name;
      if (isOurs(file) && isAll && changed.has(via)) found.add(`${file} takes the whole of ${via}`);
    }
  }
  const leaves = (file, name) => plan.moves.some((m) => m.from === file && m.names.includes(name));
  /** Only when somebody takes the whole of one that gets another size, there is something to follow. */
  const taken = new Set([...resized].filter((via) => takers.has(via)));
  const names = new Map([...values].filter(([, from]) => taken.has(from)));
  const wholeIn = holderOf(code, taken);

  for (const [file, source] of code.sources) {
    if (!isOurs(file)) continue;
    const say = (via, name) =>
      found.add(
        `${takers.get(via) ?? file} takes the whole of ${via}, and ${file} reads ${name} there`,
      );
    /** Whether all of a file, when that gets another size, is only used to read something there by its name. */
    const checkUse = (node, via) => {
      if (!resized.has(via) || isInType(node)) return;
      const up = node.parent;
      if (ts.isBindingElement(up) || !isReadByName(isPartOf(up, node) ? up : node)) say(via, "all");
    };
    const look = (node) => {
      const what = ts.isIdentifier(node) ? code.meaningOf(node) : undefined;
      if (what?.kind === "brought" && (what.isPart || what.real === "*")) {
        if (what.real === "*") checkUse(node, what.file);
        else if (leaves(what.via, what.name)) say(what.via, what.name);
        return;
      }
      const { text } = node;
      if (!(names.has(text) || wholes.has(text)) || !isPartOf(node.parent, node)) return;
      const made = code.partOf(node, text);
      if (made?.name === "*") checkUse(node, made.file);
      else if (made?.isTop && leaves(made.file, made.name)) say(made.file, made.name);
      else if (!made && names.has(text) && !isInType(node) && isAny(code, wholeOf(node.parent)))
        say(names.get(text), text);
    };
    /** Something that reads all of `x`, or a part of it that has no name here. */
    const walk = (node) => {
      if (ts.isTypeNode(node)) return;
      const { all, isDeep } = walkedBy(node, code);
      for (const one of all) {
        const isLost = ts.isPropertyAccessExpression(one) && isAny(code, one.expression);
        const via = wholeIn(one, isDeep) ?? (isLost ? wholes.get(one.name.text) : undefined);
        if (via) say(via, "all");
      }
      ts.forEachChild(node, walk);
    };
    for (const statement of source.statements) {
      if (isWay(statement)) continue;
      eachName(statement, look);
      eachText(statement, look);
      if (taken.size > 0) walk(statement);
    }
  }
  return [...found];
}

/** Whether nobody can say what this is. */
const isAny = (code, node) =>
  Boolean(node && code.checker.getTypeAtLocation(node).flags & ts.TypeFlags.Any);
/** `x` in `x.y`, `x["y"]` and `{ y } = x`. */
const wholeOf = (up) => (ts.isBindingElement(up) ? up.parent : up.expression);

/** What of `Object`, `Reflect` and `JSON` gives the parts of something without their names. */
const LOSES = /^(Object\.(values|entries)|Reflect\.get|JSON\.\w+)$/;
/**
 * What a piece of code goes through without a name: `x` in `x[key]`, `Object.keys(x)`, `for (… in x)` and `...x`. `isDeep`: what
 * comes out of it has lost its name, so a whole somewhere in it counts too.
 */
function walkedBy(node, code) {
  if (ts.isElementAccessExpression(node)) {
    const key = node.argumentExpression;
    const isNamed = ts.isStringLiteralLike(key) || ts.isNumericLiteral(key);
    return { all: isNamed ? [] : [node.expression], isDeep: true };
  }
  if (ts.isForOfStatement(node)) return { all: [node.expression], isDeep: true };
  if (
    ts.isForInStatement(node) ||
    ts.isSpreadAssignment(node) ||
    ts.isSpreadElement(node) ||
    ts.isJsxSpreadAttribute(node)
  )
    return { all: [node.expression], isDeep: false };
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const of = node.expression.expression;
    const isAll = ts.isIdentifier(of) && /^(Object|Reflect|JSON)$/.test(of.text);
    if (isAll && code.meaningOf(of)?.kind === "global")
      return { all: node.arguments, isDeep: LOSES.test(node.expression.getText()) };
  }
  return { all: [], isDeep: false };
}

/**
 * Gives the first of these files that this code stands for, or that is somewhere in it when `isDeep`: in a door, in a door of
 * doors, in an object or a class that has one. A list has no type here, so of a list only what is written in it counts.
 */
function holderOf(code, taken) {
  const { checker, nameOf } = code;
  /** What each type has in it: a file, or nothing at all. */
  const known = new Map();
  const next = (type) => {
    if (type.isUnionOrIntersection()) return type.types;
    if (type.flags & ts.TypeFlags.Instantiable) return [checker.getBaseConstraintOfType(type)];
    if (!(type.flags & ts.TypeFlags.Object)) return [];
    if (!type.symbol || !(type.symbol.flags & ts.SymbolFlags.ValueModule))
      return type.getProperties().map((one) => checker.getTypeOfSymbol(one));
    // Of a file only the wholes that it hands on: its values are its own, and whoever reads those does so by a name.
    return checker.getExportsOfModule(type.symbol).flatMap((one) => {
      const real = one.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(one) : one;
      return real.flags & ts.SymbolFlags.ValueModule ? [checker.getTypeOfSymbol(real)] : [];
    });
  };
  const fileOf = (type) => {
    const made = type.symbol?.declarations?.find(ts.isSourceFile);
    return made && nameOf(made);
  };
  const inType = (first) => {
    if (known.has(first)) return known.get(first);
    const seen = new Set([first]);
    for (const type of seen) {
      const via = fileOf(type) ?? known.get(type);
      if (taken.has(via)) {
        known.set(first, via);
        return via;
      }
      if (!known.has(type)) for (const one of next(type)) if (one) seen.add(one);
    }
    // All of it was seen, so none of these has one.
    for (const type of seen) known.set(type, undefined);
    return undefined;
  };
  const inCode = (node) => {
    const parts = ts.isArrayLiteralExpression(node)
      ? node.elements
      : ts.isObjectLiteralExpression(node)
        ? node.properties.map((one) => one.initializer).filter(Boolean)
        : [];
    return parts.map(inCode).find(Boolean) ?? inType(checker.getTypeAtLocation(node));
  };
  return (node, isDeep) => {
    if (isDeep) return inCode(node);
    const via = fileOf(checker.getTypeAtLocation(node));
    return taken.has(via) ? via : undefined;
  };
}

/**
 * What this run still has to do: `changed` are the files that are there and give, get or export something, `resized` those of them
 * where that is a value, and `values` all values that move, with the file they leave.
 */
function changesOf(code, plan) {
  const [changed, resized, values] = [new Set(), new Set(), new Map()];
  const madeIn = (file) =>
    (code.sources.get(file)?.statements ?? []).filter((node) => !isWay(node));
  const change = (file, nodes) => {
    if (nodes.length > 0 && code.files.has(file)) changed.add(file);
    if (nodes.some((node) => !isTypeOnly(node)) && code.files.has(file)) resized.add(file);
  };
  for (const { from, to, names: all } of plan.moves) {
    const nodes = madeIn(from).filter((node) => splitBy(namesOf(node), all));
    for (const file of [from, to]) change(file, nodes);
    for (const node of nodes)
      if (!isTypeOnly(node)) for (const one of namesOf(node)) values.set(one, from);
  }
  // The word goes before the whole statement, so one name of `const [A, B] = …` is enough here.
  for (const { file, name } of plan.exports)
    change(
      file,
      madeIn(file).filter((node) => namesOf(node).includes(name) && !isExported(node)),
    );
  return { changed, resized, values };
}

/** Whether this is the name of a part: `y` in `x.y`, `x["y"]` and `const { y } = x`. */
function isPartOf(up, node) {
  if (ts.isPropertyAccessExpression(up)) return up.name === node;
  if (ts.isQualifiedName(up)) return up.right === node;
  if (ts.isElementAccessExpression(up)) return up.argumentExpression === node;
  return (
    ts.isBindingElement(up) &&
    ts.isObjectBindingPattern(up.parent) &&
    !up.dotDotDotToken &&
    (up.propertyName ?? up.name) === node
  );
}

/** Whether somebody only reads something of this by its name: `x.y`, `x["y"]` or `const { y } = x`. */
function isReadByName(node) {
  const up = node.parent;
  if (ts.isPropertyAccessExpression(up)) return up.expression === node;
  if (ts.isQualifiedName(up)) return up.left === node;
  if (ts.isElementAccessExpression(up))
    return up.expression === node && ts.isStringLiteralLike(up.argumentExpression);
  return (
    ts.isVariableDeclaration(up) &&
    up.initializer === node &&
    ts.isObjectBindingPattern(up.name) &&
    up.name.elements.every(
      ({ dotDotDotToken, propertyName }) =>
        !dotDotDotToken && !(propertyName && ts.isComputedPropertyName(propertyName)),
    )
  );
}

function eachText(node, see) {
  if (ts.isStringLiteralLike(node)) see(node);
  ts.forEachChild(node, (inner) => eachText(inner, see));
}
