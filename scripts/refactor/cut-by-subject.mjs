// Cuts a big test file into smaller ones by subject: part Q7 of the refactor of Crime or Die. No test changes.
//
//   node scripts/refactor/cut-by-subject.mjs <list>                     # the cut. A commit of its own
//   node_modules/.bin/biome check --write <the files it names>          # a commit of its own
//   node scripts/refactor/cut-by-subject.mjs <list> --verify <commit>   # the proof, against the commit before the cut
//
// A list is a file of your own, `export default [{ from, shared, into, tests }]`. Those of Q7 are in git: `81f9eb061:scripts/refactor/cuts/`.
//
//   from     The old file, from `games/crime-or-die`.
//   shared   `file` gets what more than one piece uses, with `about` at its top. Without `shared` every piece has its own copy.
//            `make` is the name of a function in there, with `says` above it: see below. `still` names constants that nobody writes on.
//            `twice` names what is too small to share. `reads` names what one piece works out for itself between the things that `make` makes, and
//            that only looks at them: somebody has to have read that.
//   into     The pieces. `file`, `about` for its top (without it: what the old file has there), and `takes`: first words of a title at the
//            top of the file, of a `test` or of a whole `describe`, or `[first, last]` for all from the one to the other. For some tests of
//            one `describe`: `{ of: "its first words", takes: [...] }`. For some rows of a `test.each` at the top of the file:
//            `{ each: "its first words", rows: [0, 1] }`. All rows together have to be the old ones, each once.
//   tests    Names of functions in the file that make a test, and take its title first: `story("…", …)`.
//   every    First words of a statement at the top of the file that does something, such as `asksSide(…)`, and that every piece has to do too.
//
// It stops when those words are not there exactly once, when a test goes nowhere, and when one goes to two files. And at every statement that it
// does not know, such as a `for` with tests in it: nobody can say then to which piece those go.
//
// It only reads the code. What Vitest really plays says `--played <checkout of before>`, with an install of its own: the same names before and
// after, each as often.
//
// Files share a process here (`isolate: false`), and a file that is imported only runs once in it. So what stands around the tests goes to
// three places:
//   - A function, a type or a plain value goes to the shared file.
//   - What is made when the file loads, such as a city, a town or a spy, and all that uses it, goes into `make`. Every piece calls that once.
//     So it is made once for each file, as it was, and it is gone when the file is done. A list or an object counts too, because a test
//     could write on it, unless it is `as const` or under `still`.
//   - `vi.setConfig`, `beforeEach` and all others that do something for the whole file are copied into every piece. In a shared file they
//     would only count for the first test file that loads it, and nothing would be red. So is `const spy = vi.spyOn(…)`, also where nobody
//     names it: only `vi.fn()` changes nothing outside of itself. A `let`, and all that uses one, is copied too.
//   - `// @vitest-environment jsdom` at the top goes to every piece.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import ts from "typescript";

const ROOT = resolve(import.meta.dirname, "../..");
const GAME = "games/crime-or-die";
const fail = (why) => {
  throw new Error(why);
};
const { SyntaxKind } = ts;

// --- Reading ---

/** Files as trees, and what every name in them stands for. Only within one file: nothing that is imported is looked up. */
function read(files, testers = [], every = []) {
  const sources = new Map(
    [...files].map(([name, text]) => [
      name,
      ts.createSourceFile(name, text, ts.ScriptTarget.ES2022, true),
    ]),
  );
  for (const source of sources.values()) {
    TESTERS.set(source, testers);
    EVERY.set(source, every);
  }
  for (const [name, { parseDiagnostics }] of sources)
    if (parseDiagnostics.length > 0)
      fail(`${name} is no TypeScript: ${parseDiagnostics[0].messageText}`);
  const host = { ...ts.createCompilerHost({}), getSourceFile: (name) => sources.get(name) };
  const options = { noResolve: true, noLib: true, types: [], jsx: ts.JsxEmit.Preserve };
  return {
    sources,
    checker: ts.createProgram([...sources.keys()], options, host).getTypeChecker(),
  };
}
/** What a name stands for. */
const symbolOf = (checker, id) =>
  ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id
    ? checker.getShorthandAssignmentValueSymbol(id.parent)
    : checker.getSymbolAtLocation(id);

/** By file: what else makes a test in there, besides `test` and `it`. */
const TESTERS = new WeakMap();
/** By file: how the statements begin that every piece has to do. */
const EVERY = new WeakMap();
const isForEvery = (s) =>
  ts.isSourceFile(s.parent) &&
  ts.isExpressionStatement(s) &&
  EVERY.get(s.parent).some((words) => s.getText().startsWith(words));
