// Which tests of Crime or Die a pull request runs: those that can see what it changes. docs/testing.md says how CI uses it.
//
//   node scripts/tests-to-run.mjs                    what this branch would run, against origin/develop
//   node scripts/tests-to-run.mjs --base <commit>    against another commit. What is not committed does not count
//
// A test file runs when something it reaches by imports has changed. Every import counts that is still there when the
// game runs: also `import()`, a worker, `vi.mock` and a style sheet. One of types only does not: nothing of it is there when a
// test runs, and the types have a check of their own.
//
// The rule is: when it is not sure, it runs. A file that looks for others in a way that cannot be followed here is
// `blind`, and the tests that reach it always run. A changed file that has no place in all this runs everything.
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { importsOf } from "./check-structure.mjs";
import { loadSplit } from "./test-times.mjs";

export const GAME = "games/crime-or-die/";
const WORKFLOW = ".github/workflows/crime-or-die.yml";
/** What the tests start with. All that it uses, and these, change every test. */
const CONFIG = `${GAME}vitest.config.ts`;
const FOR_ALL = [CONFIG, `${GAME}package.json`, `${GAME}tsconfig.json`];
/** No test reads it: the guard does, in the job `check`. */
const FOR_NONE = new Set([`${GAME}structure.json`]);

/**
 * Files that a test looks at in a way that cannot be followed below, by who does it. Without a line here such a file is
 * blind. So a line only makes it run less: look well at what it reads.
 */
const LOOKS = {
  // Only the file it is given. The test that gives it names it, and that is followed.
  "src/map/testpins.ts": [],
  // It makes one program of the map maker and of what works in the yards. They take nothing from outside of these two folders.
  "src/map/work.test.ts": [/^src\/(map|traffic)\/.*(?<!\.test)\.ts$/],
  // The page of the map maker on the command line, with all that it uses: the drawing, and so nearly all rules. It takes two seconds.
  "cli/page.test.ts": [/^cli\/page\.ts$/, /^src\/.*(?<!\.test)\.ts$/],
  "src/designer/hud.test.tsx": [/^src\/designer\/hud\.json$/],
  "src/designer/input.test.tsx": [/^src\/designer\/input\.json$/],
  // Two style sheets, for which rule wins.
  "src/features/day/app-today.test.tsx": [
    /^src\/designer\/sheet\/phone\.css$/,
    /^src\/features\/day\/hud-night\.css$/,
  ],
  "src/scenes/scenes.test.ts": [
    // The same files as the filter under "the files" in that test. Whoever changes one changes the other.
    /^src\/scenes\/.*\.tsx?$/,
  ],
  // All code of the game: who starts a worker, and by which path. It takes no time.
  "src/room/workers.test.ts": [/^src\/.*\.tsx?$/],
  // And which classes it uses, with all sheets.
  "src/maker/sheets.test.ts": [/^src\/.*\.(tsx?|css)$/],
  // The packages too, but a change in those runs everything.
  "src/scenes/snap.test.ts": [/^src\/.*\.tsx?$/],
  // The whole folder, so the helpers it uses there need no more than a line each. The job that takes pictures gives them the rest.
  "src/scenes/pictures/pictures.test.mjs": [
    /^src\/scenes\/pictures\/.*(?<!\.md)$/,
    /^\.\.\/\.\.\/\.github\/workflows\/crime-or-die-pictures\.yml$/,
  ],
  "src/scenes/pictures/compare.mjs": [],
  "src/scenes/pictures/pictures.mjs": [],
  "src/scenes/pictures/relay.mjs": [],
  "src/scenes/pictures/serve.mjs": [],
  "src/scenes/pictures/shoot.mjs": [],
  // They read with `new URL("…", import.meta.url)` only, and that is followed.
  "cli/split.test.ts": [],
  "src/casino/cans.test.ts": [],
  "src/casino/claw.test.ts": [],
  "src/casino/dice.test.ts": [],
  "src/casino/pusher.test.ts": [],
};

