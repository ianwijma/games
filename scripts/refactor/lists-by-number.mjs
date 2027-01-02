// Takes lists apart by number, in the code that runs often. `const [dx, dy] = [a, b]` makes the browser walk through a list, step by step, and
// in code that is not warm yet that is slow. Written as two lines there is no list at all.
//
//   node scripts/refactor/lists-by-number.mjs                 rewrites the files of its list. A second run changes nothing
//   node scripts/refactor/lists-by-number.mjs --check         red when there is a place in those files that it would rewrite
//   node scripts/refactor/lists-by-number.mjs --dry           only says what it would do
//   node scripts/refactor/lists-by-number.mjs --left          and every place that it leaves as it is, with why
//   node scripts/refactor/lists-by-number.mjs map/poly.ts     other files or folders, counted from `src/`
//
//   --to <folder>   writes to that copy of `src/` instead, to measure something
//
// It reads the code as a tree, with its types, and only changes the text of the places themselves. So comments and types stay. What it writes:
//
//   const [x, y] = [a, b];            const x = a; const y = b;
//   const [x, y] = at(k);             const xy = at(k); const x = xy[0]; const y = xy[1];
//   const [x, y] = there ? [a, b] : [c, d];     const x = there ? a : c; const y = there ? b : d;
//   [a, b] = [b, a];                  const wasA = a; a = b; b = wasA;
//   [a, b] = [b + 1, a + 1];          const nextA = b + 1; b = a + 1; a = nextA;
//   ([x, y]: Point) => x * y          (xy: Point) => xy[0] * xy[1]
//   ([x, y]: Point) => { … }          (xy: Point) => { const x = xy[0]; const y = xy[1]; … }
//
// **What it leaves:** loops (`for (const [a, b] of list)`), what runs once when the file loads, whatever is no list (a `Map`, a generator),
// `...rest`, a default inside of a list, a function with a default for one of its parameters, and where a comment would get lost.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import ts from "typescript";

const ROOT = path.resolve(import.meta.dirname, "../..");
const GAME = path.join(ROOT, "games/crime-or-die");
const SRC = path.join(GAME, "src");
const K = ts.SyntaxKind;

/**
 * The 40 files where it counts, of all that run while somebody waits for a city or plays. Chosen on 2027-01-03 by what each place costs the
 * first time: how often it runs, but at most 3,000 times, because after that the browser has made quick code of it. So they are as good as all
 * 155 of `map/` and `traffic/` together. `map/jungle/` is left out on purpose: that is made ahead, in a worker.
 */
export const HOT = [
  ...["draw/bridges.ts", "draw/fringes.ts", "draw/gl.ts", "draw/ground/coast.ts"],
  ...["draw/ground/triangles.ts", "draw/solids.ts", "map/airport.ts", "map/along.ts"],
  ...["map/bends.ts", "map/corridors.ts", "map/farislands.ts", "map/finder.ts"],
  ...["map/golfplan.ts", "map/islands.ts", "map/landings.ts", "map/landmarks/plot.ts"],
  ...["map/lineends.ts", "map/nature.ts", "map/network.ts", "map/places.ts", "map/railway.ts"],
  ...["map/rivers.ts", "map/shops.ts", "map/shore.ts", "map/sports.ts", "map/taken.ts"],
  ...["map/terrain.ts", "map/tidy.ts", "map/trails.ts", "map/transit/buses.ts"],
  ...["map/transit/line.ts", "map/zebras.ts", "play/ground.ts", "play/vessel.ts"],
  ...["traffic/courses.ts", "traffic/ferries.ts", "traffic/line.ts", "traffic/rounds.ts"],
  ...["traffic/track.ts", "traffic/works.ts"],
];

// --- What is what ---

const NUMBERS = /^(Float32|Float64|Int8|Uint8|Int16|Uint16|Int32|Uint32|Uint8Clamped)Array$/;
const isTest = (file) => /\.test\.ts$|(^|\/)test[^/]*\.ts$/.test(file);
const capital = (name) => name[0].toUpperCase() + name.slice(1);