/** What a call begins with: `test` of `test.each(…)("…", …)`. Undefined for what is no call. */
function rootOf(s) {
  if (!ts.isExpressionStatement(s) || !ts.isCallExpression(s.expression)) return undefined;
  let root = s.expression.expression;
  while (ts.isCallExpression(root) || ts.isPropertyAccessExpression(root)) root = root.expression;
  return root.getText();
}
/** Whether it is a `test` or a `describe`, and its title. Null for anything else. */
function titled(s) {
  const root = rootOf(s);
  const isTest = ["test", "it", ...TESTERS.get(s.getSourceFile())].includes(root);
  if (!isTest && root !== "describe") return null;
  const kind = isTest ? "test" : "describe";
  const [title] = s.expression.arguments;
  if (!title || !ts.isStringLiteralLike(title))
    fail(`A ${kind} without a plain title: ${s.getText().slice(0, 80)}`);
  return { kind, title: title.text };
}
/** The code of a `describe`. */
function inside(s) {
  const body = s.expression.arguments.find(
    (a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a),
  )?.body;
  return body && ts.isBlock(body) ? body : fail(`A describe without a block: ${titled(s).title}`);
}
/** What a `describe` says before its code: how it is called, its title and its options. */
const headOf = ({ expression: call }) => [
  call.expression,
  ...call.arguments.filter((a) => !ts.isFunctionLike(a)),
];
/** Names that a statement declares. */
function declared(s) {
  const deep = (name) =>
    ts.isIdentifier(name)
      ? [name]
      : name.elements.flatMap((e) => (ts.isOmittedExpression(e) ? [] : deep(e.name)));
  if (ts.isVariableStatement(s)) return s.declarationList.declarations.flatMap((d) => deep(d.name));
  return s.name && ts.isIdentifier(s.name) ? [s.name] : [];
}
const isType = (s) => ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s);
const isLet = (s) => ts.isVariableStatement(s) && !(s.declarationList.flags & ts.NodeFlags.Const);
const isHook = (s) => /^(before|after)(Each|All)$/.test(rootOf(s) ?? "");
/** Whether a value asks something of `vi` when the file loads, other than a new `vi.fn()`. */
function asksVi(node) {
  if (ts.isFunctionLike(node)) return false;
  if (ts.isCallExpression(node) && /^vi\.(?!fn\b)/.test(node.expression.getText())) return true;
  return ts.forEachChild(node, (child) => asksVi(child) || undefined) ?? false;
}
/** What does something for the whole file, or for its whole `describe`. */
const isLoud = (s) =>
  isHook(s) || rootOf(s) === "vi" || (ts.isVariableStatement(s) && asksVi(s)) || isForEvery(s);
/** What nobody knows here: it could make tests, or change something. */
const isStrange = (s) => {
  const makes =
    ts.isVariableStatement(s) ||
    ts.isFunctionDeclaration(s) ||
    ts.isClassDeclaration(s) ||
    ts.isEnumDeclaration(s) ||
    ts.isModuleDeclaration(s) ||
    isType(s);
  return !ts.isImportDeclaration(s) && !makes && !isLoud(s) && !titled(s);
};
const shortOf = (s) => s.getText().replace(/\s+/g, " ").slice(0, 80);

/** Where the text of a statement begins and ends. What stands behind it on its last line is its own, and not of the next one. */
function spanOf(s) {
  const { text } = s.getSourceFile();
  const past = (pos) => ts.getTrailingCommentRanges(text, pos)?.at(-1).end ?? pos;
  const top = s.getFullStart();
  return [top === 0 ? 0 : past(top), past(s.getEnd())];
}
/** Lines at the top that tell a tool something about the whole file, such as `// @vitest-environment jsdom`. */
function ordersOf(source) {
  const all = ts.getLeadingCommentRanges(source.text, 0) ?? [];
  const texts = all.map((c) => source.text.slice(c.pos, c.end));
  const inDoc = texts.find((t) => t.startsWith("/*") && /@vitest-environment/.test(t));
  if (inDoc) fail(`${source.fileName}: give \`@vitest-environment\` a line of its own, with //`);
  return texts.filter((t) => /^\/\/\s*(@|biome-ignore-all)/.test(t));
}

/** Whether this value is the same for ever: nothing is made, asked or called for it, and nobody can write on it. */
function isPlain(node, still = false) {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return true;
  if (ts.isLiteralExpression(node) || ts.isIdentifier(node)) return true;
  if ([SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword].includes(node.kind))
    return true;
  if (ts.isAsExpression(node))
    return isPlain(node.expression, still || node.type.getText() === "const");
  if (ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))
    return isPlain(node.expression, still);
  if (ts.isPrefixUnaryExpression(node)) return isPlain(node.operand, still);
  if (ts.isBinaryExpression(node)) return isPlain(node.left, still) && isPlain(node.right, still);
  if (ts.isPropertyAccessExpression(node)) return isPlain(node.expression, still);
  if (ts.isSpreadElement(node)) return isPlain(node.expression, still);
  if (ts.isArrayLiteralExpression(node))
    return still && node.elements.every((e) => isPlain(e, still));
  if (!ts.isObjectLiteralExpression(node)) return false;
  return (
    still &&
    node.properties.every(
      (p) =>
        ts.isShorthandPropertyAssignment(p) ||
        ts.isMethodDeclaration(p) ||
        (ts.isSpreadAssignment(p) && isPlain(p.expression, still)) ||
        (ts.isPropertyAssignment(p) && isPlain(p.initializer, still)),
    )
  );
}
/** Whether nothing happens when this statement runs. */
function isQuiet(s, still) {
  if (!ts.isVariableStatement(s)) return true;
  const names = declared(s).map((n) => n.text);
  const isStill = names.length > 0 && names.every((n) => still.includes(n));
  return s.declarationList.declarations.every(
    (d) => !d.initializer || isPlain(d.initializer, isStill),
  );
}

/** One file, taken apart. */
function apart(source, checker) {
  const all = [...source.statements];
  const imports = all.filter(ts.isImportDeclaration);
  const tests = all.filter((s) => titled(s));
  const rest = all.filter((s) => !imports.includes(s) && !tests.includes(s));
  /** Which statement beside the tests declares it: at the top, or in a `describe`. */
  const maker = new Map();
  const put = (s) => {
    for (const name of declared(s)) maker.set(checker.getSymbolAtLocation(name), s);
  };
  for (const s of rest) put(s);
  const deeper = (d) => {
    for (const s of inside(d).statements) {
      const own = titled(s);
      if (own?.kind === "describe") deeper(s);
      if (!own) put(s);
    }
  };
  for (const s of tests) if (titled(s).kind === "describe") deeper(s);
  return { source, all, imports, tests, rest, maker };
}
/** Everything that a piece of code names. */
function named(checker, node, found = new Set()) {
  if (ts.isIdentifier(node)) {
    const symbol = symbolOf(checker, node);
    if (symbol) found.add(symbol);
  }
  ts.forEachChild(node, (child) => void named(checker, child, found));
  return found;
}

