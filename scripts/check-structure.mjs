// Guards how the files of Crime or Die hang together, see docs/crime-or-die/refactor/decisions.md.
//
//   node scripts/check-structure.mjs            red when something is wrong that was not wrong before
//   node scripts/check-structure.mjs --list     also shows every circle, with types too, and all big files
//   node scripts/check-structure.mjs --allowed  prints what "allowed" in structure.json should be today
//
// The rules are in games/crime-or-die/structure.json. What is wrong today is in there under "allowed". That list may
// only get shorter: take a line out when its import is gone, and never add one.
//
// Red:     a folder that takes a value from a folder it may not use; the same for what the host loads; a circle of
//          files that take values from each other; a file that changes another file when it loads.
// Counted: the same with types only, and the biggest files.
//
// Tests are left out, and so are their helpers (`test*.ts`): nothing in the game imports them.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const CODE = /(?<!\.d)\.tsx?$/;
const TEST = /(^|\/)test[^/]*$|\.test\.tsx?$/;

/** The code of the game by name: `play/town.ts` for what is in `src`, and `cli/page.ts`. */
export function read(game) {
  const files = new Map();
  for (const [dir, before] of [
    ["src", ""],
    ["cli", "cli/"],
  ]) {
    for (const found of readdirSync(path.join(game, dir), { recursive: true }).sort()) {
      const name = before + found.split(path.sep).join("/");
      if (!CODE.test(name) || TEST.test(name)) continue;
      files.set(name, readFileSync(path.join(game, dir, found), "utf8"));
    }
  }
  return files;
}

// --- What a file imports

/**
 * The imports of one file, as `{ to, line, kind }`:
 * - "value": the other file loads first. `import { type A } from` counts too: with `verbatimModuleSyntax` it still loads.
 * - "type": gone when the game is built.
 * - "lazy": `import()`, so only when somebody asks.
 */
