// Plants mistakes in code that is about to move, and says which of them no scene and no test sees. Before a section of `play/world.ts`
// moves, every line of it should be guarded: what this lists needs a scene or a test first, or a reason why nobody can see it.
// Written in part H9 of the refactor of Crime or Die.
//
//   node --max-semi-space-size=64 scripts/refactor/plant.mjs play/world.ts <names> [--scenes a,b] [--tests x,y] [--part 1/2] [--list]
//
//   <names>   The members of the class and what stands outside of it, with commas: `nitro,boosts,BOOST`.
//   --tests   Test files, from `games/crime-or-die`. They go first, and are asked about all mistakes at once: see `plant/town.mjs`.
//   --scenes  Only scenes that begin with one of these, for what no test saw. Otherwise all of them, and then only those that reach the
//             line. `none`: only the tests.
//   --most    How many scenes it tries for one mistake, those that do the most in this code first. 6 when it is not given.
//   --part    Half of the mistakes, for two processes side by side.
//   --more    Other kinds of mistakes too: `edge,default,rounds,dropped,swapped`, see `MORE`. Of these many are there that nobody can see.
//   --list    Only says which mistakes there are.
//
// No file is changed. All mistakes are in one copy of the code in memory, each behind a question that is asked when the line runs:
// `plant.other(7, () => hero.v > 3, () => hero.v <= 3)`. So the game is loaded once, no cache of a test can keep a mistake, and after one
// play without any it is known where which of them makes a difference.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import ts from "typescript";
import { townSees } from "./plant/town.mjs";

const GAME = join(import.meta.dirname, "../../games/crime-or-die");
const { SyntaxKind } = ts;
/** After so many mistakes the scenes play without one again. */
const CHECKS = 40;