// --- The cut ---

/** The only one that begins with these words. */
function oneOf(list, words) {
  const own = list.filter((s) => titled(s).title.startsWith(words));
  return own.length === 1 ? own[0] : fail(`${own.length} times there, and not once: ${words}`);
}
/** What a piece takes: whole statements, and of some `describe`s only these tests. */
function taken(tests, takes) {
  const whole = [];
  const some = new Map();
  const rows = new Map();
  for (const one of takes) {
    if (typeof one === "string") whole.push(oneOf(tests, one));
    else if (one.each) {
      const own = oneOf(tests, one.each);
      if (!rowsIn(own)) fail(`${one.each} is no test.each`);
      whole.push(own);
      rows.set(own, one.rows);
    } else if (Array.isArray(one)) {
      const [first, last] = one.map((words) => tests.indexOf(oneOf(tests, words)));
      if (first >= last) fail(`The last one does not come after the first: ${one.join(" … ")}`);
      whole.push(...tests.slice(first, last + 1));
    } else {
      const group = oneOf(tests, one.of);
      if (titled(group).kind !== "describe") fail(`${one.of} is no describe`);
      const inner = taken(
        inside(group).statements.filter((s) => titled(s)),
        one.takes,
      );
      if (inner.some.size > 0) fail(`${one.of}: only one describe deep`);
      if (inner.rows.size > 0) fail(`${one.of}: only a test.each at the top of the file`);
      some.set(group, inner.whole);
    }
  }
  return { whole, some, rows };
}
/** The rows of `test.each(rows)("…", …)`, as code. Undefined for any other test. */
function rowsIn({ expression: { expression: called } }) {
  const isEach = ts.isCallExpression(called) && /\.each$/.test(called.expression.getText());
  return isEach ? called.arguments[0] : undefined;
}
/** The rows themselves: this code is run, with the constants of its file that it names. */
function rowsOf(test, { maker }, checker) {
  const node = rowsIn(test);
  if (!node) return [];
  const kept = new Set([node]);
  for (const one of kept)
    for (const symbol of named(checker, one)) if (maker.has(symbol)) kept.add(maker.get(symbol));
  const before = [...kept].slice(1).sort((a, b) => a.pos - b.pos);
  const code = `${before.map((s) => s.getText()).join("\n")}\nreturn ${node.getText()};`;
  return new Function(ts.transpile(code, { target: ts.ScriptTarget.ES2022 }))();
}

