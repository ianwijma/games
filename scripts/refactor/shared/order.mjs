// The proof that loading the files in another order changes nothing.
//
// Every file of the game is taken as the first one that loads, tests too, and worked out is which files run then and in which
// order. That covers the page, the worker of the host, the map maker, the command line and each test. Two things must hold:
//   1. No file reads a value of a file that did not run yet. With each first file, every read of every file that loads is held
//      against the order. What a file reads while it loads is followed into each function and class that it calls or hands to a
//      call, in whichever file and package, and then all that stands in those is counted, also a method that nobody calls. So
//      is every other statement at the top of a file that names the thing, such as `LIST.push(new X())`.
//      Where that stops: types are not asked, so what a function puts into a list or a `let` is not known (`add(x)`, and
//      later `list[0].go()`), nor what a package of others does.
//      What a file reads of itself is as it was, because its statements keep their order. But not in a file that got code: there
//      no statement may read something that is made below it, unless it did so before in the same old file.
//   2. The loud files run in the same order as before, and all of them. Loud is a style sheet, and a file that touches something
//      outside of the game while it loads: a global that is no plain calculation, or a package. A quiet file only makes its own
//      things. Whether it runs sooner, later or not at all, nobody can see. That a file changes no other file while it loads is
//      what `scripts/check-structure.mjs` guards: "Files changed on load" is zero.
import ts from "typescript";
import { fail, isOurs } from "./files.mjs";
import { codeOf, isInType, isWay, namesOf, targetIn, wayTo } from "./tree.mjs";

/** Globals that only calculate, or make something of their own. */
const PLAIN = new Set(
  (
    "Array ArrayBuffer BigInt Boolean DataView Date Error Float32Array Float64Array Infinity Int16Array Int32Array Int8Array " +
    "Intl JSON Map Math NaN Number Object Promise Proxy RangeError Reflect RegExp Set String Symbol TextDecoder TextEncoder " +
    "TypeError URL URLSearchParams Uint16Array Uint32Array Uint8Array Uint8ClampedArray WeakMap WeakRef WeakSet arguments " +
    "isFinite isNaN parseFloat parseInt structuredClone undefined"
  ).split(" "),
);

/** What each file loads, in the order of its imports: other files of the game, and style sheets. */
export function loadsOf(code) {
  const loads = new Map();
  for (const [file, source] of code.sources) {
    const list = [];
    for (const node of source.statements) {
      if (!isWay(node)) continue;
      if (ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly) continue;
      const { text } = node.moduleSpecifier;
      const to = targetIn(code.files, file, text) ?? wayTo(code.files, file, text);
      if (code.files.has(to) || to.endsWith(".css")) list.push(to);
    }
    loads.set(file, list);
  }
  return loads;
}

/** The order in which files run when this one is loaded first: what a file imports runs before it, in the order it says. */
export function orderFrom(first, loads) {
  const seen = new Set([first]);
  const order = [];
  const open = [[first, 0]];
  while (open.length > 0) {
    const top = open.at(-1);
    const next = loads.get(top[0])?.[top[1]++];
    if (next === undefined) {
      order.push(top[0]);
      open.pop();
    } else if (!seen.has(next)) {
      seen.add(next);
      open.push([next, 0]);
    }
  }
  return order;
}

/** Groups of files that all load each other. */
export function circlesOf(loads) {
  const [index, low, stack, open, found] = [new Map(), new Map(), [], new Set(), []];
  const visit = (file) => {
    index.set(file, index.size);
    low.set(file, index.get(file));
    stack.push(file);
    open.add(file);
    for (const to of loads.get(file) ?? []) {
      if (!index.has(to)) visit(to);
      if (open.has(to)) low.set(file, Math.min(low.get(file), low.get(to)));
    }
    if (low.get(file) !== index.get(file)) return;
    const group = stack.splice(stack.indexOf(file));
    for (const one of group) open.delete(one);
    if (group.length > 1) found.push(group.sort());
  };
  for (const file of loads.keys()) if (!index.has(file)) visit(file);
  return found;
}