export function importsOf(source) {
  const found = [];
  const add = (node, to, kind) => {
    if (to && ts.isStringLiteralLike(to))
      found.push({ to: to.text, line: lineOf(source, node), kind });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      add(node, node.moduleSpecifier, node.importClause?.isTypeOnly ? "type" : "value");
    } else if (ts.isExportDeclaration(node)) {
      add(node, node.moduleSpecifier, node.isTypeOnly ? "type" : "value");
    } else if (ts.isImportTypeNode(node)) {
      add(node, node.argument.literal, "type");
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node, node.arguments[0], "lazy");
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const lineOf = (source, node) =>
  source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

/** Which file an import means, or undefined for a package, a style sheet and what is not code of the game. */
function target(files, from, to) {
  if (!to.startsWith(".")) return undefined;
  // `cli` stands next to `src`, so its imports name `src` and those of the game do not.
  const real = (name) => (name.startsWith("cli/") ? name : `src/${name}`);
  const at = path.posix.join(path.posix.dirname(real(from)), to).replace(/^src\//, "");
  return [at, `${at}.ts`, `${at}.tsx`, `${at}/index.ts`, `${at}/index.tsx`].find((f) =>
    files.has(f),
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

// --- What a file does to another file when it loads

const CHANGES = new Set(
  "push unshift splice pop shift sort reverse fill copyWithin set add delete clear".split(" "),
);
const LOOPS = new Set(
  "forEach map flatMap filter reduce some every find findIndex from".split(" "),
);
const ON_OBJECT = new Set("assign defineProperty defineProperties setPrototypeOf set".split(" "));

/**
 * Where a file changes something of another file of the game while it loads, as `{ to, line, code }`. It sees, in code
 * that runs right away: `theirs.x = 1`, `LIST.push(x)`, `Object.assign(theirs, x)`, and `tell(x)` when nobody uses what
 * that gives. It follows loops, `forEach` and the like, and functions of the file itself that are called there.
 *
 * It cannot see: `const x = tell(y)`, a change through another name (`const l = LIST`), a change inside a function of
 * another file whose answer is used, and what is told to a package.
 */
export function changesOnLoad(source) {
  const theirs = new Map();
  const own = new Map();
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node) && node.moduleSpecifier.text.startsWith(".")) {
      for (const name of namesIn(node)) theirs.set(name, node.moduleSpecifier.text);
    } else if (ts.isFunctionDeclaration(node) && node.name) {
      own.set(node.name.text, node);
    } else if (ts.isVariableStatement(node)) {
      for (const { name, initializer } of node.declarationList.declarations) {
        if (initializer && isFunction(initializer)) own.set(name.text, initializer);
      }
    }
  }
  const found = [];
  const entered = new Set();

  /** `loud`: a call that nobody uses the answer of is there for what it changes. */
  const walk = (node, known, loud) => {
    if (ts.isTypeNode(node) || isFunction(node)) return;
    if (ts.isClassLike(node)) {
      for (const m of node.members) {
        if (ts.isClassStaticBlockDeclaration(m)) walk(m.body, known, loud);
        else if (ts.isPropertyDeclaration(m) && m.initializer && isStatic(m)) {
          walk(m.initializer, known, loud);
        }
      }
      return;
    }
    const report = (what) => {
      const to = known.get(rootOf(what));
      if (!to) return;
      const code = node.getText(source).split("\n")[0].slice(0, 60);
      found.push({ to, line: lineOf(source, node), code });
    };
    if (ts.isBinaryExpression(node) && isAssignment(node.operatorToken.kind)) report(node.left);
    else if (ts.isDeleteExpression(node)) report(node.expression);
    else if (
      (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
      (node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken)
    ) {
      report(node.operand);
    } else if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = bare(node.expression);
      const method = ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
      const args = node.arguments ?? [];
      const object = method && ts.isIdentifier(callee.expression) ? callee.expression.text : "";
      if (["Object", "Reflect"].includes(object) && ON_OBJECT.has(method) && args[0]) {
        report(args[0]);
      } else if (CHANGES.has(method) || (loud && isUnused(node) && !LOOPS.has(method))) {
        report(callee);
      }
      const enter = (fn) => {
        const body = isFunction(fn) ? fn : ts.isIdentifier(fn) ? own.get(fn.text) : undefined;
        if (!body?.body || entered.has(body)) return;
        entered.add(body);
        const inside = new Map(known);
        for (const name of namesIn(body)) inside.delete(name);
        const keeps = fn === callee ? isUnused(node) : method === "forEach";
        walk(body.body, inside, loud && keeps);
        entered.delete(body);
      };
      enter(callee);
      if (LOOPS.has(method)) for (const arg of args) enter(bare(arg));
    }
    ts.forEachChild(node, (child) => walk(child, known, loud));
  };
  for (const node of source.statements) walk(node, theirs, true);
  return found;
}

const isFunction = (node) => ts.isFunctionLike(node) && !ts.isTypeNode(node);
const isStatic = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword);
const isAssignment = (kind) =>
  kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;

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

/** The name in front: `list` of `list.of[2].cars`. */
function rootOf(node) {
  let at = bare(node);
  while (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)) {
    at = bare(at.expression);
  }
  return ts.isIdentifier(at) ? at.text : undefined;
}

/** Every name that this import, or this function and what is in it, gives to something. */
function namesIn(node) {
  const names = [];
  const visit = (at) => {
    const gives =
      ts.isImportClause(at) ||
      ts.isImportSpecifier(at) ||
      ts.isNamespaceImport(at) ||
      ts.isParameter(at) ||
      ts.isVariableDeclaration(at) ||
      ts.isBindingElement(at);
    if (gives && at.name && ts.isIdentifier(at.name)) names.push(at.name.text);
    ts.forEachChild(at, visit);
  };
  visit(node);
  return names;
}

/** Whether what this gives is thrown away. */
function isUnused(node) {
  const up = node.parent;
  if (ts.isExpressionStatement(up)) return true;
  if (ts.isArrowFunction(up)) return up.body === node;
  if (ts.isConditionalExpression(up)) return up.condition !== node && isUnused(up);
  if (ts.isBinaryExpression(up)) {
    const { kind } = up.operatorToken;
    if (kind === ts.SyntaxKind.CommaToken) return up.left === node || isUnused(up);
    const maybe = [
      ts.SyntaxKind.AmpersandAmpersandToken,
      ts.SyntaxKind.BarBarToken,
      ts.SyntaxKind.QuestionQuestionToken,
    ];
    return maybe.includes(kind) && up.right === node && isUnused(up);
  }
  if (ts.isVoidExpression(up)) return true;
  return (ts.isParenthesizedExpression(up) || ts.isAwaitExpression(up)) && isUnused(up);
}

