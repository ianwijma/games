// The code of the game as trees, read by TypeScript itself. It says what a name in the code stands for: in which file that was
// made and how it is called there, whichever way the name came in.
import path from "node:path";
import ts from "typescript";
import { fail, GAME } from "./files.mjs";

const OPTIONS = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  jsx: ts.JsxEmit.Preserve,
  noLib: true,
  types: [],
};
const TOP = "/game/";

/** Which file a path in the code means, as `src/map/index`, or undefined for a package of others, a style sheet and data. */
export function targetIn(files, from, specifier) {
  if (!specifier.startsWith(".")) return files.ways.get(specifier);
  const to = path.posix.join(path.posix.dirname(from), specifier);
  return [to, `${to}/index`].find((one) => files.has(one));
}
/** What an import names, as a name that is the same from every file. A package keeps its own, such as `@games/wheels/slots`. */
export const wayTo = (files, from, specifier) =>
  specifier.startsWith(".")
    ? (targetIn(files, from, specifier) ?? path.posix.join(path.posix.dirname(from), specifier))
    : specifier;
/** The path that a file writes for another one. That can be outside of the game, such as `../../packages/tumble/src/engine.wasm`. */
export function specifierOf(from, target) {
  if (!/^(src|cli|\.\.)\//.test(target)) return target;
  const at = (name) => path.posix.join("/repository", GAME, name);
  const way = path.posix.relative(at(path.posix.dirname(from)), at(target));
  return way.startsWith(".") ? way : `./${way}`;
}

/** A file is only read as a tree once, as long as its text is the same. */
const trees = new Map();
function treeOf(at, text) {
  const known = trees.get(at);
  if (known?.text === text) return known;
  const tree = ts.createSourceFile(at, text, OPTIONS.target, true);
  trees.set(at, tree);
  return tree;
}

/** All files as one program. No types are worked out, only which name means what, so it is quick. Kept for the same files. */
export function codeOf(files) {
  if (!programs.has(files)) programs.set(files, readCode(files));
  return programs.get(files);
}
const programs = new WeakMap();
function readCode(files) {
  const at = (name) => TOP + files.get(name).file;
  const names = new Map([...files].map(([name, { file }]) => [TOP + file, name]));
  const host = {
    fileExists: (file) => names.has(file),
    readFile: (file) => files.get(names.get(file))?.text,
    getSourceFile: (file) =>
      names.has(file) ? treeOf(file, files.get(names.get(file)).text) : undefined,
    resolveModuleNameLiterals: (literals, from) =>
      literals.map(({ text }) => {
        const to = targetIn(files, names.get(from), text);
        if (!to) return { resolvedModule: undefined };
        const resolvedFileName = at(to);
        return { resolvedModule: { resolvedFileName, extension: path.extname(resolvedFileName) } };
      }),
    getCanonicalFileName: (file) => file,
    useCaseSensitiveFileNames: () => true,
    getCurrentDirectory: () => TOP,
    getDefaultLibFileName: () => "lib.d.ts",
    getNewLine: () => "\n",
    writeFile: () => {},
  };
  const program = ts.createProgram({ rootNames: [...names.keys()], options: OPTIONS, host });
  const checker = program.getTypeChecker();
  const nameOf = (node) => names.get(node.getSourceFile().fileName);
  const sources = new Map([...files.keys()].map((name) => [name, program.getSourceFile(at(name))]));

  /** Where something was made, by the symbol of TypeScript: `{ file, name, node, isType }`. Undefined when it is not known. */
  const madeAt = (symbol) => {
    const real = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    const made = real.declarations ?? [];
    if (made.length === 0) return undefined;
    const node = real.valueDeclaration ?? made[0];
    return {
      file: nameOf(node),
      name: ts.isSourceFile(node) ? "*" : real.name,
      node,
      isType: made.every(isTypeOnly),
      isTop: ts.isSourceFile(node) || made.some(isAtTop),
    };
  };

  /**
   * What an import or an `export … from` brings in under one name: `via` is what it names and `name` how that calls it, `file`
   * and `real` are where it was made. For what is not here, such as `react`, those are the same. `isGone`: it is not there.
   */
  const broughtBy = (element) => {
    let up = element;
    while (!ts.isImportDeclaration(up) && !ts.isExportDeclaration(up)) up = up.parent;
    const via = wayTo(files, nameOf(element), up.moduleSpecifier.text);
    const to = targetIn(files, nameOf(element), up.moduleSpecifier.text);
    const clause = ts.isImportDeclaration(up) ? up.importClause : up;
    const isOne = ts.isImportSpecifier(element) || ts.isExportSpecifier(element);
    const as = element.name.text;
    const name = isOne
      ? (element.propertyName ?? element.name).text
      : ts.isImportClause(element)
        ? "default"
        : "*";
    const type = clause.isTypeOnly || (isOne && element.isTypeOnly);
    const known = { as, via, to, name, type };
    if (name === "*") return { ...known, file: to ?? via, real: "*" };
    const made = to && madeAt(checker.getSymbolAtLocation(element.name));
    if (to && !made) return { ...known, isGone: true, file: via, real: name };
    return { ...known, file: made?.file ?? via, real: made?.name ?? name, made };
  };

  /** The whole file that `door` or `door.map` stands for, when each step of it is one: then as a symbol. */
  const spaceOf = (node) => {
    let symbol;
    if (ts.isIdentifier(node)) {
      symbol = checker.getSymbolAtLocation(node);
      if (!symbol || !(symbol.flags & ts.SymbolFlags.Alias)) return undefined;
    } else {
      const [left, right] = sidesOf(node);
      const all = left && spaceOf(left);
      symbol = all && checker.tryGetMemberInModuleExports(right.text, all);
      if (!symbol) return undefined;
    }
    const real = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    return real.flags & ts.SymbolFlags.Module ? real : undefined;
  };

  /**
   * Where the part of something with this name was made: `y` in `x.y`, `x["y"]` or `const { y } = x`, whatever `x` is. For this
   * TypeScript does work out types, so only ask it about a few names.
   */
  const partOf = (node, name) => {
    const up = node.parent;
    const symbol = ts.isBindingElement(up)
      ? checker.getTypeAtLocation(up.parent).getProperty(name)
      : ts.isElementAccessExpression(up)
        ? checker.getTypeAtLocation(up.expression).getProperty(name)
        : checker.getSymbolAtLocation(node);
    return symbol && madeAt(symbol);
  };

  /**
   * What a name in the code stands for. Undefined when it stands for nothing outside: a property, a key, a label.
   * - `{ kind: "brought", … }`: it came in by an import, see `broughtBy`. With `isPart` it is no import itself, but read there:
   *   `City` in `door.City`.
   * - `{ kind: "own", file, real }`: from the top of this file.
   * - `{ kind: "local" }`: from inside of a function, a loop, a type.
   * - `{ kind: "global", real }`: from no file at all, such as `Math`.
   */
  const meanings = new Map();
  const meaningOf = (node) => {
    if (!meanings.has(node)) meanings.set(node, find(node));
    return meanings.get(node);
  };
  const find = (node) => {
    const up = node.parent;
    if (isMember(node)) {
      // `door.City`, or `door.map.City`: that is a name of another file after all.
      const [left] = sidesOf(up);
      const all = left && spaceOf(left);
      const member = all && checker.tryGetMemberInModuleExports(node.text, all);
      const made = member && madeAt(member);
      return (
        made && {
          kind: "brought",
          isPart: true,
          via: nameOf(all.declarations[0]),
          name: node.text,
          as: node.text,
          type: false,
          file: made.file,
          real: made.name,
          made,
        }
      );
    }
    let symbol = checker.getSymbolAtLocation(node);
    if (ts.isShorthandPropertyAssignment(up) && up.name === node) {
      symbol = checker.getShorthandAssignmentValueSymbol(up);
    } else if (ts.isExportSpecifier(up) && !up.parent.parent.moduleSpecifier) {
      symbol = checker.getExportSpecifierLocalTargetSymbol(up);
    }
    const first = symbol?.declarations?.[0];
    if (!first) return { kind: "global", real: node.text };
    if (ts.isImportSpecifier(first) || ts.isNamespaceImport(first) || ts.isImportClause(first)) {
      return { kind: "brought", ...broughtBy(first) };
    }
    const made = madeAt(symbol);
    return made?.isTop && !ts.isSourceFile(made.node)
      ? { kind: "own", file: made.file, real: made.name, type: made.isType, made }
      : { kind: "local" };
  };

  return { files, sources, checker, nameOf, broughtBy, meaningOf, partOf };
}

// --- What a piece of code is

export const isTypeOnly = (node) =>
  ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);