/**
 * As many machines as needed until each has this many seconds or less by the list. A slow machine of GitHub takes 1.3 times as
 * long, so with the start that is under 5 minutes: about as long as the other jobs of a pull request.
 */
const ENOUGH = 200;

const CODE = /(?<!\.d)\.[cm]?[jt]sx?$/;
const ENDINGS = ["", ".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", ".json"];
const INDEXES = ENDINGS.slice(1).map((ending) => `/index${ending}`);
/** Who uses these can read any file, or start something that does. */
const READERS = /^(node:)?(fs|fs\/promises|child_process|module|process|worker_threads|vm)$|^vite$/;

const isMeta = (node, name) =>
  ts.isPropertyAccessExpression(node) &&
  ts.isMetaProperty(node.expression) &&
  (!name || node.name.text === name);
const isText = (node) => node && ts.isStringLiteralLike(node);

/**
 * What one file uses, as it is written there: `runs` is loaded, of `reads` the text counts, `globs` are patterns: what each
 * `finds`, and what it does `not` take of that. `blind` says why it cannot be followed.
 */
export function usesOf(name, text) {
  const uses = { runs: [], reads: [], globs: [], blind: [] };
  if (name.endsWith(".css")) {
    for (const [, to] of text.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/g))
      uses.runs.push(/^[./]|^\w+:/.test(to) ? to : `./${to}`);
    return uses;
  }
  if (!CODE.test(name)) return uses;
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.ESNext, true);
  for (const { to, kind } of importsOf(source)) {
    if (kind === "type") continue;
    if (READERS.test(to)) uses.blind.push(`uses ${to}`);
    uses.runs.push(to);
    if (to.includes("?")) uses.reads.push(to);
  }
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const [first] = node.arguments;
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword && !isText(first))
        uses.blind.push("an import() of something that is worked out");
      if (ts.isIdentifier(callee) && callee.text === "require") uses.blind.push("a require()");
      if (
        ts.isPropertyAccessExpression(callee) &&
        /^(mock|doMock|importActual|importMock)$/.test(callee.name.text) &&
        callee.expression.getText() === "vi"
      ) {
        if (isText(first)) uses.runs.push(first.text);
        // `vi.mock(import("./a"))` is found as an import.
        else if (!first || !ts.isCallExpression(first))
          uses.blind.push("a mock that is worked out");
      }
      if (isMeta(callee, "glob")) {
        const all = first && ts.isArrayLiteralExpression(first) ? [...first.elements] : [first];
        // With `base` the patterns start in another folder.
        const options = node.arguments[1];
        const isPlain =
          !options ||
          (ts.isObjectLiteralExpression(options) &&
            options.properties.every((one) => one.name && !/base/.test(one.name.getText())));
        if (isPlain && all.every((one) => isText(one) && /^!?\.\.?\//.test(one.text))) {
          const [finds, not] = [[], []];
          for (const { text } of all)
            if (text.startsWith("!")) not.push(text.slice(1));
            else finds.push(text);
          uses.globs.push({ finds, not });
        } else uses.blind.push("an import.meta.glob that is worked out");
      }
    }
    // `new URL("./a.json", import.meta.url)`, for a worker or a file.
    if (isMeta(node, "url")) {
      const up = node.parent;
      const [first, second] = (ts.isNewExpression(up) && up.arguments) || [];
      if (second === node && up.expression.getText() === "URL" && isText(first)) {
        uses.runs.push(first.text);
        uses.reads.push(first.text);
      } else uses.blind.push("uses import.meta.url");
    }
    if (isMeta(node, "dirname") || isMeta(node, "filename"))
      uses.blind.push("uses the folder it is in");
    if (ts.isIdentifier(node) && /^(__dirname|__filename)$/.test(node.text))
      uses.blind.push("uses the folder it is in");
    if (ts.isPropertyAccessExpression(node) && node.getText() === "process.cwd")
      uses.blind.push("uses the folder it runs in");
    ts.forEachChild(node, visit);
  };
  visit(source);
  return uses;
}

