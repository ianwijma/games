// Moves a section of `play/world.ts` or `play/indoors.ts` out as a part of its own: `play/part.ts` in Crime or Die says what that is.
// Written in part K4 of the refactor, for climbing. A next section of `World` is one more plan below. For one of `Indoors` nobody
// tried it: such a part is a `Part<Indoors>`, and this writes `Part`.
//
//   node scripts/refactor/part-out.mjs <plan>                 moves it
//   node scripts/refactor/part-out.mjs <plan> --verify <ref>  checks that since that commit the code only moved, see "The proof"
//
// After the move: the formatter on the two files, as a commit of its own. The lines in `MOVED` and `WITHOUT` in `scenes/door.ts` are
// written by hand: the first for every field of the section, the second for its `me`.
//
// It reads the code as a tree. A member moves as its own piece of text, with the comment above it. In there `this.hero` becomes
// `this.me.hero`, and what moved along stays `this.above`. In the class that is left `this.above` becomes `this.climbs.above`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "../..");
const SRC = "games/crime-or-die/src";
const PLANS = {
  climbing: {
    from: "play/world.ts",
    of: "World",
    to: "play/world/climbing.ts",
    part: "Climbing",
    about: `/**
 * Over a fence on foot, and off the edge of an elevated station down to the street (feedback 181). How a fence stops them is here too.
 * No screen.
 */`,
    // The field of the class that makes it, behind this other one, and what is said about it.
    field: "climbs",
    after: "hideout",
    says: "/** The fence they are on, or the edge they jumped off. */",
    names: [
      ...["climbing", "fenced", "panelsAt", "fenceAhead", "canClimb", "ledge", "canLeap", "leapt"],
      ...["leap", "climbOver", "climbPart", "above", "climb"],
    ],
    // What stands outside of the class and goes along.
    outside: ["LEAP"],
    // What others call: it stays in the class as one line that hands it on. A field needs its type.
    stays: { canClimb: "", canLeap: "", climbOver: "", climbPart: "", above: "number" },
    head: "  // --- Climbing: see `world/climbing.ts` ---",
  },
};

const fail = (why) => {
  throw new Error(why);
};
const { SyntaxKind } = ts;
const treeOf = (text) => ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
const classIn = (tree, name) =>
  tree.statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === name) ??
  fail(`There is no class ${name}`);
const isThis = (node) => node?.kind === SyntaxKind.ThisKeyword;
const isHiding = ({ kind }) =>
  kind === SyntaxKind.PrivateKeyword || kind === SyntaxKind.ProtectedKeyword;
const nameOf = (member) => member.name?.getText();
/** The line above a section, such as `// --- Climbing ---`. */
const isHead = (comment) => /^\/\/ --- .* ---$/.test(comment);
/** The name of a constant, a function, a type or a class outside of a class. */
const outerName = (s) =>
  ts.isVariableStatement(s) ? s.declarationList.declarations[0].name.getText() : s.name?.text;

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
    if (ts.isFunctionExpression(n) || ts.isClassLike(n)) fail("A `this` of its own in there");
    ts.forEachChild(n, visit);
  };
  visit(node);
  return edits;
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
function meantIn(tree) {
  const all = new Set();
  const visit = (n) => {
    if (ts.isIdentifier(n) && isMeant(n)) all.add(n.text);
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return all;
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
    const way = posix.relative(posix.dirname(file), from);
    const path =
      !from.includes("/") || from.startsWith("@") ? from : way.startsWith(".") ? way : `./${way}`;
    const types = all.every((e) => e.type);
    const list = all.map((e) => (e.type && !types ? `type ${e.text}` : e.text)).sort();
    return `import ${types ? "type " : ""}{ ${list.join(", ")} } from "${path}";`;
  });
}