/** The new files of one cut: their names and their text, as the program writes them. */
export function cut(text, { from, shared, into, tests: testers, every = [] }) {
  const { sources, checker } = read([[from, text]], testers, every);
  const { source, imports, tests, rest, maker } = apart(sources.get(from), checker);
  for (const words of every) {
    const own = rest.filter((s) => isForEvery(s) && s.getText().startsWith(words));
    if (own.length !== 1) fail(`${own.length} times there, and not once: ${words}`);
  }
  const still = shared?.still ?? [];
  const twice = shared?.twice ?? [];
  const known = new Set(rest.flatMap(declared).map((n) => n.text));
  const reads = shared?.reads ?? [];
  for (const name of [...still, ...twice, ...reads])
    if (!known.has(name)) fail(`${from} has no ${name}`);

  const pieces = into.map((piece) => ({ ...piece, ...taken(tests, piece.takes) }));
  const inParts = pieces.flatMap((p) => [...p.some.keys()]).flatMap((d) => inside(d).statements);
  for (const s of [...rest, ...inParts])
    if (isStrange(s)) fail(`${from}: which piece gets this? ${shortOf(s)}`);
  for (const t of tests) {
    const wholes = pieces.filter((p) => p.whole.includes(t)).length;
    const parts = pieces.flatMap((p) => p.some.get(t) ?? []);
    const wants =
      wholes === 0 && parts.length > 0 ? inside(t).statements.filter((s) => titled(s)) : [];
    const inRows = pieces.filter((p) => p.rows.has(t)).length;
    if (inRows > 0 && inRows === wholes && parts.length === 0) continue;
    if (wholes + (parts.length > 0 ? 1 : 0) !== 1) fail(`In ${wholes} files: ${titled(t).title}`);
    for (const s of wants) {
      const times = parts.filter((p) => p === s).length;
      if (times !== 1) fail(`In ${times} files: ${titled(t).title} > ${titled(s).title}`);
    }
  }

  const loud = rest.filter(isLoud);
  const uses = new Map();
  /** What stands beside the tests and is used here, with all that it uses itself. */
  const withAll = (nodes) => {
    const kept = new Set(nodes);
    for (const node of kept) {
      if (!uses.has(node)) {
        const found = [...named(checker, node)].flatMap((symbol) => maker.get(symbol) ?? []);
        if (node.getText().includes("import.meta.glob"))
          found.push(...rest.filter(ts.isModuleDeclaration));
        uses.set(node, found);
      }
      for (const s of uses.get(node)) kept.add(s);
    }
    return kept;
  };
  const reaches = (s, test) => [...withAll([s])].some(test);

  for (const p of pieces) {
    /** Of a `describe` in parts: its first line, what stands beside its tests and does something, and these tests. */
    const parts = [...p.some].flatMap(([group, own]) => [
      ...headOf(group),
      ...inside(group).statements.filter(isLoud),
      ...own,
    ]);
    p.kept = withAll([...p.whole, ...parts, ...loud]);
  }
  /** What only works in the file of the tests: a `let`, what does something for the whole file, and all that uses one of those. */
  const copied = (s) => reaches(s, (u) => isLet(u) || isLoud(u));
  const common = new Set(
    rest.filter(
      (s) =>
        shared &&
        !ts.isModuleDeclaration(s) &&
        !copied(s) &&
        !declared(s).some((n) => twice.includes(n.text)) &&
        pieces.filter((p) => p.kept.has(s)).length > 1,
    ),
  );
  // What is shared may only use what is shared.
  for (const s of common) for (const u of withAll([s])) if (rest.includes(u)) common.add(u);
  const isMade = (s) => reaches(s, (u) => rest.includes(u) && !isQuiet(u, still));
  const made = [...common].filter((s) => isMade(s)).sort((a, b) => a.pos - b.pos);
  const plain = [...common].filter((s) => !isMade(s)).sort((a, b) => a.pos - b.pos);
  /** A type of what is made cannot come out of a function, so who uses it says it again. */
  const again = made.filter(isType);
  if (made.length > 0 && !shared.make)
    fail(
      `${from}: made when the file loads, so \`shared\` needs \`make\`: ${made
        .flatMap(declared)
        .map((n) => n.text)
        .join(", ")}`,
    );

  // All of it is made at once, so nothing else may happen in between. A hook only says what comes later, and `vi.setConfig` too. A list of
  // what is there already, as `[RUNS, FISTS]`, asks nobody anything.
  const isList = (s) =>
    isQuiet(
      s,
      declared(s).map((n) => n.text),
    );
  const isNow = (s) =>
    !isHook(s) &&
    !(declared(s).length > 0 && declared(s).every((n) => reads.includes(n.text))) &&
    !s.getText().startsWith("vi.setConfig(") &&
    (isLoud(s) || !isList(s));
  for (const s of rest)
    if (!common.has(s) && s.pos > made[0]?.pos && s.pos < made.at(-1).pos && isNow(s))
      fail(`${from}: this stands between what \`${shared.make}\` makes: ${shortOf(s)}`);

  /** The imports that these statements use. */
  const importsFor = (nodes) => {
    const used = new Set(nodes.flatMap((n) => [...named(checker, n)]));
    const has = (name) => used.has(checker.getSymbolAtLocation(name));
    return imports.flatMap((i) => {
      const clause = i.importClause;
      const to = i.moduleSpecifier.getText();
      if (!clause) return [i.getText()];
      const list = [];
      if (clause.name && has(clause.name)) list.push(clause.name.text);
      const bound = clause.namedBindings;
      if (bound && ts.isNamespaceImport(bound) && has(bound.name)) list.push(bound.getText());
      const some =
        bound && ts.isNamedImports(bound) ? bound.elements.filter((e) => has(e.name)) : [];
      const onlyTypes =
        clause.isTypeOnly ||
        (list.length === 0 && some.length > 0 && some.every((e) => e.isTypeOnly));
      if (some.length > 0)
        list.push(
          `{ ${some.map((e) => (onlyTypes ? e.getText().replace(/^type /, "") : e.getText())).join(", ")} }`,
        );
      return list.length > 0
        ? [`import ${onlyTypes ? "type " : ""}${list.join(", ")} from ${to};`]
        : [];
    });
  };
  const copy = (s, exported = false) => {
    const [start, end] = spanOf(s);
    return `${text.slice(start, s.getStart())}${exported ? "export " : ""}${text.slice(s.getStart(), end)}`;
  };
  const files = new Map();
  const where = (file) =>
    file.includes("/")
      ? fail(`${file}: only in the same folder`)
      : posix.join(posix.dirname(from), file);
  const put = (file, top, lines, body) => {
    const name = where(file);
    if (files.has(name)) fail(`${file} is there twice`);
    files.set(name, `${top}\n${lines.join("\n")}\n${body}\n`);
  };
  /** What the pieces take out of the shared file. */
  const asked = new Set();
  for (const p of pieces) {
    const own = [...p.kept].filter(
      (s) => !common.has(s) || (again.includes(s) && rest.includes(s)),
    );
    const body = [...tests, ...rest]
      .filter((s) => own.includes(s) || p.some.has(s))
      .sort((a, b) => a.pos - b.pos);
    const used = new Set(
      [...own].flatMap((n) => [...named(checker, n)]).map((symbol) => maker.get(symbol)),
    );
    const names = (list) =>
      list.filter((s) => used.has(s)).flatMap((s) => declared(s).map((n) => ({ s, n })));
    const isUsed = ({ n }) =>
      own.some((s) => named(checker, s).has(checker.getSymbolAtLocation(n)));
    const [ours, calls] = [
      names(plain).filter(isUsed),
      names(made.filter((s) => !isType(s))).filter(isUsed),
    ];
    for (const { n } of [...ours, ...calls]) asked.add(n.text);
    const lines = importsFor(own);
    const list = ours.map(({ s, n }) => (isType(s) ? `type ${n.text}` : n.text));
    if (calls.length > 0) list.push(shared.make);
    if (list.length > 0)
      lines.push(`import { ${list.join(", ")} } from "./${shared.file.replace(/\.tsx?$/, "")}";`);
    const call = `\n\nconst { ${calls.map(({ n }) => n.text).join(", ")} } = ${shared?.make}();`;
    /** The call stands where the first of those stood. */
    const at = calls.length > 0 ? body.findIndex((s) => s.pos > made[0].pos) : -1;
    const code = body.map((s, k) => {
      const before = k === at ? call : "";
      if (p.rows.has(s)) {
        const old = rowsIn(s);
        const own = JSON.stringify(p.rows.get(s));
        return `${before}${text.slice(s.getFullStart(), old.getStart())}${own}${text.slice(old.getEnd(), s.getEnd())}`;
      }
      if (!p.some.has(s)) return before + copy(s);
      const block = inside(s);
      const mine = block.statements.filter((i) => p.kept.has(i));
      const [start, end] = spanOf(s);
      const head = text.slice(start, spanOf(block.statements[0])[0]);
      return `${before}${head}${mine.map((i) => copy(i)).join("")}${text.slice(spanOf(block.statements.at(-1))[1], end)}`;
    });
    const top = p.about
      ? [...ordersOf(source), p.about].join("\n")
      : text.slice(0, source.statements[0].getStart()).trimEnd();
    put(p.file, top, lines, code.join(""));
  }
  if (common.size > 0) {
    const isAsked = (s) => declared(s).some((n) => asked.has(n.text));
    const body = plain.map((s) => copy(s, isAsked(s)));
    // A type that only the tests use stands in their own files.
    const inside = made.filter(
      (s) => !isType(s) || made.some((o) => o !== s && uses.get(o)?.includes(s)),
    );
    if (made.length > 0) {
      const gives = made
        .filter((s) => !isType(s))
        .flatMap(declared)
        .map((n) => n.text)
        .filter((n) => asked.has(n));
      body.push(
        `\n\n${shared.says}\nexport function ${shared.make}() {${inside.map((s) => copy(s)).join("")}\nreturn { ${gives.join(", ")} };\n}`,
      );
    }
    put(shared.file, shared.about, importsFor([...plain, ...inside]), body.join(""));
  }
  return files;
}