const read = new Map();
/**
 * Who uses whom. `files`: the text of every file of the game, by its path in the repository. `gone`: files that were taken
 * away. Who still names one of those has changed, even when another file now answers to that name.
 */
export function graphOf(files, gone = [], looks = LOOKS) {
  const known = new Set([...files.keys(), ...gone]);
  /** By file: who loads it, and who looks at its text. */
  const [runBy, readBy] = [new Map(), new Map()];
  const blind = new Map();
  const add = (by, to, from) => by.set(to, (by.get(to) ?? new Set()).add(from));

  for (const [from, text] of files) {
    // The test asks for the whole game many times, so a file is only read once.
    if (read.get(from)?.text !== text) read.set(from, { text, uses: usesOf(from, text) });
    const { uses } = read.get(from);
    const own = from.startsWith(GAME) ? from.slice(GAME.length) : from;
    const why = Object.hasOwn(looks, own) ? [] : [...uses.blind];
    /** Every file that a path can mean. More than one when only the ending differs: then all of them count. */
    const meant = (to) => {
      const at = path.posix.join(path.posix.dirname(from), to.replace(/[?#].*$/, ""));
      const found = [...ENDINGS, ...INDEXES].map((end) => at + end).filter((one) => known.has(one));
      // Not of the game, such as an engine in a package. Its own name is enough: it is a file, not code to follow.
      if (!found.length && !at.startsWith(GAME) && !CODE.test(at) && path.posix.extname(at))
        return [at];
      return found;
    };
    for (const [list, by] of [
      [uses.runs, runBy],
      [uses.reads, readBy],
    ]) {
      for (const to of list) {
        // A package: a change in there, or of its version, runs everything.
        if (!/^[./#]/.test(to) && !to.startsWith("@games/crime-or-die")) continue;
        const found = to.startsWith(".") ? meant(to) : [];
        if (!found.length) why.push(`there is no ${to}`);
        for (const one of found) add(by, one, from);
      }
    }
    for (const { finds, not } of uses.globs) {
      const fits = (one, globs) =>
        globs.some((to) =>
          path.posix.matchesGlob(one, path.posix.join(path.posix.dirname(from), to)),
        );
      for (const one of known) {
        if (one === from || !fits(one, finds) || fits(one, not)) continue;
        add(runBy, one, from);
        add(readBy, one, from);
      }
    }
    if (why.length) blind.set(from, [...new Set(why)]);
  }
  return { files, runBy, readBy, blind, looks };
}

/** All that `start` leads to, `start` too. `next` gives the neighbours of a file. */
function reach(start, next) {
  const found = new Set(start);
  for (const file of found) for (const one of next(file)) found.add(one);
  return found;
}

const OPTIONS = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  jsx: ts.JsxEmit.ReactJSX,
  // As in tsconfig.base.json: what is not marked as a type stays.
  verbatimModuleSyntax: true,
  removeComments: true,
};
const built = (name, text) =>
  ts.transpileModule(text, { fileName: name, compilerOptions: OPTIONS }).outputText;

/** Whether two versions of a file are the same when they run: only comments and types differ. */
export function runsTheSame(name, before, after) {
  if (before === undefined || after === undefined || !CODE.test(name)) return false;
  return built(name, before) === built(name, after);
}

/**
 * The test files that a change can reach, as a `Map` from the test to the changed file that pulled it in. Or `{ all }`: why
 * everything runs.
 *
 * `changed`: every changed file by its path in the repository, with the text it had, or undefined when it was not there.
 * `rules`: `OTHERS` and `OWN` of the workflow, for what is outside of the game.
 */
export function choose({ graph, changed, rules, isTest }) {
  const { files, runBy, readBy, blind, looks } = graph;
  const uses = new Map();
  for (const by of [runBy, readBy])
    for (const [to, froms] of by)
      for (const from of froms) uses.set(from, (uses.get(from) ?? new Set()).add(to));
  const forAll = reach(FOR_ALL, (file) => uses.get(file) ?? []);

  const chosen = new Map();
  const take = (start, why) => {
    for (const file of reach(start, (one) => runBy.get(one) ?? []))
      if (files.has(file) && isTest(file) && !chosen.has(file)) chosen.set(file, why);
  };
  for (const [file, before] of changed) {
    if (forAll.has(file)) return { all: file };
    const own = path.posix.relative(GAME, file);
    const lookers = Object.entries(looks)
      .filter(([, what]) => what.some((one) => one.test(own)))
      .map(([looker]) => GAME + looker);
    const readers = [...(readBy.get(file) ?? []), ...lookers];
    take(readers, file);
    if (!file.startsWith(GAME)) {
      if (rules.OWN.test(file) || !rules.OTHERS.test(file)) return { all: file };
      continue;
    }
    const isCode = CODE.test(file) && /^(src|cli)\//.test(own);
    const isPlaced = isCode || runBy.has(file) || readers.length > 0;
    if (!isPlaced && !file.endsWith(".md") && !FOR_NONE.has(file)) return { all: file };
    // A comment can matter to the test it is in, such as `@vitest-environment`.
    if (isTest(file) || !runsTheSame(file, before, files.get(file))) take([file], file);
  }
  if (changed.size) for (const [file, why] of blind) take([file], `${file} (${why[0]})`);
  return { chosen };
}

/** How many machines: as few as are ready in time. `secondsWith(n)`: what the slowest of `n` machines takes. */
export function machinesFor(secondsWith, most) {
  for (let n = 1; n < most; n++) if (secondsWith(n) <= ENOUGH) return n;
  return most;
}

// --- The repository

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 });

/** Every file of the game with its text, by its path in the repository. */
export function filesIn(root) {
  const files = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const at = `${dir}${entry.name}`;
      if (entry.isDirectory()) walk(`${at}/`);
      else files.set(at, readFileSync(path.join(root, at), "utf8"));
    }
  };
  walk(GAME);
  return files;
}