/** One line in the class for whoever calls it from outside. */
function handsOn(member, type, { field }) {
  const name = nameOf(member);
  if (ts.isPropertyDeclaration(member)) {
    if (!type) fail(`${name} is a field: say its type in the plan`);
    const get = `  get ${name}(): ${type} {\n    return this.${field}.${name};\n  }`;
    return `${get}\n  set ${name}(${name}: ${type}) {\n    this.${field}.${name} = ${name};\n  }`;
  }
  const text = member.getSourceFile().text;
  const skip = member.modifiers?.find(isHiding);
  const signature = text
    .slice(skip ? skip.end + 1 : member.getStart(), member.body.getStart())
    .trim();
  const given = member.parameters.map((p) => p.name.getText()).join(", ");
  const calls = ts.isGetAccessor(member) ? name : `${name}(${given})`;
  return `  ${signature} {\n    return this.${field}.${calls};\n  }`;
}

/** Both files after the move. */
export function moved(text, plan) {
  const { names, field, part, outside, stays } = plan;
  const tree = treeOf(text);
  const own = classIn(tree, plan.of);
  const all = new Map(own.members.map((m) => [nameOf(m), m]));
  const goes = names.map((name) => all.get(name) ?? fail(`${plan.of} has no ${name}`));
  for (const name of Object.keys(stays)) if (!names.includes(name)) fail(`${name} does not move`);
  const isMoved = new Set(names);

  // The class that is left.
  const homeLeft = (name) => (isMoved.has(name) ? `this.${field}` : "this");
  const edits = [];
  const calledFromLeft = new Set();
  for (const m of own.members) {
    if (isMoved.has(nameOf(m))) continue;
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
  for (const [k, m] of goes.entries()) {
    const above = ts.getLeadingCommentRanges(text, m.getFullStart()) ?? [];
    // That of the first one makes place for the new one. Another one would be lost, and what stays below it with it.
    if (k > 0 && above.some(({ pos, end }) => isHead(text.slice(pos, end)))) {
      fail(`${nameOf(m)} is the first of a section of its own`);
    }
    edits.push([m.getFullStart(), m.end, k === 0 ? `\n\n${leaves.join("\n")}` : ""]);
  }
  const last = all.get(plan.after) ?? fail(`${plan.of} has no ${plan.after}`);
  edits.push([last.end, last.end, `\n  ${plan.says}\n  readonly ${field} = new ${part}(this);`]);
  const outer = outside.map(
    (name) => tree.statements.find((s) => outerName(s) === name) ?? fail(`There is no ${name}`),
  );
  for (const s of outer) edits.push([s.getFullStart(), s.end, ""]);

  // The part.
  const homePart = (name) => (isMoved.has(name) ? "this" : "this.me");
  const body = goes.map((m) => {
    const start = m.getFullStart();
    const inside = rehomed(m, homePart, "this.me");
    const hides = m.modifiers?.find(isHiding);
    if (hides && (calledFromLeft.has(nameOf(m)) || nameOf(m) in stays)) {
      inside.push([hides.getStart(), hides.end + 1, ""]);
    }
    const piece = text.slice(start, m.end);
    const at = inside.map(([from, to, by]) => [from - start, to - start, by]);
    return edited(piece, at).replace(/^\s*\/\/ --- .* ---\n/, "");
  });
  const left = edited(text, edits);
  const meantLeft = meantIn(treeOf(left));
  const pieces = outer.map((s) => {
    const own = text.slice(s.getFullStart(), s.end).trim();
    if (!meantLeft.has(outerName(s))) return own;
    return own.replace(/^((?:\/\*[\s\S]*?\*\/\s*)?)/, "$1export ");
  });
  const code = `${pieces.join("\n")}\n\nexport class ${part} extends Part {\n${body.join("").replace(/^\n+/, "")}\n}\n`;

  // What each of them takes from elsewhere.
  const brought = broughtBy(tree, plan.from);
  const module = plan.to.replace(/\.ts$/, "");
  const forPart = new Map(brought);
  forPart.set("Part", { name: "Part", type: false, from: "play/part" });
  const uses = meantIn(treeOf(code));
  const top = importsFor(
    [...forPart.keys()].filter((n) => uses.has(n)),
    forPart,
    plan.to,
  );
  // What nobody used before stays as well: this only moves.
  const meantBefore = meantIn(tree);
  const forLeft = new Map([...brought].filter(([as]) => meantLeft.has(as) || !meantBefore.has(as)));
  for (const name of [part, ...outside]) {
    if (name === part || meantLeft.has(name))
      forLeft.set(name, { name, type: false, from: module });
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
// Both files are read as rows of words, comments too. `this.me` and `this.climbs` are read as `this`. Then every member of the class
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
  // Two lines that take something out of `this` are the same as one, in any order: nothing runs in between. And the formatter puts
  // commas at the end of a list when it is on more than one line.
  const takes = /(?:const \{ [^{}]* \} = this ; ?)+/g;
  return row.replace(/, ([)\]}])/g, "$1").replace(takes, (all) => {
    const names = [...all.matchAll(/const \{ ([^{}]*) \}/g)].flatMap(([, list]) =>
      list.trim().split(" , "),
    );
    return `const { ${names.sort().join(" , ")} } = this ; `;
  });
}
const withoutHiding = (row) => row.replace(/(^|\*\/ )(?:private|protected) /, "$1");