/** Without brackets, and without what only says something about its type. */
function bare(node) {
  let own = node;
  while (ts.isParenthesizedExpression(own) || ts.isAsExpression(own)) own = own.expression;
  return own;
}
const isConst = (type) => type.getText() === "const";
/** A list that is written out, so there is something to put in the place of each name. */
const isWritten = (node, many) =>
  ts.isArrayLiteralExpression(node) &&
  node.elements.length === many &&
  node.elements.every((e) => !ts.isSpreadElement(e) && !ts.isOmittedExpression(e));
const isPlain = (pattern) =>
  pattern.elements.every(
    (e) =>
      ts.isOmittedExpression(e) ||
      (!e.dotDotDotToken && !e.initializer && !ts.isObjectBindingPattern(e.name)),
  );
function* inside(node) {
  yield node;
  const children = [];
  ts.forEachChild(node, (child) => {
    children.push(child);
  });
  for (const child of children) yield* inside(child);
}
const isBlock = (node) =>
  ts.isBlock(node) || ts.isSourceFile(node) || ts.isModuleBlock(node) || ts.isCaseBlock(node);
function above(node, is) {
  let own = node.parent;
  while (own && !is(own)) own = own.parent;
  return own;
}
/** Whether this name is where something is put, and not where it is read. */
function isPut(name) {
  let own = name;
  while (
    ts.isArrayLiteralExpression(own.parent) ||
    ts.isParenthesizedExpression(own.parent) ||
    ts.isNonNullExpression(own.parent)
  )
    own = own.parent;
  const { parent } = own;
  if (ts.isBinaryExpression(parent)) {
    const { kind } = parent.operatorToken;
    return parent.left === own && kind >= K.FirstAssignment && kind <= K.LastAssignment;
  }
  if (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent))
    return parent.operator === K.PlusPlusToken || parent.operator === K.MinusMinusToken;
  return ts.isForOfStatement(parent) && parent.initializer === own;
}

// --- One file ---