/** What differs between two commits. Both names of a file that moved count. */
export function changedIn(root, base, head = "HEAD") {
  const names = git(root, "diff", "--name-only", "--no-renames", "-z", base, head).split("\0");
  const changed = new Map();
  for (const name of names.filter(Boolean)) {
    let before;
    if (name.startsWith(GAME) && CODE.test(name)) {
      try {
        before = execFileSync("git", ["show", `${base}:${name}`], {
          ...{ cwd: root, encoding: "utf8", maxBuffer: 1 << 28 },
          stdio: ["ignore", "pipe", "ignore"],
        });
      } catch {
        // It was not there. If git failed for another reason, it counts as new, so as changed.
      }
    }
    changed.set(name, before);
  }
  return changed;
}

/** `OTHERS` and `OWN`, as the workflow has them. */
export function rulesIn(workflow) {
  const rule = (name) => {
    const text = workflow.match(new RegExp(`^ +${name}: '(.+)'$`, "m"))?.[1];
    if (!text) throw new Error(`The rule ${name} is not in ${WORKFLOW}`);
    return new RegExp(text);
  };
  return { OTHERS: rule("OTHERS"), OWN: rule("OWN") };
}

/** What to run for a change of the repository in `root`: `{ all, chosen, tests, machines, share }`. */
export async function plan(root, changed) {
  const { TEST_FILE, machinesIn, secondsOf, splitByTime, timeOf } = await loadSplit();
  const workflow = readFileSync(path.join(root, WORKFLOW), "utf8");
  const times = JSON.parse(readFileSync(path.join(root, `${GAME}test-times.json`), "utf8"));
  const files = filesIn(root);
  const isTest = (file) => file.startsWith(GAME) && TEST_FILE.test(file);
  const tests = [...files.keys()].filter(isTest).sort();
  const most = machinesIn(workflow);
  const graph = graphOf(
    files,
    [...changed.keys()].filter((file) => file.startsWith(GAME) && !files.has(file)),
  );
  const found = changed.size
    ? choose({ graph, changed, rules: rulesIn(workflow), isTest })
    : { all: "nothing that could be found" };
  if (found.all) return { ...found, tests, machines: most, share: 1 };

  const names = [...found.chosen.keys()].map((file) => file.slice(GAME.length));
  const sum = (list) => list.reduce((all, name) => all + timeOf(name, times), 0);
  const secondsWith = (n) =>
    Math.max(...splitByTime(names, times, n).map((part) => secondsOf(part, times)));
  return {
    ...found,
    tests,
    machines: names.length ? machinesFor(secondsWith, most) : 0,
    share: sum(names) / sum(tests.map((file) => file.slice(GAME.length))),
  };
}