/** Both sides of `x.y`, in code and in a type. Of anything else nothing. */
function sidesOf(node) {
  if (ts.isPropertyAccessExpression(node)) return [node.expression, node.name];
  return ts.isQualifiedName(node) ? [node.left, node.right] : [];
}

/** Whether something is made at the top of its file, and not in a function, a loop or a type there. */
function isAtTop(made) {
  let at = made;
  while (ts.isBindingElement(at) || ts.isObjectBindingPattern(at) || ts.isArrayBindingPattern(at))
    at = at.parent;
  if (ts.isVariableDeclaration(at))
    return ts.isVariableStatement(at.parent.parent) && ts.isSourceFile(at.parent.parent.parent);
  return (
    !ts.isParameter(at) &&
    !ts.isTypeParameterDeclaration(at) &&
    at.parent !== undefined &&
    ts.isSourceFile(at.parent)
  );
}

/** A name that only says how a part of something is called: `y` in `x.y`, `{ y: 1 }` and `class { y = 1 }`. */
function isMember(node) {
  const up = node.parent;
  if (ts.isPropertyAccessExpression(up)) return up.name === node;
  if (ts.isQualifiedName(up)) return up.right === node;
  if (ts.isBindingElement(up)) return up.propertyName === node;
  if (ts.isShorthandPropertyAssignment(up)) return false;
  if (ts.isJsxAttribute(up) || ts.isJsxNamespacedName(up) || ts.isMetaProperty(up)) return true;
  if (ts.isJsxOpeningLikeElement(up) || ts.isJsxClosingElement(up)) return /^[a-z]/.test(node.text);
  if (ts.isLabeledStatement(up) || ts.isBreakOrContinueStatement(up)) return true;
  if (ts.isNamedTupleMember(up) || ts.isImportTypeNode(up)) return true;
  if (ts.isImportSpecifier(up) || (ts.isExportSpecifier(up) && up.parent.parent.moduleSpecifier))
    return true;
  if (ts.isExportSpecifier(up)) return up.propertyName !== undefined && up.name === node;
  return (
    (ts.isClassElement(up) ||
      ts.isTypeElement(up) ||
      ts.isPropertyAssignment(up) ||
      ts.isEnumMember(up)) &&
    up.name === node
  );
}