// --- The proof ---

const LEAVES_OUT = new Set([SyntaxKind.ExportKeyword]);
/** What stands in a node besides its parts: an operator, or `const` and `let`. */
const marksOf = (n) =>
  [
    n.kind,
    ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n) || ts.isTypeOperatorNode(n)
      ? n.operator
      : "",
    ts.isVariableDeclarationList(n) ? n.flags & ts.NodeFlags.BlockScoped : "",
    ts.isHeritageClause(n) ? n.token : "",
    ts.isJsxText(n) ? n.text.replace(/\s*\n\s*/g, "\n").trim() : "",
  ].join();
const partsOf = (n) => {
  const parts = [];
  ts.forEachChild(n, (child) => void (LEAVES_OUT.has(child.kind) || parts.push(child)));
  return parts;
};
/** The name of a field, behind a dot or as a key. It stands for nothing by itself: only its letters count. */
const isField = (id) =>
  (ts.isPropertyAccessExpression(id.parent) && id.parent.name === id) ||
  (ts.isQualifiedName(id.parent) && id.parent.right === id) ||
  (ts.isPropertyAssignment(id.parent) && id.parent.name === id) ||
  (ts.isBindingElement(id.parent) && id.parent.propertyName === id);
const COMMENTS = new WeakMap();
/** The comments of one statement, in their order. */
function commentsOf(s) {
  const source = s.getSourceFile();
  if (!COMMENTS.has(source)) COMMENTS.set(source, commentsIn(source));
  const [start, end] = spanOf(s);
  const own = [...COMMENTS.get(source)].filter(([pos]) => pos >= start && pos < end);
  return own.sort(([a], [b]) => a - b).map(([, text]) => flat(text));
}
/** Comments of a file by where they stand, without what the formatter does to them. */
function commentsIn(source) {
  const text = source.text;
  const found = new Map();
  const at = (pos) => {
    for (const c of [
      ...(ts.getLeadingCommentRanges(text, pos) ?? []),
      ...(ts.getTrailingCommentRanges(text, pos) ?? []),
    ])
      found.set(c.pos, text.slice(c.pos, c.end).replace(/\s+/g, " "));
  };
  const walk = (n) => {
    if (!ts.isJsxText(n)) at(n.getFullStart());
    if (!ts.isJsxText(n)) at(n.getEnd());
    for (const child of n.getChildren(source)) walk(child);
  };
  walk(source);
  return found;
}
const flat = (comment) => comment.replace(/\s+/g, " ").trim();

/** Every test of a file by the titles that lead to it, with the statements that stand around it. */
function testsOf(source) {
  const found = [];
  const walk = (statements, way) => {
    for (const s of statements) {
      const own = titled(s);
      if (own?.kind === "test") found.push({ name: [...way, own.title].join(" > "), node: s });
      if (own?.kind === "describe") walk(inside(s).statements, [...way, own.title]);
    }
  };
  walk(source.statements, []);
  return found;
}