const fail = (why) => {
  throw new Error(why);
};
/** What a member or a constant is called. `const [MOST, LEAST] = …` has two names. */
const namesOf = (node) => {
  const all = ts.isVariableStatement(node)
    ? node.declarationList.declarations.map((d) => d.name)
    : [node.name];
  return all.flatMap((name) => name?.getText().match(/[\w$#]+/g) ?? []);
};

/** What somebody could have written instead of this operator. */
const OTHER = {
  "<": ">=",
  ">": "<=",
  "<=": ">",
  ">=": "<",
  "===": "!==",
  "!==": "===",
  "+": "-",
  "-": "+",
  "*": "/",
  "/": "*",
};
/** With these a text could be put together, and then the other operator says nothing. */
const isText = (n) => ts.isStringLiteralLike(n) || ts.isTemplateExpression(n);

/** The mistakes that fit one node: each is the code in its place, and what it is called. */
function mistakesAt(node) {
  const text = node.getText();
  if (ts.isNumericLiteral(node)) return [[Number(node.text) === 0 ? "1" : `(${text} * 1.3)`]];
  if (node.kind === SyntaxKind.TrueKeyword) return [["false"]];
  if (node.kind === SyntaxKind.FalseKeyword) return [["true"]];
  if (ts.isPrefixUnaryExpression(node)) {
    const { operator, operand } = node;
    const isSign = operator === SyntaxKind.MinusToken || operator === SyntaxKind.ExclamationToken;
    return isSign ? [[`(${operand.getText()})`]] : [];
  }
  if (ts.isBinaryExpression(node)) {
    const { left, right, operatorToken } = node;
    const by = OTHER[operatorToken.getText()];
    if (!by || isText(left) || isText(right)) return [];
    return [[`(${left.getText()} ${by} ${right.getText()})`]];
  }
  if (ts.isConditionalExpression(node)) {
    return [[`(${node.whenTrue.getText()})`], [`(${node.whenFalse.getText()})`]];
  }
  return [];
}
const AND = SyntaxKind.AmpersandAmpersandToken;
const OR = SyntaxKind.BarBarToken;
const joins = (node) => (ts.isBinaryExpression(node) ? node.operatorToken.kind : undefined);
/** One side of `a && b` or `a || b`, that somebody could forget. Undefined: it is not one of those. */
function forgotten(node) {
  const { parent } = node;
  const kind = joins(parent);
  if ((kind !== AND && kind !== OR) || node === parent.operatorToken) return undefined;
  // Of `a && b && c` each has its own turn, and `a && b` does not need another one.
  return joins(node) === kind ? [] : [[kind === AND ? "true" : "false"]];
}
/** What an `if` asks gets both answers already, so the other way round says nothing new. */
const isAsked = (node) => ts.isIfStatement(node.parent) && node.parent.expression === node;

// --- With `--more` ---

const EDGES = { "<": "<=", ">": ">=", "<=": "<", ">=": ">" };
const ROUNDS = {
  ceil: "round",
  round: "floor",
  floor: "ceil",
  min: "max",
  max: "min",
  abs: "sign",
};
/** What is on the left of a `=`: `[a, b] = [b, a]`. That is no list, but two places. */
function isPlace(node) {
  const { parent } = node;
  if (ts.isBinaryExpression(parent)) {
    return parent.left === node && parent.operatorToken.kind === SyntaxKind.EqualsToken;
  }
  const isIn = ts.isArrayLiteralExpression(parent) || ts.isPropertyAssignment(parent);
  return (isIn || ts.isObjectLiteralExpression(parent)) && isPlace(parent);
}
/** Kinds that part N1 found of use. They are off, because many of them nobody can see: each needs a look by somebody. */
export const MORE = {
  /** `<` for `<=`: only what is exactly there sees it. */
  edge(node) {
    const by = ts.isBinaryExpression(node) && EDGES[node.operatorToken.getText()];
    return by ? [`(${node.left.getText()} ${by} ${node.right.getText()})`] : [];
  },
  /** Nothing in the place of what is not there: `a ?? b`. */
  default(node) {
    const is = ts.isBinaryExpression(node);
    const isDefault = is && node.operatorToken.kind === SyntaxKind.QuestionQuestionToken;
    return isDefault ? [`(${node.left.getText()})`] : [];
  },
  rounds(node) {
    if (!ts.isCallExpression(node) || node.arguments.length === 0) return [];
    const by = ROUNDS[/^Math\.(\w+)$/.exec(node.expression.getText())?.[1]];
    return by ? [`Math.${by}(${node.arguments.map((a) => a.getText()).join(", ")})`] : [];
  },
  /** One field less. */
  dropped(node) {
    if (!ts.isObjectLiteralExpression(node) || isPlace(node)) return [];
    const all = node.properties.map((p) => p.getText());
    return all.map((_, k) => `({ ${all.toSpliced(k, 1).join(", ")} })`);
  },
  /** Two of a list the other way round. And two lines: see `rowOf`. */
  swapped(node) {
    if (!ts.isArrayLiteralExpression(node) || isPlace(node)) return [];
    return swaps(node.elements.map((e) => e.getText())).map((all) => `[${all.join(", ")}]`);
  },
};
/** Every list with two neighbours the other way round. Two that are the same say nothing. */
const swaps = (all) =>
  all
    .slice(1)
    .flatMap((next, k) => (next === all[k] ? [] : [all.with(k, next).with(k + 1, all[k])]));
const wants = () => (process.env.PLANT_MORE ?? "").split(",").filter(Boolean);

/** The code with all mistakes in it, each switched off, and the list of them. `more`: names of `MORE`. */
export function planted(text, names, more = wants()) {
  for (const kind of more) if (!(kind in MORE)) fail(`There is no ${kind}`);
  const tree = ts.createSourceFile("it.ts", text, ts.ScriptTarget.ESNext, true);
  const all = [];
  const lineOf = (at) => tree.getLineAndCharacterOfPosition(at).line + 1;
  const adds = (node, what) => {
    const line = lineOf(node.getStart());
    const was = node.getText().replace(/\s+/g, " ").slice(0, 70);
    all.push({ line, was, what: what.replace(/\s+/g, " ").slice(0, 70) });
    return all.length - 1;
  };
  /** The text of a node with the mistakes of all that is in it. */
  const inside = (node) => {
    let [out, at] = ["", node.getStart()];
    ts.forEachChild(node, (child) => {
      // What has no text, such as an empty list, has no place either.
      if (child.getStart() < at || child.end <= child.getStart()) return;
      out += text.slice(at, child.getStart()) + written(child);
      at = child.end;
    });
    return out + text.slice(at, node.end);
  };
  const written = (node) => {
    const { parent } = node;
    // A type, and the name of something: `{ 3: x }`, `const x`, `me.x`.
    if (ts.isTypeNode(node) || parent.name === node || parent.propertyName === node) {
      return node.getText();
    }
    // In the head of a loop a mistake can go on for ever.
    if (ts.isForStatement(node) || ts.isWhileStatement(node)) {
      const { statement } = node;
      return text.slice(node.getStart(), statement.getStart()) + written(statement);
    }
    if (ts.isExpressionStatement(node)) {
      const k = adds(node, "(gone)");
      return `if (!plant(${k})) { ${inside(node)} }`;
    }
    if (ts.isReturnStatement(node) && ts.isBlock(node.parent) && node.expression) {
      const k = adds(node, "(gives nothing back)");
      return `if (plant(${k})) return undefined; ${inside(node)}`;
    }
    if (ts.isIfStatement(node)) {
      const { expression, thenStatement, elseStatement } = node;
      if (waits(expression)) return inside(node);
      const [yes, no] = [adds(expression, "true"), adds(expression, "false")];
      const other = elseStatement ? ` else { ${written(elseStatement)} }` : "";
      const asked = `plant.asks(${yes}, ${no}, () => (${written(expression)}))`;
      return `if (${asked}) { ${written(thenStatement)} }${other}`;
    }
    let out = ts.isBlock(node) && more.includes("swapped") ? rowsOf(node) : inside(node);
    // An arrow cannot wait for something in the place of the function that it is in.
    if (waits(node)) return out;
    const isSide = forgotten(node);
    for (const [by] of isSide ?? (isAsked(node) ? [] : mistakesAt(node))) {
      const k = adds(node, by);
      out = isSide
        ? `plant.side(${k}, () => (${out}), ${by})`
        : `plant.other(${k}, () => (${out}), () => ${by}, ${!doesThings(node)})`;
    }
    for (const by of more.flatMap((kind) => MORE[kind](node))) {
      const k = adds(node, by);
      // A new list is always another one, so there is no use in looking at it.
      const isNew = ts.isObjectLiteralExpression(node) || ts.isArrayLiteralExpression(node);
      out = `plant.other(${k}, () => (${out}), () => ${by}, ${!isNew && !doesThings(node)})`;
    }
    return out;
  };
  /** A block, where two lines beside each other that only do something can stand the other way round. */
  const rowsOf = (block) => {
    let [out, at] = ["", block.getStart()];
    const isRow = (s) => ts.isExpressionStatement(s) && !waits(s);
    for (let i = 0; i < block.statements.length; ) {
      const from = block.statements[i];
      out += text.slice(at, from.getStart());
      const row = [];
      for (; isRow(block.statements[i] ?? from) && i < block.statements.length; i++) {
        row.push(block.statements[i]);
      }
      if (row.length === 0) i++;
      let code = (row.length > 0 ? row : [from]).map(written).join("\n");
      const lines = row.map((s) => s.getText());
      for (const [n, next] of lines.slice(1).entries()) {
        const k = adds(row[n], `after ${next}`);
        const other = lines
          .with(n, next)
          .with(n + 1, lines[n])
          .join("\n");
        code = `if (plant(${k})) { ${other} } else { ${code} }`;
      }
      out += code;
      at = (row.at(-1) ?? from).end;
    }
    return out + text.slice(at, block.end);
  };

  const own = tree.statements.flatMap((s) => (ts.isClassDeclaration(s) ? [...s.members] : [s]));
  const edits = names.map((name) => {
    const node = own.find((n) => namesOf(n).includes(name)) ?? fail(`There is no ${name}`);
    return [node.getStart(), node.end, node];
  });
  let out = text;
  const pieces = [...new Map(edits.map((e) => [e[0], e])).values()].map(([from, to, node]) => {
    const first = all.length;
    // Words such as `private` stay in front, because only what is in there is written again.
    const by = inside(node);
    for (const one of all.slice(first)) one.atLoad = ts.isSourceFile(node.parent);
    return [from, to, by];
  });
  for (const [from, to, by] of pieces.sort(([a], [b]) => b - a)) {
    out = out.slice(0, from) + by + out.slice(to);
  }
  // At the top: a constant outside of the class asks while the file loads.
  return { code: ASKS + out, all };
}
const waits = (node) =>
  ts.isAwaitExpression(node) ||
  ts.isYieldExpression(node) ||
  (ts.forEachChild(node, waits) ?? false);
/** Whether a piece of code calls or changes something. Then it may not run a second time, only to see what it would say. */
function doesThings(node) {
  if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
    return !/^Math\.\w+$/.test(node.expression.getText()) || node.arguments.some(doesThings);
  }
  if (ts.isPostfixUnaryExpression(node) || node.operator === SyntaxKind.PlusPlusToken) return true;
  return ts.forEachChild(node, doesThings) ?? false;
}
/**
 * What the code with the mistakes calls. `met`: the mistakes that made a difference on the spot while none was on. Where a scene gets the
 * same answer with and without one it cannot see it, so it does not have to play it.
 */
const ASKS = `
const planted: { on: number; met: Set<number> } = ((globalThis as any).planted ??= {
  on: Number(process.env.PLANT ?? -1), met: new Set(),
});
function plant(k: number): boolean {
  if (planted.on < 0) planted.met.add(k);
  return planted.on === k;
}
plant.asks = (yes: number, no: number, own: () => any): any => {
  const is = own();
  if (planted.on < 0) planted.met.add(is ? no : yes);
  return planted.on === yes ? true : planted.on === no ? false : is;
};
plant.side = (k: number, own: () => any, by: boolean): any => {
  if (planted.on === k) return by;
  const is = own();
  // Not only whether it counts as true: \`car && car.tune\` gives the tune.
  if (planted.on < 0 && is !== by) planted.met.add(k);
  return is;
};
plant.other = (k: number, own: () => any, by: () => any, canLook: boolean): any => {
  if (planted.on === k) return by();
  const is = own();
  if (planted.on >= 0 || planted.met.has(k)) return is;
  try {
    if (!canLook || !Object.is(by(), is)) planted.met.add(k);
  } catch {
    planted.met.add(k);
  }
  return is;
};
`;

/** Puts that code in the place of the file, for whoever loads it through Vite. */
export function planting(file, names, root = GAME) {
  const path = join(root, "src", file);
  return {
    name: "plant",
    enforce: "pre",
    transform(_, id) {
      if (id.split("?")[0] !== path) return undefined;
      return { code: planted(readFileSync(path, "utf8"), names).code, map: null };
    },
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      scenes: { type: "string" },
      tests: { type: "string" },
      most: { type: "string", default: "6" },
      part: { type: "string", default: "1/1" },
      more: { type: "string", default: "" },
      list: { type: "boolean", default: false },
    },
  });
  // Every process that this one starts makes the same copy.
  process.env.PLANT_MORE = values.more;
  const [file, list] = positionals;
  const names = (list ?? fail("Which names?")).split(",");
  const { all } = planted(readFileSync(join(GAME, "src", file), "utf8"), names);
  const say = (k) =>
    `${String(k).padStart(4)}  ${file}:${all[k].line}  ${all[k].was}  ->  ${all[k].what}`;
  if (values.list) {
    for (const k of all.keys()) console.log(say(k));
    return;
  }

  const [part, parts] = values.part.split("/").map(Number);
  const asked = [...all.keys()].filter((k) => k % parts === part - 1);
  // Tests first: they are asked about all mistakes at once, and the scenes one at a time.
  const tests = values.tests?.split(",");
  const isSeen = tests ? await byTests(file, names, tests, asked, all, say) : new Set();
  const mine = asked.filter((k) => !isSeen.has(k));
  if (values.scenes === "none") {
    for (const k of mine) console.log(`MISSED  ${say(k)}`);
    console.log(`\n${isSeen.size} of ${asked.length} are seen. Missed: ${mine.length}`);
    return;
  }

  const { createServer } = await import(
    pathToFileURL(createRequire(join(GAME, "package.json")).resolve("vite")).href
  );
  const server = await createServer({
    ...{ root: GAME, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [planting(file, names)],
  });
  const load = () => server.ssrLoadModule("/src/scenes/all.ts");
  const switched = { on: -1, met: new Set() };
  globalThis.planted = switched;
  const usual = await load();
  const wanted = values.scenes?.split(",");
  const scenes = usual.ALL.filter((s) => !wanted || wanted.some((w) => s.name.startsWith(w)));
  const filmOf = async (scene, on, { ALL, play } = usual) => {
    // As in play.mjs: without a pause every town stays in memory.
    await new Promise((done) => setImmediate(done));
    Object.assign(switched, { on, met: new Set() });
    const { prints, failed } = play(ALL.find((s) => s.name === scene.name));
    return { film: JSON.stringify([prints, failed]), met: switched.met, failed };
  };
  /** The game loaded again, with this mistake on: a constant at the top of the file asks only then. */
  const loadWith = async (k) => {
    switched.on = k;
    server.moduleGraph.invalidateAll();
    return load();
  };

  const own = new Map();
  for (const scene of scenes) {
    const { film, met, failed } = await filmOf(scene, -1);
    if (failed) fail(`${scene.name} does not play without a mistake: ${failed}`);
    if (met.size > 0) own.set(scene, { film, met });
  }
  console.log(`${all.length} mistakes. These scenes reach some of them:`);
  for (const [scene, { met }] of own) console.log(`  ${scene.name}: ${met.size}`);

  const missed = [];
  // The scene that saw the last one goes first: it often sees the next one too.
  let order = [...own.keys()].sort((a, b) => own.get(b).met.size - own.get(a).met.size);
  // What a mistake leaves behind would make the ones after it look as if they were seen. So the scenes that played go again without any.
  const played = new Set();
  const mustBeClean = async (last) => {
    for (const scene of played) {
      if ((await filmOf(scene, -1)).film === own.get(scene).film) continue;
      fail(
        `${scene.name} is not what it was, without a mistake. Do not trust the last ones: ${last}`,
      );
    }
    played.clear();
  };
  for (const [n, k] of mine.entries()) {
    if (n > 0 && n % CHECKS === 0) await mustBeClean(`${n - CHECKS} to ${n}`);
    const { atLoad } = all[k];
    // Which scene uses a constant it does not know. So all that get to this code at all.
    const reach = atLoad ? order : order.filter((s) => own.get(s).met.has(k));
    const game = atLoad ? await loadWith(k) : usual;
    let seen;
    for (const scene of reach.slice(0, Number(values.most))) {
      played.add(scene);
      if ((await filmOf(scene, k, game)).film === own.get(scene).film) continue;
      seen = scene;
      break;
    }
    if (seen) order = [seen, ...order.filter((s) => s !== seen)];
    else missed.push([k, reach.length]);
    if (seen) console.log(`seen    ${say(k)}  (${seen.name})`);
  }
  await mustBeClean("all since the check before");
  console.log("Without a mistake every scene is still the same.");
  await server.close();
  for (const [k, reach] of missed) {
    const tried = Math.min(reach, Number(values.most));
    const how =
      reach === 0
        ? "in no scene it matters"
        : `the same in ${tried} of the ${reach} scenes where it matters`;
    console.log(`MISSED  ${say(k)}  (${how})`);
  }
  const many = asked.length - missed.length;
  console.log(`\n${many} of ${asked.length} are seen. Missed: ${missed.length}`);
}

/** What the tests see: all at once where that can be, and the rest in a process each. */
async function byTests(file, names, tests, asked, all, say) {
  const how = { file, names, tests, mistakes: asked, root: GAME };
  const { seen, alone, many, broke } = await townSees(how);
  if (broke > 0)
    console.log(`The process broke ${broke} times: those are asked again, one by one.`);
  for (const [k, by] of seen) console.log(`a test  ${say(k)}  (${by})`);
  const atLoad = asked.filter((k) => all[k].atLoad && !seen.has(k));
  const rest = [...new Set([...alone, ...atLoad])];
  console.log(
    `${many} tests see ${seen.size} at once. Each in a process of its own: ${rest.length}`,
  );
  if (rest.length > 0) {
    const isSeenBy = testsWith(file, names, tests);
    for (const k of rest) {
      const by = isSeenBy(k);
      if (!by) continue;
      seen.set(k, by);
      console.log(`a test  ${say(k)}  (${by})`);
    }
    // Once more without any, or the last ones could be red because of something else.
    isSeenBy(-1);
  }
  return new Set(seen.keys());
}

/**
 * Asks these tests about one mistake after the other: the first test that fails with it, or nothing. They run without any first, and have
 * to be green then. -1 does that again. `root`: the folder with `src/` in it.
 */
export function testsWith(file, names, tests, root = GAME) {
  for (const one of tests) if (!existsSync(join(root, one))) fail(`There is no ${one}`);
  const run = (k) => {
    const own = {
      PLANT: String(k),
      PLANT_IN: file,
      PLANT_NAMES: names.join(","),
      PLANT_ROOT: root,
    };
    const config = join(import.meta.dirname, "plant-tests.config.mjs");
    // Vitest writes what it found to a file, and not to what it prints.
    const folder = mkdtempSync(join(tmpdir(), "plant-"));
    const to = join(folder, "tests.json");
    try {
      const ran = spawnSync(
        "npx",
        [
          ...["vitest", "run", "--config", config, "--root", root, "--maxWorkers=2", "--bail=1"],
          ...["--reporter=json", `--outputFile=${to}`, ...tests],
        ],
        { cwd: root, env: { ...process.env, ...own }, encoding: "utf8", maxBuffer: 1 << 28 },
      );
      if (!existsSync(to)) fail(`The tests did not run: ${ran.stdout}${ran.stderr}`.slice(0, 2000));
      const says = JSON.parse(readFileSync(to, "utf8"));
      const red = says.testResults.filter(({ status }) => status === "failed");
      const [first] = red.flatMap((f) => f.assertionResults.filter((t) => t.status === "failed"));
      const why = first ? first.title : red[0] && `a file does not load: ${red[0].message}`;
      if (!why && ran.status !== 0) fail(`The tests stopped: ${ran.stderr}`.slice(0, 2000));
      return { why, many: says.numPassedTests };
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };
  const clean = () => {
    const { why, many } = run(-1);
    if (why) fail(`The tests are red without a mistake: ${why}`);
    if (many === 0) fail("There is no test in there");
    return many;
  };
  const usual = clean();
  return (k) => {
    if (k === -1) return void clean();
    const { why, many } = run(k);
    if (why) return `test: ${why}`;
    if (many !== usual) fail(`${many} tests ran with this mistake, and ${usual} without`);
    return undefined;
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