// --- The rules

const folderOf = (file) => (file.includes("/") ? file.slice(0, file.indexOf("/")) : ".");

/** Everything the guard knows about these files. */
export function look(files, rules) {
  const edges = [];
  const changes = [];
  for (const [file, text] of files) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const seen = new Set();
    for (const { to: spec, line, kind } of importsOf(source)) {
      const to = target(files, file, spec);
      if (!to || seen.has(`${kind} ${to}`)) continue;
      seen.add(`${kind} ${to}`);
      edges.push({ from: file, to, line, kind });
    }
    for (const { to: spec, line, code } of changesOnLoad(source)) {
      const to = target(files, file, spec);
      if (to) changes.push({ from: file, to, line, code });
    }
  }
  const values = edges.filter((e) => e.kind === "value");
  const types = edges.filter((e) => e.kind === "type");

  // A folder that is not in the list is a low one: everybody may use it, and it uses nothing.
  const mayUse = (from, to) => {
    const own = rules.folders[from] ?? [];
    return from === to || own.includes("*") || own.includes(to) || !(to in rules.folders);
  };
  const isWrong = ({ from, to }) => !mayUse(folderOf(from), folderOf(to));

  const { start, never } = rules.host;
  const host = new Set([start]);
  const hostTakes = [];
  for (const file of host) {
    for (const e of values) {
      if (e.from !== file) continue;
      if (never.includes(folderOf(e.to))) hostTakes.push(e);
      else host.add(e.to);
    }
  }

  const circles = circlesOf(values);
  const inCircles = circles.map((circle) => {
    const own = new Set(circle);
    return values.filter((e) => own.has(e.from) && own.has(e.to));
  });
  return {
    files,
    changes,
    circles,
    inCircles,
    hostStarts: files.has(start),
    hostTakes: hostTakes.filter((e) => !isWrong(e)),
    wrongWay: values.filter(isWrong),
    wrongTypes: types.filter(isWrong),
    withTypes: circlesOf([...values, ...types]),
    sizes: [...files]
      .map(([file, text]) => ({ file, lines: text.split("\n").length - 1 }))
      .sort((a, b) => b.lines - a.lines),
  };
}

/** What `allowed` in structure.json should be for these files, in its three parts. */
export function allowedOf(seen) {
  const list = (edges) => {
    const by = {};
    for (const { from, to } of [...edges].sort((a, b) => (a.from < b.from ? -1 : 1))) {
      by[from] ??= [];
      if (!by[from].includes(to)) by[from].push(to);
    }
    for (const to of Object.values(by)) to.sort();
    return by;
  };
  return {
    wrongWay: list([...seen.wrongWay, ...seen.hostTakes]),
    circles: list(seen.inCircles.flat()),
    changesOnLoad: list(seen.changes),
  };
}

