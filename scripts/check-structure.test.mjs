// Run with `npm run check` (or `node --test scripts/check-structure.test.mjs`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import { allowedOf, changesOnLoad, importsOf, judge, look, read } from "./check-structure.mjs";

const NONE = { wrongWay: {}, circles: {}, changesOnLoad: {} };
const RULES = {
  folders: { map: [], shops: ["map"], play: ["map", "shops"], draw: ["play"], room: ["*"] },
  host: { start: "room/worker.ts", never: ["draw"] },
  allowed: NONE,
};

/** What the guard says about these files. The host is there, unless a test brings its own. */
function guard(files, allowed = {}) {
  const all = new Map(Object.entries({ "room/worker.ts": "", ...files }));
  const rules = { ...RULES, allowed: { ...NONE, ...allowed } };
  const seen = look(all, rules);
  return { seen, ...judge(seen, rules) };
}
const parse = (text) => ts.createSourceFile("a.ts", text, ts.ScriptTarget.Latest, true);

describe("what a file imports", () => {
  const kinds = (text) => importsOf(parse(text)).map((i) => i.kind);

  test("values, types and what loads later", () => {
    assert.deepEqual(kinds('import { a } from "./b";'), ["value"]);
    assert.deepEqual(kinds('import { a, type B } from "./b";'), ["value"]);
    assert.deepEqual(kinds('import * as b from "./b";'), ["value"]);
    assert.deepEqual(kinds('import "./b";'), ["value"]);
    assert.deepEqual(kinds('export { a } from "./b";'), ["value"]);
    assert.deepEqual(kinds('export * from "./b";'), ["value"]);
    assert.deepEqual(kinds('import type { B } from "./b";'), ["type"]);
    assert.deepEqual(kinds('export type { B } from "./b";'), ["type"]);
    assert.deepEqual(kinds('export type * from "./b";'), ["type"]);
    assert.deepEqual(kinds('let b: import("./b").B;'), ["type"]);
    assert.deepEqual(kinds('const b = () => import("./b");'), ["lazy"]);
  });

  test("a file is loaded for `{ type A }` too, as verbatimModuleSyntax keeps the import", () => {
    const { compilerOptions } = JSON.parse(
      readFileSync(path.resolve(import.meta.dirname, "../tsconfig.base.json"), "utf8"),
    );
    assert.equal(compilerOptions.verbatimModuleSyntax, true);
    const text = 'import { type A } from "./b";';
    const module = ts.ModuleKind.ESNext;
    const { outputText } = ts.transpileModule(text, {
      compilerOptions: { verbatimModuleSyntax: true, module },
    });
    assert.match(outputText, /import .*"\.\/b"/);
    assert.deepEqual(kinds(text), ["value"]);
  });

  test("text and comments are not imports", () => {
    assert.deepEqual(
      kinds('// import { a } from "./b";\nconst s = `import { a } from "./b";`;'),
      [],
    );
  });
});