/** Whether a name is only there for the types: nothing of it is left when the game is built. */
export function isInType(node) {
  for (let at = node; at.parent; at = at.parent) {
    if (ts.isHeritageClause(at.parent)) {
      const isClass = ts.isClassLike(at.parent.parent);
      return !isClass || at.parent.token === ts.SyntaxKind.ImplementsKeyword;
    }
    if (ts.isTypeNode(at) && !ts.isExpressionWithTypeArguments(at)) return true;
    if (isTypeOnly(at)) return true;
    if (ts.isStatement(at)) return false;
  }
  return false;
}

/** Calls `see` for every name in a piece of code. */
export function eachName(node, see) {
  if (ts.isIdentifier(node)) see(node);
  ts.forEachChild(node, (inner) => eachName(inner, see));
}

/** The names that a statement declares: more than one for `const [A, B] = …`. */
export function namesOf(node) {
  if (!ts.isVariableStatement(node)) return node.name?.text ? [node.name.text] : [];
  const inside = (name) =>
    ts.isIdentifier(name)
      ? [name.text]
      : name.elements.flatMap((one) => (ts.isOmittedExpression(one) ? [] : inside(one.name)));
  return node.declarationList.declarations.flatMap((one) => inside(one.name));
}

/** An `import … from`, an `import "…"` or an `export … from`. */
export const isWay = (node) =>
  ts.isImportDeclaration(node) ||
  (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined);

/** What a way takes: its names one by one. Undefined when it takes all, one without a name, or nothing: then it is a whole. */
export function elementsOf(way) {
  if (ts.isExportDeclaration(way)) {
    return way.exportClause && ts.isNamedExports(way.exportClause)
      ? [...way.exportClause.elements]
      : undefined;
  }
  const clause = way.importClause;
  const named = clause?.namedBindings;
  return clause && !clause.name && named && ts.isNamedImports(named)
    ? [...named.elements]
    : undefined;
}

/** Everything that an import brings in, one by one, of any form. An `import "./x.css"` brings nothing. */
export function bringsOf(way) {
  const elements = elementsOf(way);
  if (elements) return elements;
  if (ts.isExportDeclaration(way)) return way.exportClause ? [way.exportClause] : [];
  const clause = way.importClause;
  if (!clause) return [];
  const named = clause.namedBindings;
  const others = named ? (ts.isNamedImports(named) ? named.elements : [named]) : [];
  return clause.name ? [clause, ...others] : [...others];
}

const OF_VI = new Set("mock doMock unmock doUnmock importActual importMock".split(" "));
/** The texts in a piece of code that are a path to a file: `import("…")`, `vi.mock("…")`, `new URL("…", import.meta.url)`. */
export function pathsIn(node) {
  const found = [];
  const visit = (at) => {
    if (ts.isImportTypeNode(at) && ts.isLiteralTypeNode(at.argument))
      found.push(at.argument.literal);
    if (ts.isCallExpression(at) || ts.isNewExpression(at)) {
      const [first, second] = at.arguments ?? [];
      const callee = at.expression;
      const isVi =
        ts.isPropertyAccessExpression(callee) &&
        callee.expression.getText() === "vi" &&
        OF_VI.has(callee.name.text);
      const isURL = callee.getText() === "URL" && second?.getText() === "import.meta.url";
      const isImport = callee.kind === ts.SyntaxKind.ImportKeyword;
      if (first && ts.isStringLiteralLike(first) && (isVi || isURL || isImport)) found.push(first);
    }
    ts.forEachChild(at, visit);
  };
  visit(node);
  return found.filter(({ text }) => text.startsWith("."));
}

/** The statements of a file in three: what is above everything, the ways, and the code. */
export function partsOf(source) {
  const ways = source.statements.filter(isWay);
  const code = source.statements.filter((node) => !isWay(node));
  if (ways.some((way) => way.moduleSpecifier.text === ""))
    fail(`An empty path in ${source.fileName}`);
  return { ways, code };
}
