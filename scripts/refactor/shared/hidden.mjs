// Paths to files that the move does not write new, because they are no import and stand in no call it knows: a glob, a path that
// waits under a name, `require`. When one of these means a file that this run changes, the move stops, and the proof is red. The
// same when code that moves has `import.meta` in it: that is another thing in another file.
import path from "node:path";
import ts from "typescript";
import { isTest } from "./files.mjs";
import { namesOf, pathsIn, targetIn, wayTo } from "./tree.mjs";

const bareOf = (text) => text.replace(/\?.*$/, "").replace(/\.tsx?$/, "");

/** `*`, `**`, `?` and `{a,b}` as a regular expression. Undefined for what this does not know, such as `[ab]` and `!(a)`. */
function patternOf(glob) {
  if (/[[\]()!+@]/.test(glob)) return undefined;
  let depth = 0;
  const text = glob.replace(/\*\*\/|\*\*|\*|\?|\{|\}|,|[.\\^$|]/g, (one) => {
    if (one === "**/") return "(?:.*/)?";
    if (one === "**") return ".*";
    if (one === "*") return "[^/]*";
    if (one === "?") return "[^/]";
    if (one === "{") depth++;
    if (one === "}") depth--;
    if (one === "{") return "(?:";
    if (one === "}") return ")";
    if (one === ",") return depth > 0 ? "|" : ",";
    return `\\${one}`;
  });
  return new RegExp(`^${text}$`);
}

/** The callee of a call that takes a path, or undefined: `import`, `require`, `vi.mock` and its family, `new URL(…, import.meta.url)`. */
function takesPath(node) {
  if (!ts.isCallExpression(node) && !ts.isNewExpression(node)) return undefined;
  const { expression: callee } = node;
  const name = callee.getText();
  if (callee.kind === ts.SyntaxKind.ImportKeyword) return "import";
  if (/^require(\.resolve)?$/.test(name)) return name;
  if (/^(vi|vitest)\.(mock|doMock|unmock|doUnmock|importActual|importMock)$/.test(name))
    return name;
  if (name === "URL" && node.arguments?.[1]?.getText() === "import.meta.url") return "new URL";
  if (/^import\.meta\.glob(Eager)?$/.test(name)) return "import.meta.glob";
  return undefined;
}

/** The texts in the first argument of a glob: one, or a list of them. Undefined when it is worked out. */
const globsIn = (node) => {
  const all = node && ts.isArrayLiteralExpression(node) ? [...node.elements] : [node];
  return all.every((one) => one && ts.isStringLiteralLike(one))
    ? all.map(({ text }) => text)
    : undefined;
};

/** The options of a glob as `[name, value]`. Undefined when something in there is worked out. */
function optionsIn(options) {
  if (!options) return [];
  if (!ts.isObjectLiteralExpression(options)) return undefined;
  const nameOf = ({ name }) =>
    name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : undefined;
  const all = [...options.properties];
  if (!all.every((one) => ts.isPropertyAssignment(one) && nameOf(one))) return undefined;
  return all.map((one) => [nameOf(one), one.initializer]);
}
/** Whether the options of a glob say `query: "?raw"`. Only when that is certain. */
function readsText(options) {
  const queries = (optionsIn(options) ?? []).filter(([name]) => name === "query");
  const [[, value] = []] = queries;
  return queries.length === 1 && ts.isStringLiteralLike(value) && value.text === "?raw";
}
/** Whether a glob gives what the files give, and not their text or an address. Only when that is certain. */
const givesFiles = (options) =>
  optionsIn(options)?.every(([name]) => name === "eager" || name === "import") ?? false;

/** Whether a name is a constant with a text in it. Then that text is looked at where it stands. */
function isKnown(node, checker) {
  if (ts.isStringLiteralLike(node)) return true;
  // `vi.mock(import("./x"))`: the path is in there.
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
    return true;
  if (!ts.isIdentifier(node)) return false;
  const made = checker.getSymbolAtLocation(node)?.valueDeclaration;
  const isConst = made && ts.isVariableDeclaration(made) && made.parent.flags & ts.NodeFlags.Const;
  return Boolean(isConst && made.initializer && ts.isStringLiteralLike(made.initializer));
}