/** `says`: what it did, and what it left with why. Gives the new text. */
export function rewritten(file, checker, says = () => {}) {
  const source = file.text;
  /** What stands in the place of a name that is gone: the names of a parameter. */
  const instead = new Map();
  /** Names that were given already, for each block. */
  const given = new Map();

  const symbolOf = (name) =>
    ts.isShorthandPropertyAssignment(name.parent)
      ? checker.getShorthandAssignmentValueSymbol(name.parent)
      : checker.getSymbolAtLocation(name);
  const usesOf = (symbol, within) =>
    [...inside(within)].filter(
      (n) => ts.isIdentifier(n) && !ts.isBindingElement(n.parent) && symbolOf(n) === symbol,
    );

  /** Every list that this can be has these numbers in it. */
  function isList(type, many) {
    const one = (t) => {
      if (checker.isTupleType(t)) {
        const { target } = t;
        return target.hasRestElement || target.elementFlags.length >= many;
      }
      return checker.isArrayType(t) || NUMBERS.test(t.symbol?.name ?? "");
    };
    return type.isUnion() ? type.types.every(one) : one(type);
  }

  /** A name that nothing in this block uses. `names`: of what is taken out of it. */
  function freshName(names, at) {
    const block = above(at, (n) => isBlock(n) || ts.isFunctionLike(n)) ?? file;
    if (!given.has(block)) given.set(block, new Set());
    const taken = given.get(block);
    const own = new Set([...inside(block)].filter(ts.isIdentifier).map((n) => n.text));
    const all = names.slice(0, 3);
    const first =
      all.length === 1 ? `of${capital(all[0])}` : all[0] + all.slice(1).map(capital).join("");
    // Two single letters are one word: `xy`.
    const word = all.length > 1 && all.every((n) => n.length === 1) ? all.join("") : first;
    let name = word;
    for (let k = 2; own.has(name) || taken.has(name); k++) name = `${word}${k}`;
    taken.add(name);
    return name;
  }
  const namesIn = (pattern) =>
    pattern.elements.flatMap((e) => {
      if (ts.isOmittedExpression(e)) return [];
      return ts.isIdentifier(e.name) ? [e.name.text] : namesIn(e.name);
    });

  // --- The text of a piece of code, with everything in it done ---

  function text(node) {
    return textOf(node, node.getStart(file));
  }
  function textOf(node, from) {
    const own = changed(node);
    if (own !== null) return own;
    let [out, at] = ["", from];
    ts.forEachChild(node, (child) => {
      const start = child.getStart(file);
      if (start < at) return;
      out += source.slice(at, start) + text(child);
      at = child.end;
    });
    return out + source.slice(at, node.end);
  }

  const commentsIn = (piece) => {
    const scanner = ts.createScanner(
      ts.ScriptTarget.ES2022,
      false,
      ts.LanguageVariant.Standard,
      piece,
    );
    const found = [];
    for (let t = scanner.scan(); t !== K.EndOfFileToken; t = scanner.scan()) {
      if (t === K.SingleLineCommentTrivia || t === K.MultiLineCommentTrivia)
        found.push(scanner.getTokenText());
    }
    return found.sort().join("\n");
  };
  const lineOf = (node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  /** Counts a place that is done. When a comment would get lost it stays as it is, with all that is in it. */
  function done(kind, node, next) {
    if (/\/[/*]/.test(node.getText(file)) && commentsIn(node.getText(file)) !== commentsIn(next)) {
      says({ kind: "left", why: "a comment would get lost", line: lineOf(node) });
      return source.slice(node.getStart(file), node.end);
    }
    says({ kind, line: lineOf(node) });
    return next;
  }
  const left = (why, node) => {
    says({ kind: "left", why, line: lineOf(node) });
    return null;
  };

  function changed(node) {
    const put = instead.get(node);
    if (put !== undefined) return put;
    if (ts.isVariableStatement(node)) return declared(node);
    if (ts.isVariableDeclarationList(node) && ts.isForStatement(node.parent)) return inFor(node);
    if (ts.isExpressionStatement(node)) return assigned(node);
    if (ts.isFunctionLike(node) && node.body) return taking(node);
    return null;
  }

  // --- Each value by itself ---

  /**
   * What goes to each place of a list: its text, and the code that it is made of. Null when the list has to be there. `typeOf`: what was said of
   * the type of each.
   */
  function valuesOf(init, many) {
    const own = bare(init);
    if (isWritten(own, many)) {
      // `[a, b] as const` and `[a, b] as [number, number]` say something of each.
      let type = null;
      for (let n = init; n !== own; n = n.expression) if (ts.isAsExpression(n)) type ??= n.type;
      if (type && !isConst(type) && !ts.isTupleTypeNode(type)) return null;
      return own.elements.map((e, k) => {
        const whole = text(e);
        if (!type) return { text: whole, from: [e], init: e };
        if (isConst(type)) {
          const needs = ts.isArrayLiteralExpression(e) || ts.isObjectLiteralExpression(e);
          return { text: needs ? `${whole} as const` : whole, from: [e], init: e };
        }
        return { text: `(${whole}) as ${type.elements[k]?.getText(file)}`, from: [e], init: e };
      });
    }
    if (ts.isConditionalExpression(own) && own === init) {
      const { condition, whenTrue, whenFalse } = own;
      const [yes, no] = [valuesOf(whenTrue, many), valuesOf(whenFalse, many)];
      if (!yes || !no) return null;
      // It is asked once for each. So asking changes nothing, and what comes before the last time does not either.
      const before = [...yes.slice(0, -1), ...no.slice(0, -1)].flatMap((v) => v.from);
      if (![condition, ...before].every(isQuiet)) return null;
      const asks = text(condition);
      return yes.map((y, k) => ({
        text: `${asks} ? ${y.text} : ${no[k].text}`,
        from: [condition, ...y.from, ...no[k].from],
      }));
    }
    return null;
  }

  // --- What something does ---

  const isMath = (call) =>
    ts.isPropertyAccessExpression(call.expression) &&
    call.expression.expression.getText(file) === "Math";
  /** Working it out changes nothing and asks nobody: no calls but those of `Math`. */
  const isQuiet = (node) =>
    [...inside(node)].every((n) => {
      if (ts.isCallExpression(n)) return isMath(n);
      if (ts.isNewExpression(n) || ts.isAwaitExpression(n) || ts.isYieldExpression(n)) return false;
      if (ts.isTaggedTemplateExpression(n) || ts.isDeleteExpression(n)) return false;
      if (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n))
        return n.operator !== K.PlusPlusToken && n.operator !== K.MinusMinusToken;
      if (!ts.isBinaryExpression(n)) return true;
      const { kind } = n.operatorToken;
      return kind < K.FirstAssignment || kind > K.LastAssignment;
    });
  /** Whether a function that is called somewhere else could see another value in this name. Never for what is put there once. */
  function isShared(symbol) {
    const [made] = symbol.declarations ?? [];
    if (!made) return true;
    if (ts.getCombinedNodeFlags(made) & ts.NodeFlags.Const) return false;
    const home = above(made, ts.isFunctionLike) ?? file;
    if (home === file) return true;
    return usesOf(symbol, home).some((n) => above(n, ts.isFunctionLike) !== home);
  }
  /** Whether working out `value` can see what was put in `place`. */
  function sees(value, place) {
    const calls = !value.from.every(isQuiet);
    const all = value.from.flatMap((n) => [...inside(n)]);
    if (ts.isIdentifier(place)) {
      const symbol = symbolOf(place);
      if (calls && isShared(symbol)) return true;
      return all.some((n) => ts.isIdentifier(n) && symbolOf(n) === symbol);
    }
    return calls || all.some((n) => isMaybe(n, place));
  }
  const isField = (n) => ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n);
  /** What a field is called, or the number of a place in a list when it is written there. Undefined: that only shows when it runs. */
  const fieldOf = (n) => {
    if (ts.isPropertyAccessExpression(n)) return n.name.text;
    const at = n.argumentExpression;
    return ts.isNumericLiteral(at) || ts.isStringLiteral(at) ? at.text : undefined;
  };
  /** Whether these two can be the same name, or the same field of the same thing. Two names for one thing: nobody knows that here. */
  function isMaybe(a, b) {
    if (ts.isIdentifier(a) && ts.isIdentifier(b)) return symbolOf(a) === symbolOf(b);
    if (!isField(a) || !isField(b)) return false;
    const [one, other] = [fieldOf(a), fieldOf(b)];
    // A place in a list by a number that is worked out is never a name such as `x`.
    const isName = (f) => f !== undefined && !/^\d/.test(f);
    if (one === undefined || other === undefined)
      return !(isName(one) && isNumber(b)) && !(isName(other) && isNumber(a));
    return one === other;
  }
  const isNumber = (n) =>
    ts.isElementAccessExpression(n) &&
    Boolean(checker.getTypeAtLocation(n.argumentExpression).flags & ts.TypeFlags.NumberLike);

  // --- const [x, y] = … ---

  /** A `let` that nobody puts something in again is a `const`, now that it stands alone. */
  function wordFor(name, list) {
    if (list.flags & ts.NodeFlags.Const) return "const";
    const symbol = checker.getSymbolAtLocation(name);
    const home = above(name, ts.isFunctionLike) ?? file;
    return usesOf(symbol, home).some(isPut) ? "let" : "const";
  }
  const SAYS_ITSELF = {
    number: (n) => ts.isNumericLiteral(n) || n.getText(file) === "Infinity",
    string: ts.isStringLiteral,
    boolean: (n) => n.kind === K.TrueKeyword || n.kind === K.FalseKeyword,
  };
  /** `: number`, or nothing when everybody sees that. */
  function typeText(type, init) {
    if (!type) return "";
    const own = type.getText(file);
    return init && SAYS_ITSELF[own]?.(init) ? "" : `: ${own}`;
  }
  /** The type of each place, when it says so by place. Undefined: it says so in another way. */
  function typesOf(type, many) {
    if (!type) return Array(many).fill(null);
    const own = ts.isTypeOperatorNode(type) ? type.type : type;
    if (!ts.isTupleTypeNode(own) || own.elements.length !== many) return undefined;
    const isSimple = own.elements.every((e) => !ts.isRestTypeNode(e) && !ts.isOptionalTypeNode(e));
    return isSimple ? own.elements.map((e) => (ts.isNamedTupleMember(e) ? e.type : e)) : undefined;
  }

  /** The type that a list in between needs, or null when its type cannot be written here. Empty: it knows that itself. */
  function typeBetween(init) {
    const own = bare(init);
    const isMade = (n) => {
      const b = bare(n);
      if (ts.isArrayLiteralExpression(b)) return b === n || !ts.isAsExpression(n);
      if (ts.isConditionalExpression(b)) return isMade(b.whenTrue) || isMade(b.whenFalse);
      if (!ts.isBinaryExpression(b)) return false;
      return isMade(b.left) || isMade(b.right);
    };
    if (own !== init && ts.isAsExpression(init)) return "";
    if (!isMade(init)) return "";
    const type = checker.typeToString(
      checker.getTypeAtLocation(init),
      undefined,
      ts.TypeFormatFlags.NoTruncation,
    );
    return /^[\s[\],|()]*((number|string|boolean|null|undefined|readonly)[\s[\],|()]*)+$/.test(type)
      ? `: ${type}`
      : null;
  }

  /** The lines that take `pattern` out of `from`, the text of a list that can be asked twice. */
  function takes(pattern, from, list, lines) {
    pattern.elements.forEach((e, k) => {
      if (ts.isOmittedExpression(e)) return;
      if (ts.isIdentifier(e.name))
        lines.push(`${list ? wordFor(e.name, list) : "const"} ${e.name.text} = ${from}[${k}];`);
      else takes(e.name, `${from}[${k}]`, list, lines);
    });
  }
  /** All the lists in a pattern are lists, and it asks nothing else of them. */
  const isTaken = (pattern, type) =>
    isPlain(pattern) &&
    isList(type, pattern.elements.length) &&
    pattern.elements.every(
      (e) =>
        ts.isOmittedExpression(e) ||
        ts.isIdentifier(e.name) ||
        isTaken(e.name, checker.getTypeAtLocation(e.name)),
    );

  /** One declaration as lines, or null. */
  function linesOf({ name, type, initializer }, list) {
    if (!isPlain(name)) return left("a default or a rest inside of the list", name);
    const many = name.elements.length;
    const values = valuesOf(initializer, many);
    const types = typesOf(type, many);
    if (values && types) {
      const lines = [];
      for (const [k, e] of name.elements.entries()) {
        const value = values[k];
        // What nobody asks for is still worked out.
        if (ts.isOmittedExpression(e)) return left("a place that nobody takes", name);
        if (ts.isIdentifier(e.name)) {
          const said = typeText(types[k], value.init);
          lines.push(`${wordFor(e.name, list)} ${e.name.text}${said} = ${value.text};`);
          continue;
        }
        if (types[k] || !value.init) return left("a list in a list with a type", name);
        const own = linesOf({ name: e.name, initializer: value.init }, list);
        if (!own) return null;
        lines.push(...own);
      }
      return lines;
    }
    if (!isTaken(name, checker.getTypeAtLocation(initializer))) return left("no list", name);
    const names = namesIn(name);
    // `const [x, y]: Point[] = all as [Point, Point]`: what it was made last says more.
    const isCast = ts.isAsExpression(initializer) && !isConst(initializer.type);
    const said = type && !isCast ? `: ${type.getText(file)}` : typeBetween(initializer);
    if (said === null) return left("the type of the list in between cannot be written", name);
    const own = text(initializer);
    const lines = [];
    if (ts.isIdentifier(initializer) && !type) {
      takes(name, own, list, lines);
      return lines;
    }
    if (names.length === 1 && said === "") {
      const isSimple = ts.isLeftHandSideExpression(initializer);
      takes(name, isSimple ? own : `(${own})`, list, lines);
      return lines;
    }
    const between = freshName(names, name);
    lines.push(`const ${between}${said} = ${own};`);
    takes(name, between, list, lines);
    return lines;
  }

  function declared(node) {
    const list = node.declarationList;
    const has = list.declarations.some((d) => ts.isArrayBindingPattern(d.name) && d.initializer);
    if (!has) return null;
    // This runs once, when the file loads.
    if (!above(node, ts.isFunctionLike)) return left("runs once", node);
    const word = list.flags & ts.NodeFlags.Const ? "const" : "let";
    const lines = [];
    for (const d of list.declarations) {
      const own = ts.isArrayBindingPattern(d.name) ? linesOf(d, list) : [`${word} ${text(d)};`];
      if (!own) return null;
      lines.push(...own);
    }
    return done("declared", node, lines.join("\n"));
  }

  /** `for (let [i, j] = [0, 9]; …)` */
  function inFor(list) {
    if (!list.declarations.some((d) => ts.isArrayBindingPattern(d.name))) return null;
    const all = [];
    for (const d of list.declarations) {
      const values = ts.isArrayBindingPattern(d.name)
        ? isPlain(d.name) && valuesOf(d.initializer, d.name.elements.length)
        : [{ text: text(d) }];
      if (!values || d.type) return left("the head of a loop", list);
      if (!ts.isArrayBindingPattern(d.name)) all.push(values[0].text);
      else if (!d.name.elements.every((e) => e.name && ts.isIdentifier(e.name)))
        return left("the head of a loop", list);
      else all.push(...d.name.elements.map((e, k) => `${e.name.text} = ${values[k].text}`));
    }
    const word = list.flags & ts.NodeFlags.Const ? "const" : "let";
    return done("declared", list, `${word} ${all.join(", ")}`);
  }

  // --- [a, b] = … ---

  const isPlace = (n) =>
    ts.isIdentifier(n) ||
    ((ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) &&
      !n.questionDotToken &&
      isQuiet(n));
  /** All orders of so many, the one that they stand in first. */
  function* ordersOf(all) {
    if (all.length === 0) yield [];
    for (const one of all)
      for (const rest of ordersOf(all.filter((k) => k !== one))) yield [one, ...rest];
  }

  /** What has to be known to find a place. */
  function asksFor(p) {
    if (ts.isIdentifier(p)) return [];
    return ts.isElementAccessExpression(p) ? [p.expression, p.argumentExpression] : [p.expression];
  }
  /** `[a, b] = [b, a]`. Right as well when both are the same place. */
  function swaps(node, places, values) {
    if (places.length !== 2 || !values.every((v) => v.init && isQuiet(v.init))) return null;
    const is = (place, value) => bare(value.init).getText(file) === place.getText(file);
    const [p, q] = places;
    if (!is(p, values[1]) || !is(q, values[0])) return null;
    // `[i, list[i]] = [list[i], i]`: then the second place is another one by then.
    if (sees({ from: asksFor(q) }, p)) return null;
    const was = freshName(ts.isIdentifier(p) ? ["was", p.text] : ["was", "one"], node);
    return [
      `const ${was} = ${values[1].text};`,
      `${text(p)} = ${values[0].text};`,
      `${text(q)} = ${was};`,
    ];
  }

  function assigned(node) {
    const own = bare(node.expression);
    if (!ts.isBinaryExpression(own) || own.operatorToken.kind !== K.EqualsToken) return null;
    if (!ts.isArrayLiteralExpression(own.left)) return null;
    const places = own.left.elements;
    if (!places.every(isPlace)) return left("not a plain place to put it", node);
    const values = valuesOf(own.right, places.length);
    const lines = [];
    let isNamed = false;
    const swapped = values && swaps(node, places, values);
    if (swapped) {
      isNamed = true;
      lines.push(...swapped);
    } else if (values) {
      const all = places.map((_, k) => k);
      /** No two of them are the same place, and finding one needs nothing of what was put in another. Then their order is free. */
      const isApart = places.every((p, k) =>
        places.every((q, j) => j === k || (!isMaybe(p, q) && !sees({ from: asksFor(p) }, q))),
      );
      // `l[k] = f()` looks up `k` before it calls `f`, and with a list that was after it. So what `f` may not change is fine.
      const isStill = (n) =>
        n.kind === K.ThisKeyword ||
        ts.isNumericLiteral(n) ||
        ts.isStringLiteral(n) ||
        (ts.isIdentifier(n) && !isShared(symbolOf(n)));
      const isDirect = (k) => values[k].from.every(isQuiet) || asksFor(places[k]).every(isStill);
      const isSafe = (order) =>
        order.every(
          (k, n) => isDirect(k) && order.slice(0, n).every((j) => !sees(values[k], places[j])),
        );
      // Another order than it was is only for what changes nothing by itself.
      const isFree = isApart && values.every((v) => v.from.every(isQuiet)) && all.length < 7;
      const order = isSafe(all) ? all : isFree ? [...ordersOf(all)].find(isSafe) : undefined;
      if (order) for (const k of order) lines.push(`${text(places[k])} = ${values[k].text};`);
      else {
        // All but the last one wait under a name, until everything is worked out.
        isNamed = true;
        const waits = isApart && isDirect(all.length - 1) ? all.slice(0, -1) : all;
        const names = waits.map((k) => {
          const place = places[k];
          const name = ts.isPropertyAccessExpression(place) ? place.name.text : place.text;
          return freshName(["next", name ?? "one"], node);
        });
        waits.forEach((k, n) => {
          lines.push(`const ${names[n]} = ${values[k].text};`);
        });
        for (const k of all.slice(waits.length))
          lines.push(`${text(places[k])} = ${values[k].text};`);
        waits.forEach((k, n) => {
          lines.push(`${text(places[k])} = ${names[n]};`);
        });
      }
    } else {
      if (!isList(checker.getTypeAtLocation(own.right), places.length))
        return left("no list", node);
      const said = typeBetween(own.right);
      if (said === null) return left("the type of the list in between cannot be written", node);
      isNamed = true;
      const names = places.map((p) => (ts.isPropertyAccessExpression(p) ? p.name.text : p.text));
      const between = freshName(
        names.map((n) => n ?? "one"),
        node,
      );
      lines.push(`const ${between}${said} = ${text(own.right)};`);
      places.forEach((p, k) => {
        lines.push(`${text(p)} = ${between}[${k}];`);
      });
    }
    // Where there was one line there are more, and a name in a `case` belongs to all of them.
    const needs = !isBlock(node.parent) && (!ts.isCaseOrDefaultClause(node.parent) || isNamed);
    return done("assigned", node, needs ? `{\n${lines.join("\n")}\n}` : lines.join("\n"));
  }

  // --- ([x, y]) => … ---

  function taking(node) {
    const isOne = (p) => ts.isArrayBindingPattern(p.name);
    if (!node.parameters.some(isOne)) return null;
    if (node.parameters.some((p) => p.initializer)) return left("a function with a default", node);
    if (node.asteriskToken || ts.isConstructorDeclaration(node)) return left("a generator", node);
    const taken = node.parameters.filter(
      (p) => isOne(p) && !p.dotDotDotToken && isTaken(p.name, checker.getTypeAtLocation(p)),
    );
    if (taken.length === 0) return left("no list", node);
    const { body } = node;
    const lines = [];
    const names = new Map();
    for (const p of taken) {
      const all = namesIn(p.name);
      const plain = p.name.elements.filter((e) => !ts.isOmittedExpression(e));
      const uses = plain.flatMap((e) =>
        ts.isIdentifier(e.name) ? [usesOf(checker.getSymbolAtLocation(e.name), body)] : [null],
      );
      // In one short line each name can be where it is used.
      const isShort =
        !ts.isBlock(body) &&
        uses.every((u) => u && u.length <= 2 && !u.some(isPut)) &&
        uses.flat().length <= 4;
      if (isShort) {
        const isAlone = all.length === 1 && taken.every((q) => namesIn(q.name).length === 1);
        const name = isAlone ? all[0] : freshName(all, p.name);
        names.set(p, name);
        p.name.elements.forEach((e, k) => {
          if (ts.isOmittedExpression(e)) return;
          for (const n of usesOf(checker.getSymbolAtLocation(e.name), body)) {
            if (!ts.isShorthandPropertyAssignment(n.parent)) instead.set(n, `${name}[${k}]`);
            else instead.set(n.parent, `${n.text}: ${name}[${k}]`);
          }
        });
        continue;
      }
      const name = freshName(all, p.name);
      names.set(p, name);
      const list = { flags: 0 };
      takes(p.name, name, list, lines);
    }
    // All up to the body, with the new names in it.
    let [out, at] = ["", node.getStart(file)];
    for (const p of node.parameters) {
      out += source.slice(at, p.getStart(file));
      out += names.has(p) ? names.get(p) + source.slice(p.name.end, p.end) : text(p);
      at = p.end;
    }
    out += source.slice(at, body.getStart(file));
    const inner = text(body);
    if (lines.length === 0) out += inner;
    else if (ts.isBlock(body))
      out += `{\n${lines.join("\n")}\n${inner.slice(1).replace(/^\s*\n/, "")}`;
    else out += `{\n${lines.join("\n")}\nreturn ${inner};\n}`;
    return done("parameter", node, out);
  }

  const start = file.getStart(file);
  return source.slice(0, start) + textOf(file, start) + source.slice(file.end);
}

// --- All of them ---

/** The game as one program, with its types. */
export function programOf() {
  const config = ts.readConfigFile(path.join(GAME, "tsconfig.json"), ts.sys.readFile);
  const { options, fileNames } = ts.parseJsonConfigFileContent(config.config, ts.sys, GAME);
  return ts.createProgram(fileNames, options);
}
/** Files and folders by what somebody typed, counted from `src/`. */
export function filesIn(names) {
  return names.flatMap((name) => {
    const at = path.join(SRC, name);
    if (!existsSync(at))
      throw new Error(
        `There is no ${name}. Moved or cut? Then \`HOT\` in this program needs its new name`,
      );
    if (!statSync(at).isDirectory()) return [name];
    return readdirSync(at, { recursive: true })
      .map((file) => path.posix.join(name, file.replaceAll("\\", "/")))
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".d.ts") && !isTest(file))
      .sort();
  });
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      ...{ dry: { type: "boolean", default: false }, left: { type: "boolean", default: false } },
      ...{ check: { type: "boolean", default: false }, to: { type: "string" } },
    },
  });
  const isDry = values.dry || values.check;
  const names = filesIn(positionals.length > 0 ? positionals : HOT);
  const program = programOf();
  const checker = program.getTypeChecker();
  const count = {};
  const written = [];
  const slow = [];
  for (const name of names) {
    const file = program.getSourceFile(path.join(SRC, name));
    if (!file) throw new Error(`The game has no ${name}`);
    const next = rewritten(file, checker, ({ kind, why, line }) => {
      const key = why ? `${kind}: ${why}` : kind;
      count[key] = (count[key] ?? 0) + 1;
      if (why && values.left) console.log(`${name}:${line}  ${why}`);
      if (!why && values.check) slow.push(`games/crime-or-die/src/${name}:${line}`);
    });
    if (next === file.text) continue;
    const to = path.join(values.to ? path.resolve(values.to) : SRC, name);
    written.push(to);
    if (!isDry) writeFileSync(to, next);
  }
  if (values.check) {
    if (slow.length === 0)
      return console.log(`No list is taken apart in ${names.length} hot files`);
    console.error(`A list is taken apart in code that runs very often, and that is slow:`);
    for (const place of slow) console.error(`  ${place}`);
    console.error(
      "Write `const x = a; const y = b;`, or run `node scripts/refactor/lists-by-number.mjs`: it does that for you.",
    );
    process.exitCode = 1;
    return;
  }
  if (!isDry && !values.to && written.length > 0) {
    const biome = path.join(ROOT, "node_modules/.bin/biome");
    execFileSync(biome, ["format", "--write", ...written], { cwd: ROOT, stdio: "inherit" });
  }
  console.log(`${written.length} of ${names.length} files ${isDry ? "would change" : "changed"}`);
  for (const [key, n] of Object.entries(count).sort(([, a], [, b]) => b - a))
    console.log(`${String(n).padStart(6)}  ${key}`);
}
if (import.meta.main) main();