describe("which folder may use which", () => {
  test("down is fine, up is red and says where", () => {
    assert.deepEqual(
      guard({ "play/a.ts": 'import { b } from "../shops/b";', "shops/b.ts": "" }).problems,
      [],
    );
    const { problems } = guard({
      "shops/b.ts": '\nimport { a } from "../play/a";',
      "play/a.ts": "",
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /shops\/b\.ts:2 takes a value from play\/a\.ts, the wrong way/);
    assert.match(problems[0], /shops\/ may use: map\./);
  });

  test("types the wrong way are counted, not red", () => {
    const { problems, seen } = guard({
      "shops/b.ts": 'import type { A } from "../play/a";',
      "play/a.ts": "",
    });
    assert.deepEqual(problems, []);
    assert.equal(seen.wrongTypes.length, 1);
  });

  test("what is allowed stays green, for that one import only", () => {
    const allowed = { wrongWay: { "shops/b.ts": ["play/a.ts"] } };
    const files = {
      "shops/b.ts": 'import { a } from "../play/a";',
      "play/a.ts": "",
      "play/c.ts": "",
    };
    assert.deepEqual(guard(files, allowed).problems, []);
    files["shops/b.ts"] += '\nimport { c } from "../play/c";';
    assert.equal(guard(files, allowed).problems.length, 1);
  });

  test("a new folder is a low one: everybody may use it, it uses nothing", () => {
    const files = { "low/a.ts": "", "shops/b.ts": 'import { a } from "../low/a";' };
    assert.deepEqual(guard(files).problems, []);
    const { problems } = guard({ "low/a.ts": 'import { b } from "../map/b";', "map/b.ts": "" });
    assert.match(problems[0], /low\/ is not under "folders"/);
  });

  test("a folder inside a folder has the rules of the outer one", () => {
    const { problems } = guard({
      "shops/kinds/b.ts": 'import { a } from "../../play/a";',
      "play/a.ts": "",
    });
    assert.equal(problems.length, 1);
  });

  test("the host never loads the screen, also not through another file", () => {
    const files = {
      "room/worker.ts": 'import { city } from "./city";',
      "room/city.ts": 'import { dice } from "../draw/meshes";',
      "room/page.ts": 'import { dice } from "../draw/meshes";',
      "draw/meshes.ts": "",
    };
    const { problems } = guard(files);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /room\/city\.ts:1 takes a value from draw\/meshes\.ts, and the host/);
    const wrongWay = { "room/city.ts": ["draw/meshes.ts"] };
    assert.deepEqual(guard(files, { wrongWay }).problems, []);
  });

  test("a host that is gone is red, or that rule would stop without a word", () => {
    const seen = look(new Map([["map/a.ts", ""]]), RULES);
    assert.match(judge(seen, RULES).problems[0], /room\/worker\.ts is gone/);
  });
});

describe("circles", () => {
  const A_B = {
    "play/a.ts": 'import { b } from "./b";',
    "play/b.ts": '\n\nimport { a } from "./a";',
  };

  test("a new circle of values is red, and names each import once", () => {
    const { problems } = guard(A_B);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /circle of 2 files/);
    assert.match(problems[0], /play\/a\.ts:1 imports play\/b\.ts/);
    assert.match(problems[0], /play\/b\.ts:3 imports play\/a\.ts/);
  });

  test("a circle with a type in it is counted, not red", () => {
    const { problems, seen } = guard({ ...A_B, "play/b.ts": 'import type { A } from "./a";' });
    assert.deepEqual(problems, []);
    assert.equal(seen.circles.length, 0);
    assert.equal(seen.withTypes.length, 1);
  });

  test("a circle through an index file is seen", () => {
    const { problems } = guard({
      "map/index.ts": 'export * from "./a";',
      "map/a.ts": 'import { b } from "./index";',
    });
    assert.equal(problems.length, 1);
  });

  test("an import that only loads later closes no circle", () => {
    const files = { ...A_B, "play/b.ts": 'export const a = () => import("./a");' };
    assert.deepEqual(guard(files).problems, []);
  });

  test("an old circle stays green, and one more import inside it is red", () => {
    const files = {
      "play/a.ts": 'import { b } from "./b";',
      "play/b.ts": 'import { c } from "./c";',
      "play/c.ts": 'import { a } from "./a";',
    };
    const circles = {
      "play/a.ts": ["play/b.ts"],
      "play/b.ts": ["play/c.ts"],
      "play/c.ts": ["play/a.ts"],
    };
    assert.deepEqual(guard(files, { circles }).problems, []);
    const { problems } = guard(
      { ...files, "play/c.ts": 'import { a } from "./a";\nimport { b } from "./b";' },
      { circles },
    );
    assert.equal(problems.length, 1);
    assert.match(problems[0], /circle of 2 files/);
    assert.match(problems[0], /play\/c\.ts:2 imports play\/b\.ts\n/);
    assert.match(problems[0], /play\/b\.ts:1 imports play\/c\.ts \(was there\)/);
  });

  test("a file that is cut in pieces without a new circle stays green", () => {
    const circles = { "play/a.ts": ["play/b.ts"], "play/b.ts": ["play/a.ts"] };
    const { problems, over } = guard(
      {
        "play/a.ts": 'import { b } from "./b";\nimport { TICK } from "./tick";',
        "play/b.ts": 'import { TICK } from "./tick";',
        "play/tick.ts": "",
      },
      { circles },
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(over, ["circles: play/a.ts -> play/b.ts", "circles: play/b.ts -> play/a.ts"]);
  });
});