/** What is wrong and was not allowed, and which allowed lines are no longer needed. */
export function judge(seen, rules) {
  const { allowed, folders, host } = rules;
  const isNew = (part) => (e) => !allowed[part][e.from]?.includes(e.to);
  const problems = [];
  const at = (e) => `${e.from}:${e.line}`;

  if (!seen.hostStarts) {
    problems.push(`${host.start} is gone. Name the file the host starts with, under "host".`);
  }
  for (const e of seen.wrongWay.filter(isNew("wrongWay"))) {
    const from = folderOf(e.from);
    const may = folders[from];
    problems.push(
      `${at(e)} takes a value from ${e.to}, the wrong way.\n` +
        (may
          ? `    ${from}/ may use: ${may.join(", ") || "nothing"}.`
          : `    ${from}/ is not under "folders", so it may use nothing. Say there what it may use.`) +
        ` Move what it needs to a folder both may use.`,
    );
  }
  for (const e of seen.hostTakes.filter(isNew("wrongWay"))) {
    problems.push(
      `${at(e)} takes a value from ${e.to}, and the host loads that file.\n` +
        `    The host runs without a screen: nothing from ${host.never.join(", ")}.` +
        ` Move what it needs to a lower folder.`,
    );
  }
  for (const inside of seen.inCircles) {
    const shown = new Set();
    for (const e of inside.filter(isNew("circles"))) {
      const circle = around(e, inside);
      const name = circle
        .map((c) => c.from)
        .sort()
        .join();
      // One import can close many circles. A few are enough to find it.
      if (shown.has(name) || shown.size === 3) continue;
      shown.add(name);
      problems.push(
        `A new circle of ${circle.length} files that take values from each other:\n` +
          circle
            .map((c) => `    ${at(c)} imports ${c.to}${isNew("circles")(c) ? "" : " (was there)"}`)
            .join("\n") +
          "\n    Cut one: move what both need to a small file of its own, or write `import type`.",
      );
    }
  }
  for (const e of seen.changes.filter(isNew("changesOnLoad"))) {
    problems.push(
      `${at(e)} changes ${e.to} when it loads: ${e.code}\n` +
        "    Then the order of loading counts. Write the list by hand, or call it where the game is put together.",
    );
  }

  const now = allowedOf(seen);
  const over = [];
  for (const [part, by] of Object.entries(allowed)) {
    for (const [from, all] of Object.entries(by)) {
      for (const to of all) {
        if (!now[part][from]?.includes(to)) over.push(`${part}: ${from} -> ${to}`);
      }
    }
  }
  return { problems, over };
}

// --- The report

const count = (circles) => `${circles.length} with ${circles.flat().length} files`;

function report(seen, all) {
  const out = [
    `Structure of Crime or Die: ${seen.files.size} files, nothing new is wrong.`,
    `  Values the wrong way:       ${seen.wrongWay.length + seen.hostTakes.length} (allowed for now)`,
    `  Circles of values:          ${count(seen.circles)} (allowed for now)`,
    `  Files changed on load:      ${seen.changes.length} (allowed for now)`,
    `  Types the wrong way:        ${seen.wrongTypes.length} (only counted)`,
    `  Circles, with types too:    ${count(seen.withTypes)} (only counted)`,
    `  Files over 1,000 lines:     ${seen.sizes.filter((s) => s.lines > 1000).length} (only counted)`,
  ];
  if (all) {
    for (const e of seen.wrongTypes) out.push(`Type the wrong way: ${e.from}:${e.line} ${e.to}`);
    for (const c of seen.circles) out.push(`Circle of values, ${c.length}: ${c.join(" ")}`);
    for (const c of seen.withTypes) out.push(`Circle with types, ${c.length}: ${c.join(" ")}`);
  }
  const big = all ? seen.sizes.filter((s) => s.lines > 1000) : seen.sizes.slice(0, 5);
  out.push(`  The biggest: ${big.map((s) => `${s.file} ${s.lines}`).join(", ")}`);
  return out.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const game = path.resolve(import.meta.dirname, "../games/crime-or-die");
  const rules = JSON.parse(readFileSync(path.join(game, "structure.json"), "utf8"));
  const seen = look(read(game), rules);
  if (process.argv.includes("--allowed")) {
    console.log(JSON.stringify(allowedOf(seen), null, 2));
    process.exit(0);
  }
  const { problems, over } = judge(seen, rules);
  if (problems.length > 0) {
    console.error(
      `The structure of Crime or Die got worse (files are in games/crime-or-die/src):\n\n${problems.join("\n\n")}\n\n` +
        "The rules are in games/crime-or-die/structure.json. Do not add a line under allowed: that list only gets shorter.",
    );
    process.exit(1);
  }
  console.log(report(seen, process.argv.includes("--list")));
  if (over.length > 0) {
    console.log(
      `Better than before. Take these lines out of "allowed" in games/crime-or-die/structure.json:\n  ${over.join("\n  ")}`,
    );
  }
}