/** Everything in this file that hides a path to a file that the run changes, as sentences. */
export function hiddenIn(code, file, plan) {
  const { files, sources, checker } = code;
  const created = new Set([...plan.files.values(), ...plan.moves.map(({ to }) => to)]);
  /**
   * Pins and style sheets, at both places. They have their ending in their name. `isMoved` only knows the old place, and a glob that
   * finds the new one would get one more.
   */
  const beside = new Set([...plan.beside].flat());
  const isTouched = (name) =>
    name !== undefined &&
    (plan.isMoved(name) ||
      created.has(name) ||
      beside.has(name) ||
      plan.gave(name) ||
      plan.skips(file, name));
  const found = [];
  const say = (node, why) =>
    found.push(`${file} ${why}: ${node.getText().split("\n")[0].slice(0, 90)}`);

  const look = (glob) => {
    const dir = path.posix.dirname(file);
    const globs = globsIn(glob.arguments[0]);
    const patterns = globs?.map((text) => {
      const [, not, rest] = /^(!?)(.*)$/s.exec(text);
      const at = rest.startsWith("/") ? rest.slice(1) : path.posix.join(dir, rest);
      return { not: not === "!", pattern: /^[./]/.test(rest) ? patternOf(at) : undefined };
    });
    if (!patterns?.every(({ pattern }) => pattern))
      return say(glob, "has a glob that cannot be read");
    // Only the text of a file: then the barrel may be in it, because that stays as it is.
    const isText = readsText(glob.arguments[1]);
    // Also the files that this run makes: a glob would get one more. Of a whole file that moves only one of the two places is there,
    // the old one before the run and the new one after it. The other has the same ending.
    const all = new Map([
      ...[...plan.files].flatMap((pair) => {
        const one = files.get(pair.find((name) => files.has(name)));
        const ending = one ? path.posix.extname(one.file) : ".ts";
        return pair.map((name) => [name, name + ending]);
      }),
      ...plan.moves.filter(({ to }) => !files.has(to)).map(({ to }) => [to, `${to}.ts`]),
      ...[...beside].map((name) => [name, name]),
      ...[...files].map(([name, one]) => [name, one.file]),
    ]);
    const isIn = (name) =>
      patterns.some(({ not, pattern }) => !not && pattern.test(all.get(name))) &&
      !patterns.some(({ not, pattern }) => not && pattern.test(all.get(name)));
    // Nor does it matter that code goes from one file to another, when it reads the text of both.
    const readsBoth = (name) => {
      const own = plan.moves.filter(({ from, to }) => from === name || to === name);
      return own.length > 0 && own.every(({ from, to }) => isIn(from) && isIn(to));
    };
    // Nor that a whole file goes to another folder, when it finds it at both places: that is the same file under another name. But not
    // when it also gives code away or gets some: then it is another one. Of a test it only matters that it is there. Any other file only
    // when a test asks for what it gives: its text gets other paths, and when the name counts that test is red itself.
    const isSameFile = (name) => {
      const own = [...plan.files].find((pair) => pair.includes(name));
      const isWhole = (one) => !plan.moves.some(({ from, to }) => from === one || to === one);
      const isAsked = isTest(file) && givesFiles(glob.arguments[1]);
      return own?.every((one) => (isTest(one) || isAsked) && isWhole(one) && isIn(one)) ?? false;
    };
    const hit = [...all].find(
      ([name]) =>
        isTouched(name) &&
        isIn(name) &&
        !isSameFile(name) &&
        !(isText && (plan.skips(file, name) || readsBoth(name))),
    );
    if (hit) say(glob, `has a glob with ${hit[0]} in it`);
  };

  const source = sources.get(file);
  const written = new Set(source.statements.flatMap((node) => pathsIn(node)));
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier))
      return;
    const callee = takesPath(node);
    if (callee === "import.meta.glob") return look(node);
    if (callee && node.arguments?.[0] && !isKnown(node.arguments[0], checker)) {
      say(node, `gives ${callee} a path that is worked out`);
    }
    if (ts.isStringLiteralLike(node) && !written.has(node) && /^\.\.?\//.test(node.text)) {
      const text = bareOf(node.text);
      const to = targetIn(files, file, text) ?? wayTo(files, file, text);
      if (isTouched(to)) say(node.parent, `has a path to ${to} that is no import`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  // `import.meta` is about the file it stands in. A path in `new URL("./…", import.meta.url)` is written new, or looked at above.
  // Without `./` or `../` nothing here knows it for a path.
  const meta = (node) => {
    if (ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.ImportKeyword) {
      const call = node.parent.parent;
      const isPath =
        ts.isNewExpression(call) &&
        takesPath(call) === "new URL" &&
        ts.isStringLiteralLike(call.arguments[0]) &&
        /^\.\.?\//.test(call.arguments[0].text);
      if (!isPath) say(call, "takes import.meta along to another file");
    }
    ts.forEachChild(node, meta);
  };
  const names = plan.moves.filter(({ from }) => from === file).flatMap((one) => one.names);
  for (const node of source.statements)
    if (plan.files.has(file) || namesOf(node).some((one) => names.includes(one))) meta(node);
  return found;
}