describe("what a file changes when it loads", () => {
  const changes = (text) =>
    changesOnLoad(parse(`import { LIST, tell, make } from "./b";\n${text}`)).map((c) => c.line - 1);

  test("it sees a file that adds itself to something of another file", () => {
    for (const text of [
      "tell((city) => city.x);",
      "LIST.push(1);",
      "LIST.of.cars[2] = 1;",
      "LIST.count++;",
      "delete LIST.x;",
      "Object.assign(LIST, { a: 1 });",
      "const n = LIST.push(1);",
      "if (LIST.length) tell(1);",
      "LIST.length && tell(1);",
      "for (const x of [1, 2]) LIST.push(x);",
      "[1, 2].forEach((x) => tell(x));",
      "function start() { tell(1); } start();",
      "const start = () => LIST.push(1); const n = start();",
      "(() => { LIST.push(1); })();",
      "class A { static { tell(A); } }",
    ]) {
      assert.deepEqual(changes(text), [1], text);
    }
  });

  test("it leaves alone what only reads, what is the file's own, and what runs later", () => {
    for (const text of [
      "const own = make(LIST);",
      "const own = [...LIST].sort();",
      "const own = LIST.map((x) => make(x));",
      "const own = []; own.push(...LIST);",
      "const own = {}; LIST.forEach((x) => { own[x.id] = x; });",
      "const own = {}; for (const x of LIST) own[x.id] = make(x);",
      "export const later = () => LIST.push(1);",
      "export function later() { tell(1); }",
      "class A { b = LIST.push(1); c() { tell(1); } }",
      "function build(LIST) { LIST.push(1); return LIST; } const own = build([]);",
      "function build() { const g = []; make(g); return g; } const own = build();",
      '"use client";',
    ]) {
      assert.deepEqual(changes(text), [], text);
    }
  });

  test("it is red, unless it is the one that is known", () => {
    const files = { "play/a.ts": 'import { on } from "../shops/b";\non(1);', "shops/b.ts": "" };
    const { problems } = guard(files);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /play\/a\.ts:2 changes shops\/b\.ts when it loads: on\(1\)/);
    const changesOnLoad = { "play/a.ts": ["shops/b.ts"] };
    assert.deepEqual(guard(files, { changesOnLoad }).problems, []);
  });
});

describe("the game itself", () => {
  const game = path.resolve(import.meta.dirname, "../games/crime-or-die");
  const rules = JSON.parse(readFileSync(path.join(game, "structure.json"), "utf8"));
  const files = read(game);
  const seen = look(files, rules);

  test("nothing is new today, and its files are found", () => {
    assert.ok(files.size > 500);
    assert.deepEqual(judge(seen, rules).problems, []);
  });

  test("what --allowed prints is enough to be green", () => {
    assert.deepEqual(judge(seen, { ...rules, allowed: allowedOf(seen) }), {
      problems: [],
      over: [],
    });
  });

  test("one import back, between two files that were in no circle, is red", () => {
    const inCircle = new Set(seen.circles.flat());
    let edge;
    for (const [from, text] of files) {
      const to = importsOf(ts.createSourceFile(from, text, ts.ScriptTarget.Latest, true))
        .filter((i) => i.kind === "value" && /^\.\/[^/]+$/.test(i.to))
        .map((i) => `${path.posix.dirname(from)}/${i.to.slice(2)}.ts`)
        .find((f) => files.has(f) && !inCircle.has(f) && !inCircle.has(from));
      if (to) edge = { from, to };
      if (edge) break;
    }
    assert.ok(edge, "no pair of files to try it on");
    const back = `import { x } from "./${path.posix.basename(edge.from).replace(/\.tsx?$/, "")}";\n`;
    const broken = new Map(files).set(edge.to, back + files.get(edge.to));
    const { problems } = judge(look(broken, rules), rules);
    assert.ok(problems.length > 0);
    assert.match(problems[0], /A new circle/);
    assert.ok(problems[0].includes(`${edge.to}:1 imports ${edge.from}`), problems[0]);
  });
});