export function verify(was, left, out, plan) {
  const [before, after, part] = [was, left, out].map(treeOf);
  const [old, rest, own] = [
    classIn(before, plan.of),
    classIn(after, plan.of),
    classIn(part, plan.part),
  ];
  const isMoved = new Set(plan.names);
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
  const isNew = ([name]) => name === plan.field || isMoved.has(name);
  const now = listOf(rest, [plan.field]);
  const kept = now.filter((m) => !isNew(m));
  differs("The list of members", stayed.map(([n]) => n).join(" "), kept.map(([n]) => n).join(" "));
  for (const [k, [name, words]] of stayed.entries()) differs(name, words, kept[k][1]);
  const went = listOf(old, []).filter(([name]) => isMoved.has(name));
  const there = listOf(own, ["me"]);
  differs("The list of the part", went.map(([n]) => n).join(" "), there.map(([n]) => n).join(" "));
  for (const [k, [name, words]] of went.entries()) {
    differs(name, withoutHiding(words), withoutHiding(there[k][1]));
  }
  // The new lines: exactly those that the plan makes.
  const lines = Object.entries(plan.stays).map(([name, type]) => {
    return handsOn(
      old.members.find((m) => nameOf(m) === name),
      type,
      plan,
    );
  });
  const field = `${plan.says}\nreadonly ${plan.field} = new ${plan.part}(this);`;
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
      .filter((s) => !ts.isImportDeclaration(s) && s !== not)
      .map((s) => `${outerName(s) ?? ""}: ${wordsOf(s, [])}`);
  const bare = (row) => row.replace(/(: (?:\/\*.*?\*\/ )?)export /, "$1");
  const goes = (row) => plan.outside.some((name) => row.startsWith(`${name}: `));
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
  const module = plan.to.replace(/\.ts$/, "");
  for (const [tree, file] of [
    [after, plan.from],
    [part, plan.to],
  ]) {
    for (const [as, from] of broughtBy(tree, file)) {
      const isOurs = from.from === module || as === "Part";
      if (!isOurs)
        differs(`Where ${as} comes from`, JSON.stringify(brought.get(as)), JSON.stringify(from));
    }
  }
  return `The same: ${went.length} members of ${plan.of} are in ${plan.to} now, ${stayed.length} stayed, and ${lines.length} hand something on.`;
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
  if (existsSync(at(plan.to))) fail(`${plan.to} is there already`);
  const { left, out } = moved(read(plan.from), plan);
  mkdirSync(dirname(at(plan.to)), { recursive: true });
  writeFileSync(at(plan.from), left);
  writeFileSync(at(plan.to), out);
  const { names, to } = plan;
  console.log(`${names.length} members to ${to}. Now the formatter on both, and then --verify.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