// --- What it says

const short = (file) => (file.startsWith(GAME) ? file.slice(GAME.length) : file);
/** A name of a file comes from the pull request, so it may not end a line or a piece of code. */
const plain = (text) => text.replaceAll(/[\r\n`<>|]/g, "?");
const percent = (share) => `${Math.round(share * 100)}%`;

/** `{ line, page }`: one line for the pull request, and the page for the summary of the run, as Markdown. */
export function tell({ all, chosen, tests, machines, share }) {
  if (all) {
    const line = `All ${tests.length} test files run, because of ${plain(short(all))}`;
    return { line, page: `### ${line}\n` };
  }
  const skipped = tests.filter((file) => !chosen.has(file));
  const line = chosen.size
    ? `${chosen.size} of ${tests.length} test files run (${percent(share)} of the time), on ${machines} machine${machines > 1 ? "s" : ""}. ${skipped.length} are skipped: nothing they use has changed`
    : `Skipped: all ${tests.length} test files. Nothing they use has changed`;
  const because = new Map();
  for (const why of chosen.values()) because.set(why, (because.get(why) ?? 0) + 1);
  const most = [...because].sort((a, b) => b[1] - a[1]);
  const page = [`### ${line}`, "", "After the merge all of them run on `develop`.", ""];
  if (most.length) {
    page.push("| Changed | Test files it adds |", "| --- | --- |");
    for (const [why, count] of most.slice(0, 20))
      page.push(`| \`${plain(short(why))}\` | ${count} |`);
    if (most.length > 20) page.push(`| ${most.length - 20} more | |`);
    page.push("");
  }
  const list = (title, files) =>
    page.push(
      `<details><summary>${title}: ${files.length}</summary>\n`,
      ...files.map((file) => `- \`${plain(short(file))}\``),
      "\n</details>\n",
    );
  if (skipped.length) list("Skipped", skipped);
  if (chosen.size) list("Run", [...chosen.keys()].sort());
  return { line, page: page.join("\n") };
}

async function main(args) {
  const root = path.resolve(import.meta.dirname, "..");
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const base = option("--base") ?? git(root, "merge-base", "origin/develop", "HEAD").trim();
  // On CI: is this really that pull request, merged into its base? Else nobody knows what the base is.
  const pull = option("--pull");
  if (args.includes("--pull") && (!pull || git(root, "rev-parse", "HEAD^2").trim() !== pull))
    throw new Error("This is not the pull request merged into its base");
  const found = await plan(root, changedIn(root, base));
  const { line, page } = tell(found);
  const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  if (!GITHUB_OUTPUT) {
    console.log(page);
    return;
  }
  console.log(`::notice title=Tests of Crime or Die::${line.replaceAll("%", "%25")}`);
  console.log(page);
  appendFileSync(GITHUB_STEP_SUMMARY, page);
  if (found.all) return;
  // All at once and at the very end: without these the workflow runs everything.
  const files = [...found.chosen.keys()].map(short).sort();
  const parts = Array.from({ length: found.machines }, (_, i) => i + 1);
  const out = files.length
    ? ["chosen=some", `files=${JSON.stringify(files)}`, `parts=${JSON.stringify(parts)}`]
    : ["chosen=none"];
  appendFileSync(GITHUB_OUTPUT, `${out.join("\n")}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
