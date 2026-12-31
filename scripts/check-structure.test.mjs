// Run with `npm run check` (or `node --test scripts/check-structure.test.mjs`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import { allowedOf, importsOf, judge, look, read } from "./check-structure.mjs";

const NONE = { wrongWay: {}, circles: {}, changesOnLoad: {} };
const RULES = {
  folders: { map: [], shops: ["map"], play: ["map", "shops"], draw: ["play"], room: ["*"] },
  later: { shops: ["draw"] },
  host: { start: "room/worker.ts", never: ["draw"] },
  allowed: NONE,
};

/** What the guard says about these files. The host is there, unless a test brings its own. */
function guard(files, allowed = {}, manifest = undefined) {
  const all = new Map(Object.entries({ "room/worker.ts": "", ...files }));
  const rules = { ...RULES, allowed: { ...NONE, ...allowed } };
  const seen = look(all, rules, manifest);
  return { seen, ...judge(seen, rules, JSON.stringify(rules, null, 2)) };
}
const parse = (text) => ts.createSourceFile("a.ts", text, ts.ScriptTarget.Latest, true);

describe("what a file imports", () => {
  const kinds = (text) => importsOf(parse(text)).map((i) => i.kind);
  const names = (text) => importsOf(parse(text)).flatMap((i) => i.names);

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

  test("the names, as the other file calls them", () => {
    assert.deepEqual(names('import { a as b, type C } from "./b";'), ["a"]);
    assert.deepEqual(names('import d, { a } from "./b";'), ["default", "a"]);
    assert.deepEqual(names('import * as b from "./b";'), ["*"]);
    assert.deepEqual(names('export { a as b } from "./b";'), ["a"]);
    assert.deepEqual(names('export * from "./b";'), ["*"]);
    assert.deepEqual(names('import "./b";'), ["(loads it)"]);
    assert.deepEqual(names('import { type A } from "./b";'), ["(loads it)"]);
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
    const down = { "play/a.ts": 'import { b } from "../shops/b";', "shops/b.ts": "" };
    assert.deepEqual(guard(down).problems, []);
    const { problems } = guard({
      "shops/b.ts": '\nimport { a } from "../play/a";',
      "play/a.ts": "",
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /shops\/b\.ts:2 takes a from play\/a\.ts, the wrong way/);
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

  test("an import is found however it is written", () => {
    const manifest = JSON.stringify({
      name: "@games/it",
      exports: { "./play": "./src/play/a.ts" },
    });
    for (const to of ["../play/a", "../play/a.js", "../play/a.ts", "@games/it/play"]) {
      const files = { "map/b.ts": `import { a } from "${to}";`, "play/a.ts": "" };
      assert.equal(guard(files, {}, manifest).problems.length, 1, to);
    }
    const folder = { "map/b.ts": 'import { a } from "../play";', "play/index.ts": "" };
    assert.equal(guard(folder).problems.length, 1);
  });

  test("`import()` has the same rules, but for the folders that are only for later", () => {
    const files = (to) => ({
      "shops/b.ts": `export const later = () => import("../${to}");`,
      [`${to}.ts`]: "",
    });
    const { problems } = guard(files("play/a"));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /shops\/b\.ts:1 takes import\(\) from play\/a\.ts, the wrong way/);
    assert.deepEqual(guard(files("draw/a")).problems, []);
    const now = { "shops/b.ts": 'import { a } from "../draw/a";', "draw/a.ts": "" };
    assert.equal(guard(now).problems.length, 1);
  });

  test("what is allowed stays green, for that one name only", () => {
    const allowed = { wrongWay: { "shops/b.ts": { "play/a.ts": ["a"] } } };
    const text = (line) => ({ "shops/b.ts": line, "play/a.ts": "" });
    assert.deepEqual(guard(text('import { a } from "../play/a";'), allowed).problems, []);
    for (const more of [
      'import { a, c } from "../play/a";',
      'import { a } from "../play/a";\nimport { c } from "../play/a";',
      'import { a } from "../play/a";\nexport { c } from "../play/a";',
    ]) {
      const { problems } = guard(text(more), allowed);
      assert.equal(problems.length, 1, more);
      assert.match(problems[0], /takes c from play\/a\.ts/);
    }
  });

  test("a new folder is a low one: everybody may use it, it uses nothing", () => {
    const files = { "low/a.ts": "", "shops/b.ts": 'import { a } from "../low/a";' };
    assert.deepEqual(guard(files).problems, []);
    const { problems } = guard({ "low/a.ts": 'import { b } from "../map/b";', "map/b.ts": "" });
    assert.match(problems[0], /low\/ is not under "folders"/);
  });

  test("a new folder may not use another new one either", () => {
    const { problems } = guard({
      "newA/a.ts": 'import { b } from "../newB/b";',
      "newB/b.ts": "",
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /newA\/ is not under "folders"/);
  });

  test("a folder inside a folder has the rules of the outer one", () => {
    const { problems } = guard({
      "shops/kinds/b.ts": 'import { a } from "../../play/a";',
      "play/a.ts": "",
    });
    assert.equal(problems.length, 1);
  });

  test("the host never loads the screen, also not through another file or later", () => {
    const files = {
      "room/worker.ts": 'export const later = () => import("./city");',
      "room/city.ts": 'import { dice } from "../draw/meshes";',
      "room/page.ts": 'import { dice } from "../draw/meshes";',
      "draw/meshes.ts": "",
    };
    const { problems } = guard(files);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /room\/city\.ts:1 takes dice from draw\/meshes\.ts, and the host/);
    const wrongWay = { "room/city.ts": { "draw/meshes.ts": ["dice"] } };
    assert.deepEqual(guard(files, { wrongWay }).problems, []);
  });

  test("a host that is gone is red, or that rule would stop without a word", () => {
    const seen = look(new Map([["map/a.ts", ""]]), RULES);
    assert.match(judge(seen, RULES).problems[0], /room\/worker\.ts is gone/);
  });
});

describe("who takes things through a barrel", () => {
  const folders = { ...RULES.folders, cli: ["*"] };
  const rules = { ...RULES, folders, barrels: { "map/index.ts": ["map", "cli"] } };
  const BARREL = {
    "room/worker.ts": "",
    "map/index.ts": 'export { a } from "./a";',
    "map/a.ts": "",
  };
  const manifest = JSON.stringify({
    name: "@games/it",
    exports: { "./map": "./src/map/index.ts" },
  });
  const problems = (files, tests = {}) => {
    const all = new Map(Object.entries({ ...BARREL, ...files }));
    return judge(look(all, rules, manifest, new Map(Object.entries(tests))), rules).problems;
  };

  test("a file of the game is red, for a value, a type and `import()`, however it is written", () => {
    for (const line of [
      'import { a } from "../map/index";',
      'import { a } from "../map";',
      'import { a } from "@games/it/map";',
      'import type { A } from "../map/index";',
      'import * as map from "../map/index";',
      'export { a } from "../map/index";',
      'export const later = () => import("../map/index");',
      'export type A = import("../map/index").A;',
    ]) {
      const found = problems({ "play/b.ts": `\n${line}` });
      assert.equal(found.length, 1, line);
      assert.match(
        found[0],
        /play\/b\.ts:2 takes .+ through map\/index\.ts, and gets all of map\//,
      );
    }
  });

  test("a test and a helper are red too", () => {
    const line = '// One.\nimport { a } from "../map/index";';
    for (const name of ["play/b.test.ts", "play/testspot.ts"]) {
      const found = problems({}, { [name]: line });
      assert.equal(found.length, 1, name);
      assert.ok(found[0].startsWith(`${name}:2 takes through map/index.ts`), found[0]);
    }
    assert.deepEqual(problems({}, { "play/b.test.ts": 'import { a } from "../map/a";' }), []);
  });

  test("the file itself is fine, and so are the folders that are named", () => {
    assert.deepEqual(problems({ "play/b.ts": 'import { a } from "../map/a";' }), []);
    assert.deepEqual(problems({ "cli/b.ts": 'import { a } from "../src/map/index";' }), []);
    assert.deepEqual(problems({}, { "map/b.test.ts": 'import { a } from "./index";' }), []);
  });

  test("a barrel that is gone is red, or that rule would stop without a word", () => {
    const files = new Map([["room/worker.ts", ""]]);
    const [found] = judge(look(files, rules), rules).problems;
    assert.match(found, /map\/index\.ts is gone.*under "barrels"/);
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

  test("a circle through an index file, or with .js behind it, is seen", () => {
    const index = {
      "map/index.ts": 'export * from "./a";',
      "map/a.ts": 'import { b } from "./index";',
    };
    assert.equal(guard(index).problems.length, 1);
    assert.equal(guard({ ...A_B, "play/b.ts": 'import { a } from "./a.js";' }).problems.length, 1);
  });

  test("`import()` closes a circle when it runs while the file loads, and not when it runs later", () => {
    for (const now of [
      'const a = await import("./a");',
      'const load = () => import("./a"); const a = await load();',
      'const a = await (async () => (await import("./a")).a)();',
      'const load = async (p = import("./a")) => p; const a = await load();',
      'class C extends (await import("./a")).C {}',
    ]) {
      const { problems } = guard({ ...A_B, "play/b.ts": now });
      assert.equal(problems.length, 1, now);
      assert.match(problems[0], /circle of 2 files/);
    }
    for (const later of [
      'export const a = () => import("./a");',
      'const load = async (p = import("./a")) => p; const a = await load(1);',
    ]) {
      assert.deepEqual(guard({ ...A_B, "play/b.ts": later }).problems, [], later);
    }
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

  test("a new name for a file in an old circle is red, and says which lines to change to what", () => {
    const circles = { "play/a.ts": ["play/b.ts"], "play/b.ts": ["play/a.ts"] };
    const { problems } = guard(
      { "play/a.ts": 'import { b } from "./new";', "play/new.ts": 'import { a } from "./a";' },
      { circles },
    );
    assert.equal(problems.length, 2);
    assert.match(problems[1], /play\/b\.ts is gone.*Did you rename or move it\?/);
    assert.match(problems[1], /change "play\/b\.ts" to "play\/new\.ts" there, on line \d+, \d+\./);
  });
});

describe("what a file changes when it loads", () => {
  const B = `
    export const LIST: any = [];
    let hook = () => {};
    export const tell = (x) => { hook = x; };
    export function put(x) { LIST.push(x); return x; }
    export const make = (x) => { const own = []; own.push(x); return own; };
    export const fill = (list, x) => { list.push(x); return x; };
    export const each = (f) => f(1);
    export const book = { all: [], add(x) { this.all.push(x); return x; }, size: () => 1 };
    export class Thing { constructor() { LIST.push(this); } }
    export class Plain { all = []; put(x) { this.all.push(x); return x; } }
    export const shelf = new Plain();
    export const odd = make(() => {});`;
  const names = "LIST, tell, put, make, fill, each, book, Thing, Plain, shelf, odd";
  const changes = (text) => {
    const files = { "play/a.ts": `import { ${names} } from "./b";\n${text}`, "play/b.ts": B };
    return guard(files).seen.changes.map((c) => `${c.from}:${c.line} ${c.to}`);
  };

  test("it sees a file that adds itself to something of another file", () => {
    for (const text of [
      "tell((city) => city.x);",
      "LIST.push(1);",
      "LIST.of.cars[2] = 1;",
      "LIST.count++;",
      "delete LIST.x;",
      "[LIST.x] = [1];",
      "Object.assign(LIST, { a: 1 });",
      "const n = LIST.push(1);",
      'const n = LIST["push"](1);',
      "if (LIST.length) tell(1);",
      "LIST.length && tell(1);",
      "for (const x of [1, 2]) LIST.push(x);",
      "for (const x of LIST) x.seen = true;",
      "[1, 2].forEach((x) => tell(x));",
      "function start() { tell(1); } start();",
      "const start = () => LIST.push(1); const n = start();",
      "(() => { LIST.push(1); })();",
      "class A { static { tell(A); } }",
      "odd(1);",
    ]) {
      assert.deepEqual(changes(text), ["play/a.ts:2 play/b.ts"], text);
    }
  });

  test("also under another name", () => {
    for (const text of [
      "const entries = LIST; entries.push(1);",
      "const { of } = LIST; of.push(1);",
      "const first = LIST[0]; first.x = 1;",
      "LIST.find((x) => x.a).b = 1;",
      "function start(l) { l.push(1); } start(LIST);",
      "function start(l = LIST) { l.push(1); } start();",
      "const say = tell; say(1);",
    ]) {
      assert.deepEqual(changes(text), ["play/a.ts:2 play/b.ts"], text);
    }
    const files = { "play/a.ts": 'import * as b from "./b";\nb.LIST.push(1);', "play/b.ts": B };
    assert.equal(guard(files).seen.changes.length, 1);
  });

  test("also when somebody uses the answer", () => {
    for (const text of [
      "const own = put(1);",
      "const own = tell(1);",
      "const own = [put(1)];",
      "const own = fill(LIST, 1);",
      "const own = each((x) => LIST.push(x));",
      "const own = book.add(1);",
      "const own = shelf.put(1);",
      "const own = new Thing();",
      "class More extends Thing {} const own = new More();",
      "class More extends Thing { constructor() { super(); } } const own = new More();",
    ]) {
      assert.deepEqual(changes(text), ["play/a.ts:2 play/b.ts"], text);
    }
  });

  test("it leaves alone what only reads, what is the file's own, and what runs later", () => {
    for (const text of [
      "const own = make(LIST);",
      "make(1);",
      "const own = [...LIST].sort();",
      "const [...copy] = LIST; copy.push(1);",
      "function start([...copy]) { copy.push(1); } start(LIST);",
      "function start(l = LIST) { l.push(1); } start([]);",
      "const own = LIST.map((x) => make(x));",
      "const own = LIST.map((x) => x.toFixed(1));",
      "const own = []; own.push(...LIST);",
      "const own = []; fill(own, 1);",
      "const own = {}; LIST.forEach((x) => { own[x.id] = x; });",
      "const own = {}; for (const x of LIST) own[x.id] = make(x);",
      "const own = new Plain(); own.put(1);",
      "const own = book.size();",
      "{ const LIST = []; LIST.push(1); }",
      "function build(LIST) { LIST.push(1); return LIST; } const own = build([]);",
      "function build() { const tell = (x) => x; tell(1); } build();",
      "export const later = () => LIST.push(1);",
      "export function later() { tell(1); }",
      "class A { b = LIST.push(1); c() { tell(1); } }",
      '"use client";',
    ]) {
      assert.deepEqual(changes(text), [], text);
    }
  });

  test("it is red, unless it is the one call that is known, once", () => {
    const files = (more) => ({
      "play/a.ts": `import { on, off } from "../shops/b";\non(1);${more}`,
      "shops/b.ts":
        "let f; export const on = (x) => { f = x; }; export const off = () => { f = 0; };",
    });
    const { problems } = guard(files(""));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /play\/a\.ts:2 changes shops\/b\.ts when it loads: on\(1\)/);
    const changesOnLoad = { "play/a.ts": { "shops/b.ts": ["on"] } };
    assert.deepEqual(guard(files(""), { changesOnLoad }).problems, []);
    for (const more of ["on(2);", "\non(1);", "off();"]) {
      assert.equal(guard(files(more), { changesOnLoad }).problems.length, 1, more);
    }
  });
});

describe("the order of the style sheets", () => {
  /** A page with a casino, hints in a file of their own, and what of `sheets` is wrong with it. */
  const wrong = (sheets, more = {}) => {
    const files = {
      "room/page.tsx": 'import "../designer/base.css";\nimport { a } from "../designer/play";',
      "designer/play.tsx": 'import { c } from "./casino";\nimport { h } from "./hints";',
      "designer/casino.tsx": 'import "./casino.css";',
      "designer/hints.tsx": 'import "./hints.css";',
      ...more,
    };
    const all = new Map(Object.entries({ "room/worker.ts": "", ...files }));
    const rules = { ...RULES, sheets: { "room/page.tsx": sheets } };
    return judge(look(all, rules), rules, "").problems;
  };
  const TODAY = ["designer/base.css", "designer/casino.css", "designer/hints.css"];

  test("what a file imports loads before it, and once", () => {
    assert.deepEqual(wrong(TODAY), []);
    const twice = { "designer/hints.tsx": 'import "./casino.css";\nimport "./hints.css";' };
    assert.deepEqual(wrong(TODAY, twice), []);
  });

  test("two imports the other way round are red, with both names and how they load", () => {
    const [one, ...more] = wrong(TODAY, {
      "designer/play.tsx": 'import { h } from "./hints";\nimport { c } from "./casino";',
    });
    assert.deepEqual(more, []);
    assert.match(
      one,
      /designer\/hints\.css loads before designer\/casino\.css with room\/page\.tsx/,
    );
    assert.match(one, /room\/page\.tsx > designer\/play\.tsx > designer\/hints\.tsx/);
  });

  test("so is a list that loads the casino before the hints did, through a file between them", () => {
    const problems = wrong(["designer/base.css", "designer/hints.css", "designer/casino.css"], {
      "designer/play.tsx": 'import { l } from "./list";\nimport { h } from "./hints";',
      "designer/list.ts": 'export { c } from "./casino";',
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /casino\.css loads before designer\/hints\.css/);
    assert.match(problems[0], /designer\/list\.ts > designer\/casino\.tsx/);
  });

  test("a new sheet is red and says behind which one, and so is one that is gone", () => {
    const [fresh] = wrong(TODAY, {
      "designer/hints.tsx": 'import "./hints.css";\nimport "./new.css";',
    });
    assert.match(fresh, /designer\/new\.css is new, and loads behind designer\/hints\.css/);
    const [gone] = wrong(TODAY, { "designer/hints.tsx": "" });
    assert.match(gone, /designer\/hints\.css no longer loads with room\/page\.tsx/);
  });

  test("a type loads nothing, and `import()` loads later", () => {
    const types = { "designer/play.tsx": 'import type { c } from "./casino";' };
    assert.equal(wrong(["designer/base.css"], types).length, 0);
    const later = { "designer/play.tsx": 'const c = () => import("./casino");' };
    assert.equal(wrong(["designer/base.css"], later).length, 0);
  });

  test("an entry that is gone is red, or that rule would stop without a word", () => {
    const rules = { ...RULES, sheets: { "room/old.tsx": [] } };
    const { problems } = judge(look(new Map([["room/worker.ts", ""]]), rules), rules, "");
    assert.match(problems[0], /room\/old\.tsx is gone/);
  });
});

describe("the game itself", () => {
  const game = path.resolve(import.meta.dirname, "../games/crime-or-die");
  const text = readFileSync(path.join(game, "structure.json"), "utf8");
  const manifest = readFileSync(path.join(game, "package.json"), "utf8");
  const rules = JSON.parse(text);
  const files = read(game);
  const tests = read(game, true);
  const seen = look(files, rules, manifest, tests);

  test("nothing is new today, and its files are found", () => {
    assert.ok(files.size > 500);
    assert.ok(tests.size > 200);
    assert.deepEqual(judge(seen, rules, text).problems, []);
  });

  test("what --allowed prints is enough to be green", () => {
    assert.deepEqual(judge(seen, { ...rules, allowed: allowedOf(seen) }), {
      problems: [],
      over: [],
    });
  });

  test("the hints before the casino is red, on the page of a room and on that of the map maker", () => {
    const at = "designer/play.tsx";
    const early = new Map(files).set(at, `import "./hints";\n${files.get(at)}`);
    const { problems } = judge(look(early, rules, manifest), rules, text);
    assert.equal(problems.length, 2);
    for (const one of problems) {
      assert.match(one, /designer\/hints\.css loads before designer\/cardtable\.css/);
    }
  });

  test("one import back, between two files that were in no circle, is red", () => {
    const inCircle = new Set(seen.circles.flat());
    let edge;
    for (const [from, code] of files) {
      const to = importsOf(ts.createSourceFile(from, code, ts.ScriptTarget.Latest, true))
        .filter((i) => i.kind === "value" && /^\.\/[^/]+$/.test(i.to))
        .map((i) => `${path.posix.dirname(from)}/${i.to.slice(2)}.ts`)
        .find((f) => files.has(f) && !inCircle.has(f) && !inCircle.has(from));
      if (to) edge = { from, to };
      if (edge) break;
    }
    assert.ok(edge, "no pair of files to try it on");
    const back = `import { x } from "./${path.posix.basename(edge.from).replace(/\.tsx?$/, "")}";\n`;
    const broken = new Map(files).set(edge.to, back + files.get(edge.to));
    const { problems } = judge(look(broken, rules, manifest), rules, text);
    assert.ok(problems.length > 0);
    assert.match(problems[0], /A new circle/);
    assert.ok(problems[0].includes(`${edge.to}:1 imports ${edge.from}`), problems[0]);
  });
});
