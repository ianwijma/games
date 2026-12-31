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
//
// Not seen, and for `tsc`: `keyof typeof town` and `(typeof town)["carOf"]`. And nobody sees who walks through a whole of wholes:
// `Object.values(door).map((all) => Object.keys(all))`.
import ts from "typescript";
import { isOurs } from "./files.mjs";
import { isExported, splitBy } from "./plan.mjs";
import { eachName, isInType, isTypeOnly, isWay, namesOf, targetIn } from "./tree.mjs";

/** All of that, as sentences. What was moved already does not count. */
export function throughWhole(code, plan) {
  const { changed, names, resized } = changesOf(code, plan);
  const found = [];
  /** Who takes the whole of a file first, and how such a whole is called anywhere. */
  const takers = new Map();
  const wholes = new Set();
  for (const [file, source] of code.sources) {
    for (const node of source.statements.filter(isWay)) {
      const isImport = ts.isImportDeclaration(node);
      const clause = isImport ? node.importClause?.namedBindings : node.exportClause;
      const via = targetIn(code.files, file, node.moduleSpecifier.text);
      if (clause && (ts.isNamespaceImport(clause) || ts.isNamespaceExport(clause))) {
        wholes.add(clause.name.text);
        if (!takers.has(via)) takers.set(via, file);
      } else if (clause) {
        for (const one of clause.elements)
          if (code.broughtBy(one).real === "*") wholes.add(one.name.text);
      }
      const isAll = (!isImport && !clause) || node.importClause?.name;
      if (isOurs(file) && isAll && changed.has(via))
        found.push(`${file} takes the whole of ${via}`);
    }
  }
  const leaves = (file, name) => plan.moves.some((m) => m.from === file && m.names.includes(name));

  for (const [file, source] of code.sources) {
    if (!isOurs(file)) continue;
    const say = (via, name) =>
      found.push(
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
    };
    for (const statement of source.statements) {
      if (isWay(statement)) continue;
      eachName(statement, look);
      eachText(statement, look);
    }
  }
  return found;
}

/**
 * What this run still has to do: `changed` are the files that are there and give, get or export something, `resized` those of them
 * where that is a value, and `names` all values that move.
 */
function changesOf(code, plan) {
  const [changed, resized, names] = [new Set(), new Set(), new Set()];
  const madeBy = (file, list) =>
    (code.sources.get(file)?.statements ?? []).filter(
      (node) => !isWay(node) && splitBy(namesOf(node), list),
    );
  const change = (file, nodes) => {
    if (nodes.length > 0 && code.files.has(file)) changed.add(file);
    if (nodes.some((node) => !isTypeOnly(node)) && code.files.has(file)) resized.add(file);
  };
  for (const { from, to, names: all } of plan.moves) {
    const nodes = madeBy(from, all);
    for (const file of [from, to]) change(file, nodes);
    for (const node of nodes)
      if (!isTypeOnly(node)) for (const one of namesOf(node)) names.add(one);
  }
  for (const { file, name } of plan.exports)
    change(
      file,
      madeBy(file, [name]).filter((node) => !isExported(node)),
    );
  return { changed, resized, names };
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