/** Whatever is not as it was. `now` are the new files, by name. An empty list: every test is there once, and asks the same. */
export function problems(before, now, { from, shared, into, tests: testers, every }) {
  const wrong = [];
  const say = (what) => void wrong.push(what);
  const where = (file) => posix.join(posix.dirname(from), file);
  const sharedName = shared && now.has(where(shared.file)) ? where(shared.file) : null;
  const wanted = [...into.map((p) => where(p.file)), ...(sharedName ? [sharedName] : [])];
  for (const name of wanted) if (!now.has(name)) return [`${name} is not there`];
  const old = read([[from, before]], testers, every);
  const fresh = read(
    wanted.map((name) => [name, now.get(name)]),
    testers,
    every,
  );
  const was = apart(old.sources.get(from), old.checker);
  const is = new Map(wanted.map((name) => [name, apart(fresh.sources.get(name), fresh.checker)]));

  // The function that makes things for each file: what stands in it, and what comes out.
  const store = sharedName && is.get(sharedName);
  const maker = store?.rest.find((s) => ts.isFunctionDeclaration(s) && s.name.text === shared.make);
  const inMaker = maker ? [...maker.body.statements] : [];
  const gives = inMaker.at(-1);
  if (maker) {
    const list = ts.isReturnStatement(gives) && gives.expression;
    if (
      !list ||
      !ts.isObjectLiteralExpression(list) ||
      !list.properties.every(ts.isShorthandPropertyAssignment)
    )
      return [`${shared.make} does not end with the names of what it made`];
    inMaker.pop();
    if (maker.parameters.length > 0) say(`${shared.make} takes something`);
    for (const s of inMaker)
      for (const n of declared(s)) store.maker.set(fresh.checker.getSymbolAtLocation(n), s);
  }
  const isCall = (s) => {
    if (!maker || !ts.isVariableStatement(s)) return false;
    const [d, ...more] = s.declarationList.declarations;
    const call = d.initializer;
    if (
      more.length > 0 ||
      !call ||
      !ts.isCallExpression(call) ||
      !ts.isObjectBindingPattern(d.name)
    )
      return false;
    const plain = d.name.elements.every(
      (e) => !e.propertyName && !e.initializer && !e.dotDotDotToken,
    );
    return plain && call.arguments.length === 0 && call.expression.getText() === shared.make;
  };
  const byName = (statements, name) =>
    statements.find((s) => declared(s).some((n) => n.text === name));

  /** What a name stands for: something of this file, something that is imported, something within `top`, or nothing that we know. */
  const meaning = (side, file, symbol) => {
    if (!symbol) return { kind: "none" };
    const one = side === "old" ? was : is.get(file);
    const made = one.maker.get(symbol);
    if (made && side === "new" && isCall(made)) {
      const from = byName(inMaker, symbol.name);
      return from ? { kind: "here", node: from, file: sharedName } : { kind: "lost" };
    }
    if (made) return { kind: "here", node: made, file };
    const d = symbol.declarations?.[0];
    const line = d && ts.findAncestor(d, ts.isImportDeclaration);
    if (!line) return { kind: d ? "within" : "none" };
    const to = line.moduleSpecifier.text;
    const path = to.startsWith(".") ? posix.join(posix.dirname(file), to) : to;
    const what = ts.isImportSpecifier(d)
      ? (d.propertyName ?? d.name).text
      : ts.isNamespaceImport(d)
        ? "*"
        : "default";
    if (side === "new" && sharedName && path === sharedName.replace(/\.tsx?$/, "")) {
      const from = byName(store.rest, what);
      return from ? { kind: "here", node: from, file: sharedName } : { kind: "lost" };
    }
    return { kind: "import", path, what };
  };
  const seen = new Map();
  /** Whether two pieces of code are the same, and every name in them stands for the same. Says the first thing that is not. */
  const differs = (a, b, file) => {
    const sides = `${a.pos}:${a.end}:${file}:${b.pos}:${b.end}`;
    if (seen.has(sides)) return seen.get(sides);
    seen.set(sides, null);
    const look = (x, y) => {
      const short = () => `\`${x.getText().slice(0, 60)}\` and \`${y.getText().slice(0, 60)}\``;
      if (marksOf(x) !== marksOf(y)) return short();
      const [px, py] = [partsOf(x), partsOf(y)];
      if (px.length !== py.length) return short();
      if (px.length === 0 && !ts.isJsxText(x) && x.getText() !== y.getText()) return short();
      if (ts.isIdentifier(x) && !isField(x)) {
        const mx = meaning("old", from, symbolOf(old.checker, x));
        const my = meaning("new", file, symbolOf(fresh.checker, y));
        if (mx.kind !== my.kind) return `${x.text} is ${mx.kind}, and now ${my.kind}`;
        if (mx.kind === "import" && (mx.path !== my.path || mx.what !== my.what))
          return `${x.text} comes from ${my.path}`;
        if (mx.kind === "here") {
          const deeper = differs(mx.node, my.node, my.file);
          if (deeper) return `in ${x.text}: ${deeper}`;
        }
      }
      for (const [k, child] of px.entries()) {
        const found = look(child, py[k]);
        if (found) return found;
      }
      return null;
    };
    const found = look(a, b);
    seen.set(sides, found);
    return found;
  };

  /** A test whose rows are in more than one file. */
  const inRows = (title) =>
    into.some((p) => p.takes.some((t) => t.each && title.startsWith(t.each)));
  /** The same as `differs`. Of such a test without its rows: those are looked at together. */
  const differsAsTest = (a, b, file) => {
    if (!inRows(titled(a).title)) return differs(a, b, file);
    if (!rowsIn(a) || !rowsIn(b)) return "it is no test.each";
    const partsIn = ({ expression: call }) => [call.expression.expression, ...call.arguments];
    const [x, y] = [partsIn(a), partsIn(b)];
    if (x.length !== y.length) return "it takes something else";
    return x.map((part, k) => differs(part, y[k], file)).find(Boolean) ?? null;
  };

  // Every test is there once.
  const old1 = testsOf(was.source);
  const new1 = into.flatMap((p) =>
    testsOf(is.get(where(p.file)).source).map((t) => ({ ...t, file: where(p.file) })),
  );
  const names = old1.map((t) => t.name);
  if (new Set(names).size !== names.length) say(`${from} has a title twice`);
  for (const { name, file } of new1)
    if (!names.includes(name)) say(`${file} has a new test: ${name}`);
  for (const { name, node } of old1) {
    const own = new1.filter((t) => t.name === name);
    if (inRows(name)) {
      const all = own.flatMap((t) => rowsOf(t.node, is.get(t.file), fresh.checker));
      const [then, today] = [rowsOf(node, was, old.checker), all].map((rows) =>
        rows.map((row) => JSON.stringify(row)).sort(),
      );
      if (JSON.stringify(then) !== JSON.stringify(today)) say(`Other rows: ${name}`);
    } else if (own.length !== 1) say(`${own.length} times there: ${name}`);
    for (const t of own) {
      const what = differsAsTest(node, t.node, t.file);
      if (what) say(`${t.file}, ${name}: ${what}`);
    }
  }

  const sameComments = (a, b) => JSON.stringify(commentsOf(a)) === JSON.stringify(commentsOf(b));
  /** Whether these statements were all there, in this order, with their comments. And whether all that does something is there. */
  const inOrder = (olds, news, file, what) => {
    for (const s of [...olds, ...news])
      if (isStrange(s)) say(`${what}: nobody can say what this does: ${shortOf(s)}`);
    let last = -1;
    const found = new Set();
    for (const s of news) {
      const own = titled(s);
      const [name] = declared(s);
      const at = olds.findIndex((o, k) => {
        if (own) return titled(o)?.title === own.title && titled(o).kind === own.kind;
        if (name) return !titled(o) && declared(o)[0]?.text === name.text;
        return k > last && !titled(o) && o.kind === s.kind && !differs(o, s, file);
      });
      const o = olds[at];
      if (!o) {
        say(`${what} has something new: ${s.getText().slice(0, 80)}`);
        continue;
      }
      if (at <= last) say(`${what} has another order: ${s.getText().slice(0, 80)}`);
      last = Math.max(last, at);
      found.add(o);
      // All of it is here.
      if (own?.kind === "describe" && !differs(o, s, file) && sameComments(o, s)) continue;
      if (own?.kind === "describe") {
        const [heads, others] = [headOf(o), headOf(s)];
        const head =
          heads.length !== others.length || heads.some((h, k) => differs(h, others[k], file));
        if (head) say(`${what}: another describe, ${own.title}`);
        inOrder(
          [...inside(o).statements],
          [...inside(s).statements],
          file,
          `${what}, ${own.title}`,
        );
      } else {
        const more = own ? differsAsTest(o, s, file) : differs(o, s, file);
        if (more) say(`${what}: ${more}`);
        if (!sameComments(o, s)) say(`${what} has other comments: ${shortOf(s)}`);
      }
    }
    for (const o of olds)
      if (isLoud(o) && !found.has(o)) say(`${what} does not do this: ${shortOf(o)}`);
  };
  const olds = was.all.filter((s) => !ts.isImportDeclaration(s));
  /** Where a statement stood: that with the same title or name. What has neither is found by its code. */
  const placeOf = (s, file) =>
    olds.find((o) => {
      const [own, name] = [titled(s), declared(s)[0]?.text];
      if (own) return titled(o)?.title === own.title;
      if (name) return declared(o)[0]?.text === name;
      return rootOf(o) === rootOf(s) && !titled(o) && !differs(o, s, file);
    })?.pos;
  const places = inMaker.map((s) => placeOf(s, sharedName)).filter((pos) => pos !== undefined);
  const [first, end] = [Math.min(...places), Math.max(...places)];
  const orders = ordersOf(was.source).map(flat);
  for (const p of into) {
    const { all, source } = is.get(where(p.file));
    for (const line of orders)
      if (!ordersOf(source).map(flat).includes(line)) say(`${p.file} does not say ${line}`);
    const calls = all.filter(isCall);
    if (calls.length > 1) say(`${p.file} makes all of it ${calls.length} times`);
    // What stood above all that is made stands above the call, and what stood below all of it below.
    for (const s of calls.length > 0 ? all : []) {
      if (ts.isImportDeclaration(s) || isCall(s)) continue;
      const [pos, isAbove] = [placeOf(s, where(p.file)), s.pos < calls[0].pos];
      if ((pos < first && !isAbove) || (pos > end && isAbove))
        say(`${p.file} calls ${shared.make} at another place: ${shortOf(s)}`);
    }
    inOrder(
      olds,
      all.filter((s) => !ts.isImportDeclaration(s) && !isCall(s)),
      where(p.file),
      p.file,
    );
  }
  if (store) {
    const quiet = store.rest.filter((s) => s !== maker);
    const still = olds.filter((s) => !isLoud(s) && !isStrange(s));
    inOrder(still, quiet, sharedName, shared.file);
    inOrder(still, inMaker, sharedName, `${shared.make}()`);
    for (const s of [...store.tests, ...[...quiet, ...inMaker].filter(isLoud)])
      say(`${shared.file} does something by itself: ${s.getText().slice(0, 80)}`);
    for (const s of quiet)
      if (isLet(s) || !isQuiet(s, shared.still ?? []))
        say(`${shared.file} makes it once for all files: ${declared(s)[0]?.text}`);
  }

  // What is imported only to run has to run for each of them.
  const bare = (one) =>
    one.imports
      .filter((i) => !i.importClause)
      .map((i) => i.moduleSpecifier.text)
      .join();
  for (const p of into)
    if (bare(is.get(where(p.file))) !== bare(was)) say(`${p.file} does not load ${bare(was)}`);

  // The comments.
  const top = flat(before.slice(0, was.source.statements[0].getStart()));
  const plans = [...into.map((p) => p.about), shared?.about, shared?.says]
    .filter(Boolean)
    .map(flat)
    .join(" ");
  const textsIn = ({ source }) => [...commentsIn(source).values()].map(flat);
  const oldOnes = textsIn(was);
  const newOnes = new Set(wanted.flatMap((name) => textsIn(is.get(name))));
  for (const c of oldOnes)
    if (!newOnes.has(c) && !top.includes(c)) say(`A comment is gone: ${c.slice(0, 80)}`);
  for (const c of newOnes)
    if (!oldOnes.includes(c) && !plans.includes(c)) say(`A new comment: ${c.slice(0, 80)}`);
  return [...new Set(wrong)];
}