/**
 * What every file reads of others while it loads, and why it is loud, if it is. `reads`: `{ file, name, by }`, without functions
 * made with `function`: those are there before any file runs. `ahead`: what it reads of itself before the statement that makes it,
 * as `{ in, name, by }`, with the statement that reads it.
 */
export function atLoad(code) {
  const out = new Map();
  /** What stands in the declaration of a thing: all names in it that are values. Kept, because many files ask it. */
  const inside = new Map();
  const partOf = (node) =>
    ts.isBindingElement(node) ? ts.findAncestor(node, ts.isVariableDeclaration) : node;
  const namesIn = (node) => {
    if (inside.has(node)) return inside.get(node);
    const list = new Map();
    const visit = (at) => {
      if (ts.isTypeNode(at) && !ts.isExpressionWithTypeArguments(at)) return;
      if (isWay(at) || ts.isInterfaceDeclaration(at) || ts.isTypeAliasDeclaration(at)) return;
      if (ts.isIdentifier(at)) add(at);
      ts.forEachChild(at, visit);
    };
    const add = (at) => {
      if (isInType(at)) return;
      const what = code.meaningOf(at);
      if (!what || what.kind === "local" || (what.kind === "brought" && what.type)) return;
      if (what.kind === "global" && PLAIN.has(what.real)) return;
      list.set(what.made?.node ?? `${what.via} ${what.real}`, what);
    };
    visit(node);
    inside.set(node, [...list.values()]);
    return inside.get(node);
  };

  /** All names in the loose statements at the top of its file that name this thing too, such as `LIST.push(new X())`. */
  const loose = new Map();
  const besideOf = (part) => {
    const source = part.getSourceFile();
    if (!loose.has(source)) {
      const isLoose = (node) =>
        !isWay(node) &&
        !ts.isVariableStatement(node) &&
        !ts.isFunctionDeclaration(node) &&
        !ts.isClassDeclaration(node) &&
        !ts.isInterfaceDeclaration(node) &&
        !ts.isTypeAliasDeclaration(node) &&
        !ts.isExportDeclaration(node);
      loose.set(source, source.statements.filter(isLoose).map(namesIn));
    }
    return loose
      .get(source)
      .filter((names) => names.some(({ made }) => made && partOf(made.node) === part))
      .flat();
  };

  for (const [file, source] of code.sources) {
    const reads = new Map();
    const loud = new Set();
    const entered = new Set();
    const ahead = new Map();
    /** The statement that runs now. */
    let at;
    const readsOwn = (node, name, by) => {
      const made = ts.findAncestor(node, ({ parent }) => parent === source);
      if (!made || made.pos <= at.pos) return;
      const key = `${nameOf(at)} ${name}`;
      if (!ahead.has(key)) ahead.set(key, { in: nameOf(at), name, by });
    };
    let waits = false;
    const use = (what, enters, by) => {
      if (what.kind === "global") {
        if (!PLAIN.has(what.real)) loud.add(what.real);
        return;
      }
      if (what.kind === "brought" && what.type) return;
      // `import * as x`, handed to a call: then all of that file counts.
      const node = what.made?.node ?? (what.real === "*" ? code.sources.get(what.to) : undefined);
      if (!node) {
        // A package of others, or data such as a list in JSON. Only a call can do something.
        if (enters && !/^[a-z]+\/.*\//.test(what.via)) loud.add(what.via);
        return;
      }
      const isWhole = ts.isSourceFile(node);
      if (what.file !== file && !isWhole && !ts.isFunctionDeclaration(node)) {
        const key = `${what.file} ${what.real}`;
        if (!reads.has(key)) reads.set(key, { file: what.file, name: what.real, by });
      }
      if (what.file === file && !isWhole && !ts.isFunctionDeclaration(node))
        readsOwn(node, what.real, by);
      const part = isWhole ? node : partOf(node);
      if (!enters || entered.has(part)) return;
      entered.add(part);
      for (const one of namesIn(part)) use(one, true, by);
      for (const one of besideOf(part)) use(one, true, by);
    };

    /** The code that runs while the file loads. `called`: it is part of a call, so a function in it can run. */
    const run = (node, called) => {
      if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
      if (ts.isAwaitExpression(node)) waits = true;
      if (isWay(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
      if (ts.isIdentifier(node)) {
        const what = isInType(node) ? undefined : code.meaningOf(node);
        if (what && what.kind !== "local" && !isOwnName(node)) use(what, called, node.text);
        return;
      }
      if (ts.isFunctionLike(node)) {
        if (called) for (const one of namesIn(node)) use(one, true, "a function in a call");
        return;
      }
      if (ts.isClassLike(node)) {
        if (called) for (const one of namesIn(node)) use(one, true, "a class in a call");
        for (const clause of node.heritageClauses ?? []) run(clause, true);
        for (const member of node.members) {
          const isStatic = member.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword);
          if (ts.isClassStaticBlockDeclaration(member)) run(member.body, false);
          else if (ts.isPropertyDeclaration(member) && isStatic && member.initializer)
            run(member.initializer, false);
        }
        return;
      }
      if (ts.isExportDeclaration(node)) return;
      const goes =
        called ||
        ts.isCallExpression(node) ||
        ts.isNewExpression(node) ||
        ts.isTaggedTemplateExpression(node) ||
        ts.isSpreadElement(node) ||
        ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node) ||
        ts.isJsxElement(node) ||
        ts.isJsxSelfClosingElement(node) ||
        ts.isForOfStatement(node);
      ts.forEachChild(node, (child) => run(child, goes));
    };
    for (at of source.statements) run(at, false);
    out.set(file, {
      reads: [...reads.values()],
      ahead: [...ahead.values()],
      loud: [...loud],
      waits,
    });
  }
  return out;
}

/** How a statement is called in what is said about it: what it makes, or how it begins. */
const nameOf = (node) =>
  namesOf(node).join(", ") || `"${node.getText().split("\n")[0].slice(0, 60)}"`;

/** The name of a thing where it is made. */
const isOwnName = (node) => {
  const up = node.parent;
  return (
    (ts.isVariableDeclaration(up) ||
      ts.isBindingElement(up) ||
      ts.isFunctionDeclaration(up) ||
      ts.isClassLike(up)) &&
    up.name === node
  );
};

/**
 * Every read that comes too early, with every file of the game as the first one: `{ file, from, name, by, firsts }`, where
 * `firsts` are the first files with which that goes wrong. There is no exception for files that are in no circle: a file that
 * is half loaded can hold up any other one. `count`: how many reads were held against an order.
 */
function readsTooEarly(loads, what) {
  const names = [...loads.keys()];
  // With an `await` at the top of a file that others load, the files beside it no longer wait for each other.
  const waits = names.find(
    (file) => what.get(file).waits && names.some((one) => loads.get(one).includes(file)),
  );
  if (waits) fail(`${waits} waits for something while it loads. Then the order is not known`);
  const numberOf = new Map(names.map((name, i) => [name, i]));
  // Per file each other file that it reads, once: which of its values that is does not matter for the order.
  const reads = names.map((file) => {
    const by = new Map();
    for (const read of what.get(file).reads) if (!by.has(read.file)) by.set(read.file, read);
    return [...by.values()];
  });
  const numbers = reads.map((list) => list.map(({ file }) => numberOf.get(file)));
  const [found, at] = [new Map(), new Int32Array(names.length)];
  let count = 0;
  for (const first of names) {
    if (!isOurs(first)) continue;
    const order = orderFrom(first, loads).flatMap((file) => numberOf.get(file) ?? []);
    at.fill(names.length);
    order.forEach((nr, k) => {
      at[nr] = k;
    });
    for (const nr of order) {
      count += numbers[nr].length;
      numbers[nr].forEach((from, i) => {
        if (at[from] < at[nr]) return;
        const key = `${nr} ${from}`;
        const { file, name, by } = reads[nr][i];
        if (!found.has(key)) found.set(key, { file: names[nr], from: file, name, by, firsts: [] });
        found.get(key).firsts.push(first);
      });
    }
  }
  return { early: [...found.values()], count };
}

/**
 * One side, as plain data, so a thread can work it out:
 * - `loads`: what each file loads, in its order. `loud`: every loud file, with why.
 * - `circles`: groups of files that load each other.
 * - `early`, `count`: see `readsTooEarly`. Only when `isNew`: the old side is what it is.
 * - `ahead`: per file what it reads of itself too early, see `atLoad`.
 */
export function loadingOf(files, isNew = false) {
  const code = codeOf(files);
  const [loads, what] = [loadsOf(code), atLoad(code)];
  const loud = new Map(
    [...what].filter(([, one]) => one.loud.length > 0).map(([file, one]) => [file, one.loud]),
  );
  const reads = isNew ? readsTooEarly(loads, what) : { early: undefined, count: 0 };
  const ahead = new Map([...what].map(([file, one]) => [file, one.ahead]));
  return { loads, loud, ahead, circles: circlesOf(loads), ...reads };
}

/**
 * Compares the order of loading of two sides, with every file as the first one. Gives what is wrong, and what there is to tell:
 * how many files each one loads less, and which circles are left. `a` comes from `loadingOf`, and `b` too, as the new side.
 */
export function compareOrder(a, b, plan) {
  if (!b.early) fail("The new side was not worked out as one");
  const newName = (file) => plan.files.get(file) ?? plan.beside.get(file) ?? file;
  const wrong = new Set(
    b.early.map(({ file, from, name, by, firsts }) => {
      const more = firsts.length > 1 ? ` and with ${firsts.length - 1} others` : "";
      return `${file} reads ${name} of ${from} before that has run, with ${firsts[0]} first${more} (${by})`;
    }),
  );
  // In a file that got code, statements stand below each other that did not before.
  for (const to of new Set(plan.moves.map((one) => one.to))) {
    const olds = [to, ...plan.moves.filter((one) => one.to === to).map(({ from }) => from)];
    const was = olds.flatMap((file) => a.ahead.get(file) ?? []);
    for (const one of b.ahead.get(to) ?? []) {
      if (was.some((old) => old.in === one.in && old.name === one.name)) continue;
      wrong.add(`${to}: ${one.in} reads ${one.name} above the line that makes it (${one.by})`);
    }
  }
  const loudA = new Set([...a.loud.keys()].map(newName));
  for (const [file, why] of b.loud) {
    if (!loudA.has(file))
      wrong.add(`${file} does something outside while it loads, and did not: ${why}`);
  }
  const entries = [];
  for (const old of a.loads.keys()) {
    if (!isOurs(old)) continue;
    const name = newName(old);
    if (!b.loads.has(name)) {
      wrong.add(`${name} is gone`);
      continue;
    }
    const was = orderFrom(old, a.loads).map(newName);
    const order = orderFrom(name, b.loads);
    const loud = (list) =>
      list.filter((file) => file.endsWith(".css") || loudA.has(file) || b.loud.has(file));
    const [x, y] = [loud(was), loud(order)];
    if (x.join() !== y.join()) {
      const k = x.findIndex((one, i) => one !== y[i]);
      const lost = x.filter((one) => !y.includes(one));
      wrong.add(
        `With ${name} first the loud files run in another order: ${lost.length > 0 ? `${lost.slice(0, 3)} no longer` : `${x[k]} was number ${k + 1}, and now that is ${y[k]}`}`,
      );
    }
    const [had, has] = [new Set(was), new Set(order)];
    entries.push({
      file: name,
      was: was.length,
      now: order.length,
      gone: was.filter((one) => !has.has(one)),
      added: order.filter((one) => !had.has(one)),
    });
  }
  return {
    wrong: [...wrong],
    entries,
    loud: b.loud.size,
    count: b.count,
    circles: [a, b].map(({ circles }) => circles.filter((circle) => circle.some(isOurs))),
  };
}