/** How many tests a file has by their titles. One `test.each` counts once. */
export const countOf = (name, text, testers) =>
  testsOf(read([[name, text]], testers).sources.get(name)).length;

/** What has to be under `ALONE` in the `vitest.config.ts` with this text, and is not: a piece that puts something in the place of a file. */
export const notAlone = (files, config) =>
  [...files]
    .filter(
      ([name, text]) => /\bvi\.(mock|doMock|hoisted)\b/.test(text) && !config.includes(`"${name}"`),
    )
    .map(([name]) => `${name} uses \`vi.mock\`: put it under ALONE in vitest.config.ts`);

/** What is played less often and more often than before, by the names of Vitest. */
export function otherNames(before, now) {
  const count = new Map();
  for (const name of before) count.set(name, (count.get(name) ?? 0) - 1);
  for (const name of now) count.set(name, (count.get(name) ?? 0) + 1);
  return [...count]
    .filter(([, n]) => n !== 0)
    .map(([name, n]) => `${n > 0 ? "+" : ""}${n} ${name}`);
}

// --- On the command line ---

/** The names of all tests that Vitest finds in these files of a checkout. */
function namesIn(root, files) {
  // `--json` comes last: Vitest takes a name behind it for the file to write its list to, and then a test is gone. And without
  // `--no-static-parse` it loads nothing and only reads the code too: then `testSpot(city)` is a test, and a `test.each` is one.
  const vitest = join(root, "node_modules/vitest/vitest.mjs");
  const command = [vitest, "list", ...files, "--no-static-parse", "--json"];
  const says = execFileSync(process.execPath, command, {
    ...{ cwd: join(root, GAME), encoding: "utf8", maxBuffer: 1e9 },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const own = new Set(files.map((file) => join(root, GAME, file)));
  const start = says.search(/^\[/m);
  if (start < 0) fail(`Vitest gives no list of ${files.join(", ")}`);
  const all = JSON.parse(says.slice(start));
  return all.filter((t) => own.has(t.file)).map((t) => t.name);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { verify: { type: "string" }, played: { type: "string" } },
  });
  const [list] = positionals;
  if (!list) fail("Which list? What goes in one is at the top of this file");
  const { default: cuts } = await import(pathToFileURL(resolve(list)).href);
  if (values.played !== undefined) {
    for (const { from, into } of cuts) {
      const before = namesIn(resolve(values.played), [from]);
      const pieces = into.map((p) => posix.join(posix.dirname(from), p.file));
      const others = otherNames(before, namesIn(ROOT, pieces));
      console.log(
        `${from}: Vitest played ${before.length} tests. ${others.length} are not as often there now`,
      );
      for (const one of others) console.log(`  NOT THE SAME: ${one}`);
      if (before.length === 0 || others.length > 0) process.exitCode = 1;
    }
    return;
  }
  const config = readFileSync(join(ROOT, GAME, "vitest.config.ts"), "utf8");
  const show = (commit, name) =>
    execFileSync("git", ["show", `${commit}:${GAME}/${name}`], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 1e8,
    });
  const onDisk = (name) => join(ROOT, GAME, name);
  const sizeOf = (name, text, testers) =>
    `${name}: ${text.split("\n").length - 1} lines, ${countOf(name, text, testers)} tests`;
  const results = cuts.map((plan) => {
    const { from, shared, into } = plan;
    const names = [...into, ...(shared ? [shared] : [])].map((p) =>
      posix.join(posix.dirname(from), p.file),
    );
    if (values.verify !== undefined) {
      const before = show(values.verify, from);
      const files = new Map(
        names.filter((n) => existsSync(onDisk(n))).map((n) => [n, readFileSync(onDisk(n), "utf8")]),
      );
      const wrong = [...problems(before, files, plan), ...notAlone(files, config)];
      return { plan, before, files, wrong };
    }
    for (const name of names)
      if (name !== from && existsSync(onDisk(name))) fail(`${name} is there already`);
    if (!names.includes(from)) fail(`${from} has to stay one of the pieces`);
    const before = readFileSync(onDisk(from), "utf8");
    const files = cut(before, plan);
    return {
      plan,
      before,
      files,
      wrong: problems(before, files, plan),
      todo: notAlone(files, config),
    };
  });
  for (const { plan, before, files, wrong, todo = [] } of results) {
    console.log(sizeOf(plan.from, before, plan.tests));
    for (const [name, text] of files) console.log(`  ${sizeOf(name, text, plan.tests)}`);
    for (const t of todo) console.log(`  BY HAND: ${t}`);
    for (const w of wrong) console.log(`  NOT THE SAME: ${w}`);
  }
  if (results.some((r) => r.wrong.length > 0)) {
    process.exitCode = 1;
    return;
  }
  if (values.verify === undefined)
    for (const { files } of results)
      for (const [name, text] of files) writeFileSync(onDisk(name), text);
  console.log(
    "The same: every test is there once, with the same code, and every name in it stands for the same.",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
