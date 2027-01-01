// Run with `npm run check` (or `node --test scripts/check-structure.test.mjs`).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import {
  allowedOf,
  importsOf,
  judge,
  look,
  lookAt,
  read,
  reexportsNow,
  reexportsOf,
  report,
  typeCirclesNow,
} from "./check-structure.mjs";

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
    // What is red for its folder already is not red for the host too.
    const twice = { ...files, "room/city.ts": 'import "../shops/a";' };
    twice["shops/a.ts"] = 'import { dice } from "../draw/meshes";';
    assert.equal(guard(twice).problems.length, 1);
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
    assert.equal(seen.typeCircles.length, 1);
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

  test("two pages that load the same sheets in another order are red, with both of them", () => {
    const map = 'import { a } from "../designer/play";\nimport "../designer/base.css";';
    const files = new Map(
      Object.entries({
        "room/worker.ts": "",
        "room/page.tsx": 'import "../designer/base.css";\nimport { a } from "../designer/play";',
        "designer/play.tsx": 'import "./casino.css";\nimport "./hints.css";',
        "room/map.tsx": map,
      }),
    );
    const [BASE, ...casino] = TODAY;
    const judged = (sheets) => {
      const rules = { ...RULES, sheets: { "room/page.tsx": TODAY, "room/map.tsx": sheets } };
      return judge(look(files, rules), rules, "").problems;
    };
    // Each page is as its own list says, and still it is wrong.
    const problems = judged([...casino, BASE]);
    assert.equal(problems.length, 1);
    assert.match(
      problems[0],
      /base\.css loads before designer\/casino\.css with room\/page\.tsx, and behind it with room\/map\.tsx/,
    );
    // What only one of them has may stand before or behind all that they share.
    files.set("room/map.tsx", 'import "./map.css";\nimport "../designer/hints.css";');
    assert.deepEqual(judged(["room/map.css", "designer/hints.css"]), []);
  });

  test("a sheet of one page between two that both have is red, and says what has to stand together", () => {
    const [BASE, CASINO, HINTS] = TODAY;
    const judged = (room, map) => {
      const load = (all) => all.map((sheet) => `import "../${sheet}";`).join("\n");
      const files = new Map(
        Object.entries({
          ...{ "room/worker.ts": "", "room/page.tsx": load(room), "room/map.tsx": load(map) },
        }),
      );
      const rules = { ...RULES, sheets: { "room/page.tsx": room, "room/map.tsx": map } };
      return judge(look(files, rules), rules, "").problems;
    };
    const [one, ...more] = judged([BASE, "room/room.css", CASINO, HINTS], TODAY);
    assert.deepEqual(more, []);
    assert.match(
      one,
      /^room\/page\.tsx loads room\/room\.css between two sheets that room\/map\.tsx has too\./,
    );
    assert.match(one, /designer\/base\.css up to designer\/hints\.css/);
    // Whichever of the two it is, and behind them it is fine. So it is between two that only one page has.
    assert.equal(judged(TODAY, [BASE, CASINO, "room/map.css", HINTS]).length, 1);
    assert.deepEqual(judged([...TODAY, "room/room.css"], [...TODAY, "room/map.css"]), []);
    assert.deepEqual(judged([BASE, CASINO, "room/room.css", HINTS], [BASE, CASINO]), []);
    assert.deepEqual(judged([BASE], [CASINO, HINTS]), []);
  });

  test("an entry that is gone is red, or that rule would stop without a word", () => {
    const rules = { ...RULES, sheets: { "room/old.tsx": [] } };
    const { problems } = judge(look(new Map([["room/worker.ts", ""]]), rules), rules, "");
    assert.match(problems[0], /room\/old\.tsx is gone/);
  });
});

/** The rules are the real ones, with `more` lists and contracts. The game is made up. */
const ofFeatures = (more) => () => {
  const at = path.resolve(import.meta.dirname, "../games/crime-or-die/structure.json");
  const real = JSON.parse(readFileSync(at, "utf8"));
  const { folders, host, pure } = real;
  const features = { ...real.features, lists: { ...real.features.lists, ...more.lists } };
  const contracts = { ...real.contracts, ...more.contracts };
  const rules = { ...{ folders, host, features, contracts, pure }, allowed: NONE };
  /** Where a feature gets the types of a list: the contract, or else the list itself. */
  const typesOf = (list) =>
    `../../${Object.keys(contracts).find((one) => contracts[one].includes(list)) ?? list}`.slice(
      0,
      -".ts".length,
    );
  const isTest = (name) => /\.test\.tsx?$|\/test[^/]*$/.test(name);

  /** Boat races as they should be, with every layer, on every list. */
  const RACES = {
    "features/races/types.ts":
      'import type { Loose } from "../../play/loose";\nexport const ASKS = ["go"] as const;\nexport interface Sight { by: Loose }',
    "features/races/rules.ts":
      'import { STEP } from "../../drive/car";\nimport type { Town } from "../../play/town";\nimport { ringOf } from "./rules-ring";\nimport { ASKS, type Sight } from "./types";\nexport class Races { constructor(readonly town: Town) {} }',
    "features/races/rules-ring.ts":
      'import type { Sight } from "./types";\nexport const ringOf = 1;',
    "features/races/player.ts":
      'import type { World } from "../../play/world";\nimport { Races } from "./rules";\nexport class Racer {}',
    "features/races/actions.ts": `import type { ActionPart } from "${typesOf("play/actions.ts")}";\nimport { STEP } from "../../drive/car";\nimport { ringOf } from "./rules-ring";\nimport { ASKS } from "./types";\nexport const race = 1;`,
    "features/races/places.ts": `import type { PlacePart } from "${typesOf("play/places.ts")}";\nimport { STEP } from "../../drive/car";\nimport type { Sight } from "./types";\nexport const rings = 1;`,
    "features/races/icons.tsx":
      'import type { ReactElement } from "react";\nexport const race: ReactElement = <path />;',
    "features/races/wire.ts":
      'import type { WirePart } from "../../room/part";\nimport type { Near } from "../../room/wire";\nimport type { Sight } from "./types";\nexport const RACES = {};',
    "features/races/host.ts":
      'import type { Host } from "../../room/part";\nimport { ASKS } from "./types";\nexport const hears = {};',
    "features/races/round.ts": `import type { RoundPart } from "${typesOf("room/roundparts.ts")}";\nimport { ringOf } from "./rules-ring";\nimport type { Sight } from "./types";\nexport const round = {};`,
    "features/races/page.ts":
      'import type { PageHost } from "../../room/part";\nimport { Races } from "./rules";\nexport class RacesOnPage extends Races {}',
    "features/races/draw.ts": `import type { Drawer } from "${typesOf("draw/drawers.ts")}";\nimport { solids } from "../../draw/solids";\nimport { ringOf } from "./rules-ring";\nexport const RACES = {};`,
    "features/races/marks.ts": `import type { MarkPart } from "${typesOf("draw/mapmarks.ts")}";\nimport { solids } from "../../draw/solids";\nimport { RACES } from "./draw";\nimport { ringOf } from "./rules-ring";\nexport const start = 1;`,
    "features/races/sound.ts":
      'import type { Ear } from "../../sound/part";\nimport { mixer } from "../../sound/mixer";\nexport const RACES = {};',
    "features/races/hud.tsx": `import type { LineNow } from "${typesOf("room/lines.ts")}";\nimport { Icon } from "../../designer/icon";\nimport { mixer } from "../../sound/mixer";\nimport "./hud.css";\nexport const Line = 1;`,
    "features/races/hud.css": "",
    "features/races/app.tsx": `import type { AppPart } from "${typesOf("room/apps.tsx")}";\nimport type { Near } from "../../room/wire";\nimport { Icon } from "../../designer/icon";\nimport { RACES } from "./draw";\nimport "./app.css";\nexport const app = 1;`,
    "features/races/app.css": "",
    "features/races/rules.test.ts":
      'import { test } from "vitest";\nimport { Town } from "../../play/town";\nimport { Line } from "./hud";',
    "features/races/rules.json": "{}",
    "features/races/testlap.ts": 'import { Town } from "../../play/town";',
  };
  const GAME = {
    "room/worker.ts": 'import "./city";',
    "room/city.ts": 'import { Town } from "../play/town";\nimport { PARTS } from "./parts";',
    "room/part.ts": 'import type { Town } from "../play/town";',
    "room/parts.ts": 'import { RACES } from "../features/races/wire";',
    "room/wire.ts": 'import type { Sight } from "../features/races/types";',
    "room/lines.ts": 'import { Line } from "../features/races/hud";',
    "room/names.ts": "",
    "play/town.ts":
      'import { SYSTEMS } from "./systems";\nimport type { Sight } from "../features/races/types";',
    "play/systems.ts":
      'import { Races } from "../features/races/rules";\nimport type { Town } from "./town";',
    "play/world.ts": 'import { Racer } from "../features/races/player";',
    ...{ "play/indoors.ts": "", "play/part.ts": "", "play/loose.ts": "", "drive/car.ts": "" },
    "draw/drawers.ts": 'import { RACES } from "../features/races/draw";',
    "draw/solids.ts": "",
    // A test in another folder may take what it wants.
    "play/town.test.ts": 'import { ringOf } from "../features/races/rules-ring";',
    "sound/part.ts": 'import type { World } from "../play/world";',
    "sound/parts.ts": 'import { RACES } from "../features/races/sound";',
    "sound/mixer.ts": "",
    "designer/icon.tsx": "",
    // These take every value of a feature.
    "draw/mapmarks.ts": 'import { start } from "../features/races/marks";',
    "play/actions.ts": 'import { race } from "../features/races/actions";',
    "play/places.ts": 'import { rings } from "../features/races/places";',
    "designer/wheelsigns.tsx": 'import { race } from "../features/races/icons";',
    "scenes/door.ts":
      'import { Races } from "../features/races/rules";\nexport { ringOf } from "../features/races/rules-ring";',
    "scenes/shape.ts": 'import { Races } from "../features/races/rules";',
  };
  // Whoever adds a list or a contract to structure.json does not have to come here: it takes all that it may.
  for (const [list, layers] of Object.entries(features.lists)) {
    const to = path.posix.relative(path.posix.dirname(list), "features/races");
    GAME[list] ??= layers.map((one) => `import { ${one} } from "${to}/${one}";`).join("\n");
  }
  for (const contract of Object.keys(contracts)) GAME[contract] ??= "";
  /** What the guard says when this is different. `add`: lines before those that are there. */
  const problems = (change = {}, add = {}) => {
    const all = { ...GAME, ...RACES, ...change };
    for (const [name, line] of Object.entries(add)) all[name] = `${line}\n${all[name] ?? ""}`;
    const [code, tests] = [new Map(), new Map()];
    for (const [name, text] of Object.entries(all)) {
      if (/\.tsx?$/.test(name)) (isTest(name) ? tests : code).set(name, text);
    }
    const names = Object.keys(all).filter((name) => name.startsWith("features/"));
    return judge(look(code, rules, "{}", tests, names), rules).problems;
  };
  /** One problem, that says this. */
  const isRed = (found, ...says) => {
    assert.equal(found.length, 1, `${says[0]}: ${found.join("\n\n") || "nothing is red"}`);
    for (const say of says) assert.match(found[0], say);
  };

  test("one that keeps to the rules is green, with every layer and on every list", () => {
    assert.deepEqual(problems(), []);
  });

  test("it never uses another feature, no type either, and a test neither", () => {
    const police = { "features/police/types.ts": "", "features/police/rules.ts": "" };
    for (const line of [
      'import { law } from "../police/rules";',
      'import type { Law } from "../police/types";',
      'export const later = () => import("../police/rules");',
      'export type Law = import("../police/types").Law;',
      'export { law } from "../police/rules";',
    ]) {
      const found = problems(police, { "features/races/rules.ts": line });
      isRed(found, /features\/races\/rules\.ts:1 takes .+ from features\/police/, /never uses/);
    }
    const inTest = { "features/races/rules.test.ts": 'import { law } from "../police/rules";' };
    isRed(problems(police, inTest), /rules\.test\.ts:1 takes features\/police\/rules\.ts/);
    assert.deepEqual(problems(police), []);
  });

  test("a name that says no layer is red, and says which there are", () => {
    for (const name of ["index.ts", "logic.ts", "rules.tsx", "ring-rules.ts", "Hud.tsx", "a.md"]) {
      isRed(problems({ [`features/races/${name}`]: "" }), /has no place/, /types\.ts, rules\.ts/);
    }
    isRed(problems({ "features/races/draw.css": "" }), /has no place/, /hud\.css/);
    isRed(problems({ "features/races/draw.json": "{}" }), /has no place/, /pins/);
    isRed(problems({ "features/races/rules/ring.ts": "" }), /no folders in it.+rules-ring\.ts/);
    isRed(problems({ "features/races/rules/ring.test.ts": "" }), /no folders in it/);
    isRed(problems({ "features/shared.ts": "" }), /It is in no feature/);
    isRed(problems({ "features/testrace.ts": "" }), /It is in no feature/);
    isRed(problems({ "features/races/scene.ts": "" }), /A scene stays in scenes\//);
  });

  test("a wrong name is the only problem, whoever uses that file and whatever it uses", () => {
    const logic = { "features/races/logic.ts": "" };
    for (const add of [
      { "features/races/logic.ts": 'import { a } from "./hud";' },
      { "features/races/logic.ts": 'import { a } from "../../room/names";' },
      { "features/races/rules.ts": 'import { a } from "./logic";' },
      { "play/loose.ts": 'import { a } from "../features/races/logic";' },
    ]) {
      isRed(problems(logic, add), /^features\/races\/logic\.ts has no place/);
    }
  });

  test("a layer takes values only from the folders of its own kind", () => {
    for (const [layer, from] of [
      ["types", "play/loose"],
      ["rules", "room/names"],
      ["rules", "draw/solids"],
      ["player", "room/names"],
      ["actions", "designer/icon"],
      ["places", "room/names"],
      // Whatever a picture loads, the wheel would load too: also a style sheet, at another place than now.
      ["icons", "designer/icon"],
      ["wire", "draw/solids"],
      ["host", "sound/mixer"],
      ["host", "designer/icon"],
      ["round", "draw/solids"],
      ["page", "room/names"],
      ["draw", "sound/mixer"],
      ["sound", "draw/solids"],
      ["hud", "room/names"],
    ]) {
      const file = `features/races/${layer}.ts${["hud", "icons"].includes(layer) ? "x" : ""}`;
      const found = problems({}, { [file]: `import { a } from "../../${from}";` });
      const why = ["types", "icons"].includes(layer)
        ? /takes only types/
        : /may take values from: /;
      isRed(found, new RegExp(`races/${layer}\\.tsx?:1 takes a from ${from}`), why);
    }
    const host = { "features/races/host.ts": 'import { a } from "../../room/names";' };
    assert.deepEqual(problems({}, host), []);
    // A folder without a rule is a low one, for everybody.
    const low = { "features/races/rules.ts": 'import { a } from "../../low/a";' };
    assert.deepEqual(problems({ "low/a.ts": "" }, low), []);
  });

  test("and types too", () => {
    for (const [layer, from] of [
      ["types", "room/wire"],
      ["rules", "room/part"],
      ["draw", "room/wire"],
      ["sound", "draw/solids"],
    ]) {
      const file = `features/races/${layer}.ts`;
      const found = problems({}, { [file]: `import type { A } from "../../${from}";` });
      isRed(found, new RegExp(`races/${layer}\\.ts:1 takes A from ${from}`), /may take types from/);
    }
    // Without a screen is about what loads, and a type does not.
    const type = { "features/races/wire.ts": 'import type { A } from "../../draw/solids";' };
    assert.deepEqual(problems({}, type), []);
  });

  test("inside of its folder it only goes down", () => {
    for (const [from, to] of [
      ["types", "rules"],
      ["rules", "wire"],
      ["rules", "player"],
      ["wire", "host"],
      ["wire", "round"],
      ["round", "host"],
      ["host", "round"],
      ["host", "page"],
      ["page", "host"],
      ["draw", "hud"],
      ["draw", "sound"],
      ["sound", "wire"],
    ]) {
      const line = { [`features/races/${from}.ts`]: `import type { A } from "./${to}";` };
      const found = problems({}, line);
      const says = `races/${from}\\.ts:1 takes A from features/races/${to}`;
      assert.ok(
        found.some((one) => new RegExp(says).test(one)),
        `${says}: ${found.join("\n\n")}`,
      );
    }
    const says = (from, to) =>
      problems({}, { [`features/races/${from}.ts`]: `import type { A } from "./${to}";` }).join();
    assert.match(says("types", "rules"), /Of its own folder `types` may use: nothing\./);
    assert.match(says("draw", "sound"), /Of its own folder `draw` may use: types, rules\./);
  });

  test("what the line and the app both show is in a second file of the app, and never in the main one", () => {
    const cards = { "features/races/app-cards.tsx": "export const cards = 1;" };
    const takes = (from, to) => ({
      [`features/races/${from}.tsx`]: `import { cards } from "./${to}";`,
    });
    assert.deepEqual(problems(cards, takes("hud-line", "app-cards")), []);
    // The main one has a style sheet, and the order of the sheets does not show it: the list loads the apps first.
    const main = { "features/races/app.tsx": "export const cards = 1;" };
    const found = problems(main, takes("hud-line", "app")).join("\n");
    assert.match(found, /hud-line\.tsx:1 takes cards from features\/races\/app\.tsx/);
    assert.match(found, /And a second file of `app`, such as `app-cards`\./);
    // And the app takes nothing of the line, the second file of it neither.
    const line = { "features/races/hud-line.tsx": "export const cards = 1;" };
    const back = problems(line, takes("app-cards", "hud-line")).join("\n");
    assert.match(back, /app-cards\.tsx:1 takes cards from features\/races\/hud-line\.tsx/);
  });

  test("and that second file takes nothing of the main one, or the line would load it after all", () => {
    const line = {
      "features/races/app.tsx": "export const cards = 1;",
      "features/races/hud-line.tsx": 'import { more } from "./app-extra";',
    };
    for (const extra of [
      'import { cards } from "./app";\nexport const more = cards;',
      'export { cards as more } from "./app";',
      'import "./app";\nexport const more = 1;',
    ]) {
      const found = problems(line, { "features/races/app-extra.tsx": extra }).join("\n");
      assert.match(found, /app-extra\.tsx:1 .*features\/races\/app\.tsx/);
      assert.match(found, /`hud` may use a second file of `app`, and would load the main one/);
    }
    // The other way round is what a second file is for. And of a layer that is under no `second` it may be both.
    const cards = { "features/races/app-extra.tsx": "export const more = 1;" };
    const app = { "features/races/app.tsx": 'import { more } from "./app-extra";' };
    assert.deepEqual(problems(cards, app), []);
    const sea = { "features/races/rules-sea.ts": 'import { Races } from "./rules";' };
    assert.deepEqual(problems(sea, {}), []);
  });

  test("two files of one layer do not go round, not with types either", () => {
    const back = { "features/races/rules-ring.ts": 'import type { Races } from "./rules";' };
    isRed(
      problems({}, back),
      /go round in a circle, types counted too/,
      /rules-ring\.ts:1 imports/,
    );
    const values = { "features/races/rules-ring.ts": 'import { Races } from "./rules";' };
    isRed(problems({}, values), /A new circle of 2 files that take values/);
  });

  test("only a list takes a value from it, and only from its own layer", () => {
    const from = (file, line) => problems({}, { [file]: line });
    const value = 'import { a } from "../features/races/rules";';
    isRed(from("play/town.ts", value), /play\/town\.ts:1 takes a/, /Only a list/, /the lead/);
    isRed(from("play/town.ts", value), /play\/systems\.ts \(rules\)/, /scenes\/door\.ts \(all\)/);
    isRed(from("room/city.ts", 'import { a } from "../features/races/host";'), /Only a list/);
    isRed(from("scenes/kit.ts", value), /Only a list/);
    isRed(from("draw/drawers.ts", value), /This list takes only the file `draw` of a feature/);
    isRed(from("play/world.ts", value), /only the file `player`/);
    const second = 'import { a } from "../features/races/rules-ring";';
    isRed(from("play/systems.ts", second), /only the file `rules`/);
    const later = 'export const a = () => import("../features/races/draw");';
    isRed(from("draw/solids.ts", later), /Only a list/);
  });

  test("others know only its types", () => {
    const from = (line) => problems({}, { "play/loose.ts": line });
    assert.deepEqual(from('import type { A } from "../features/races/rules";').length, 1);
    isRed(
      from('import type { A } from "../features/races/rules-ring";'),
      /only those in its `types/,
    );
    isRed(from('import { ASKS } from "../features/races/types";'), /Only a list takes a value/);
  });

  test("what it says of itself leans on nobody who leans on it", () => {
    // The town takes the type of the sight, and now the sight takes that of the town.
    const line = 'import type { Town } from "../../play/town";';
    const withCircles = { ...rules, typeCircles: [["play/town.ts", "play/systems.ts"]] };
    const all = { ...GAME, ...RACES };
    const judged = (more) => {
      const code = Object.entries({ ...all, ...more }).filter(
        ([name]) => /\.tsx?$/.test(name) && !isTest(name),
      );
      return judge(look(new Map(code), withCircles), withCircles).problems;
    };
    assert.deepEqual(judged({}), []);
    const found = judged({
      "features/races/types.ts": `${line}\n${RACES["features/races/types.ts"]}`,
    });
    isRed(found, /^features\/races\/types\.ts: new in a circle/);
  });

  test("it takes only types from a list, and nothing from one that has a contract", () => {
    const from = (layer, line) => problems({}, { [`features/races/${layer}`]: line });
    const drawers = 'import { DRAWERS } from "../../draw/drawers";';
    const says = /take only types from it|What it asks of one is in/;
    assert.ok(from("draw.ts", drawers).some((one) => says.test(one)));
    const parts = 'import type { Hearing } from "../../sound/parts";';
    isRed(from("sound.ts", parts), /is in sound\/part\.ts: take that/);
    isRed(
      from("wire.ts", 'import type { Part } from "../../room/parts";'),
      /is in room\/part\.ts: take that/,
    );
  });

  describe("a line that somebody forgot", () => {
    const listsOf = (layer) =>
      Object.keys(features.lists).filter((list) => features.lists[list].includes(layer));
    /** The lists of a layer, with nothing in them. */
    const empty = (layer) => Object.fromEntries(listsOf(layer).map((list) => [list, ""]));
    const guarded = Object.keys(features.layers).filter((layer) => {
      return features.layers[layer].taken || features.layers[layer].whole;
    });

    test("is red for every layer that needs one, and says where it goes", () => {
      assert.equal(guarded.length, 12);
      for (const layer of guarded) {
        const says = `features/races/${layer}\\.tsx? is in no list[\\s\\S]+goes in ${listsOf(layer).join(" or ")}`;
        isRed(problems(empty(layer)), new RegExp(says));
      }
    });

    test("is not asked of the rules, a player and the types: those are guarded elsewhere", () => {
      for (const layer of ["rules", "player"]) {
        const { [listsOf("page")[0]]: page, ...others } = empty(layer);
        assert.deepEqual(problems(others), [], `${layer}, but for ${page}`);
      }
      assert.deepEqual(problems({ "play/town.ts": 'import "./systems";', "room/wire.ts": "" }), []);
    });

    test("is red for one of two buttons as well, and never for a type", () => {
      const { "features/races/actions.ts": own } = RACES;
      const two = `${own}\nexport const flag = 2;\nexport function horn() {}`;
      isRed(
        problems({ "features/races/actions.ts": two }),
        /^`flag`, `horn` of features\/races\/actions\.ts is in no list[\s\S]+play\/actions\.ts/,
      );
      const type = `${own}\nexport type Flag = 2;\nexport interface Horn {}`;
      assert.deepEqual(problems({ "features/races/actions.ts": type }), []);
      // Whatever else is in the file of another layer can be for its own folder.
      const wire = `${RACES["features/races/wire.ts"]}\nexport const flag = 2;`;
      assert.deepEqual(problems({ "features/races/wire.ts": wire }), []);
    });

    test("is no line when a list only loads the file, or takes a type from it", () => {
      for (const line of [
        'import "../features/races/sound";',
        'import { type RACES } from "../features/races/sound";',
      ]) {
        isRed(problems({ "sound/parts.ts": line }), /races\/sound\.ts is in no list/);
      }
    });

    test("is not there for a sound that its own screen makes, and the message says so", () => {
      const none = { "sound/parts.ts": "" };
      const line = 'import { RACES } from "./sound";';
      assert.deepEqual(problems(none, { "features/races/hud.tsx": line }), []);
      isRed(problems(none), /races\/sound\.ts is in no list/, /Or its own `hud\.tsx` calls it/);
      // A second file has no line itself, so it says nothing.
      isRed(
        problems({ ...none, "features/races/hud-line.tsx": line }),
        /races\/sound\.ts is in no list/,
      );
    });

    test("is there for every other file, also when its own folder takes something of it", () => {
      for (const [by, layer] of [
        ["hud.tsx", "draw"],
        ["host.ts", "wire"],
      ]) {
        const line = { [`features/races/${by}`]: `import { RACES } from "./${layer}";` };
        const says = new RegExp(`races/${layer}\\.ts is in no list`);
        const found = problems(empty(layer), line);
        isRed(found, says);
        assert.doesNotMatch(found[0], /calls it/);
      }
      // And a button that only its own folder uses is still in no list.
      const buttons = { "play/actions.ts": "" };
      const own = { "features/races/actions.ts": 'import { race as r } from "./actions-more";' };
      const more = { "features/races/actions-more.ts": "export const race = 1;" };
      isRed(problems({ ...buttons, ...more }, own), /`race` of features\/races\/actions\.ts/);
    });

    // Most of these are red for something else as well. That does not take the place of the line.
    test("is there still when somebody takes it who has no line to give", () => {
      const isIn = (found, says) =>
        assert.ok(
          found.some((one) => says.test(one)),
          `${says}: ${found.join("\n\n") || "nothing is red"}`,
        );
      const button = 'import { race } from "./actions";';
      isIn(
        problems({ "play/actions.ts": "" }, { "features/races/hud.tsx": button }),
        /`race` of features\/races\/actions\.ts is in no list/,
      );
      const sound = /^features\/races\/sound\.ts is in no list/;
      const none = { "sound/parts.ts": "" };
      // A main file, but of another feature.
      const police = { "features/police/hud.tsx": 'import { RACES } from "../races/sound";' };
      isIn(problems({ ...none, ...police }), sound);
      // A list, but of another layer.
      const drawers = { "draw/drawers.ts": 'import { RACES } from "../features/races/sound";' };
      isIn(problems(none, drawers), sound);
      // The door of the scenes takes everything, and is no list of the game.
      const door = { "scenes/door.ts": 'import { RACES } from "../features/races/draw";' };
      isRed(problems(empty("draw"), door), /races\/draw\.ts is in no list/);
    });
  });

  test("a contract takes only types", () => {
    for (const file of Object.keys(contracts)) {
      const found = problems({}, { [file]: 'import { STEP } from "../drive/car";' });
      isRed(found, /takes a value from \.\.\/drive\/car, and that file is a contract/);
      isRed(problems({}, { [file]: 'import { useState } from "react";' }), /is a contract/);
    }
  });

  test("the host never loads the screen of a feature", () => {
    // Red as well for who takes it. This is about the way there: a list that the host loads.
    const lists = { ...features.lists, "room/names.ts": ["draw", "hud", "sound"] };
    const open = { ...rules, features: { ...features, lists } };
    for (const layer of ["draw", "sound", "hud"]) {
      const code = new Map(
        Object.entries({
          ...{ ...GAME, ...RACES },
          "room/city.ts": 'import "./names";',
          "room/names.ts": `import { a } from "../features/races/${layer}";`,
        }).filter(([name]) => /\.tsx?$/.test(name) && !isTest(name)),
      );
      isRed(judge(look(code, open), open).problems, /and the host loads that file/);
    }
  });

  test("its style sheet is loaded by its own screen and by nobody else, and it loads no other", () => {
    for (const [file, line] of [
      ["room/lines.ts", 'import "../features/races/hud.css";'],
      ["features/races/draw.ts", 'import "./hud.css";'],
      ["features/races/app.tsx", 'import "./hud.css";'],
      ["features/races/hud.tsx", 'import "./app.css";'],
      ["features/races/hud.tsx", 'import "../../designer/pads.css";'],
    ]) {
      isRed(problems({}, { [file]: line }), /The style sheet of a feature is `hud\.css`/);
    }
    // A second file neither: the line may use that one of the app, and would load the sheet with it.
    for (const layer of ["app", "hud"]) {
      const next = { [`features/races/${layer}-next.tsx`]: `import "./${layer}.css";` };
      isRed(problems(next, {}), /Only the file of the same name loads that/);
    }
    const second = { "features/races/hud-line.css": "" };
    assert.deepEqual(
      problems(second, { "features/races/hud.tsx": 'import "./hud-line.css";' }),
      [],
    );
  });

  test("a list or a contract that is gone is red, or that rule would stop without a word", () => {
    for (const [file, under] of [
      ["draw/drawers.ts", "lists"],
      ["play/part.ts", "contracts"],
    ]) {
      const code = Object.entries(GAME).filter(([name]) => name !== file);
      const without = new Map(
        [...code, ...Object.entries(RACES)].filter(([n]) => /\.tsx?$/.test(n)),
      );
      for (const name of without.keys()) if (isTest(name)) without.delete(name);
      const found = judge(look(without, rules), rules).problems;
      isRed(found, new RegExp(`^${file} is not there.+under "${under}"`));
    }
  });
};
describe("a feature folder", ofFeatures({}));
// Those that the parts K5, N2, S1, S2 and X0 add, one line each. By then they are in both.
describe(
  "a feature folder, with the lists and contracts that are coming",
  ofFeatures({
    lists: { "room/pagesystems.ts": ["rules", "page"], "room/hear/table.ts": ["host"] },
    contracts: {
      "draw/part.ts": ["draw/drawers.ts"],
      "designer/part.ts": ["designer/hudparts.ts"],
      "room/linepart.ts": ["room/lines.ts"],
    },
  }),
);

describe("the guard on a game on disk", () => {
  test("it finds every file of a feature, whatever it is, and the rest of the game", () => {
    const game = mkdtempSync(path.join(tmpdir(), "structure-"));
    const put = (name, text = "") => {
      mkdirSync(path.dirname(path.join(game, name)), { recursive: true });
      writeFileSync(path.join(game, name), text);
    };
    const rules = {
      ...{ ...RULES, features: { layers: { rules: { values: "play", own: [] } }, lists: {} } },
    };
    const says = () => judge(lookAt(game, rules), rules).problems.map((one) => one.split("\n")[0]);
    try {
      for (const name of ["src/room/worker.ts", "cli/page.ts"]) put(name);
      put("package.json", "{}");
      assert.deepEqual(says(), []);
      put("src/features/races/rules.ts");
      put("src/features/races/.DS_Store");
      assert.deepEqual(says(), []);
      put("src/features/races/scene.ts");
      put("src/features/races/map.png");
      put("src/features/races/rules/ring.ts");
      put("src/features/loose.css");
      put("src/features/races/rules.test.ts", 'import { a } from "../police/rules";');
      put("src/features/police/rules.ts");
      assert.deepEqual(says(), [
        "features/loose.css has no place in the feature loose.css.",
        "features/races/map.png has no place in the feature races.",
        "features/races/rules/ring.ts has no place in the feature races.",
        "features/races/scene.ts has no place in the feature races.",
        "features/races/rules.test.ts:1 takes features/police/rules.ts.",
      ]);
    } finally {
      rmSync(game, { recursive: true });
    }
  });
});

describe("rules without a screen, chance, a clock or timers", () => {
  const { folders, host, features, pure, screens } = JSON.parse(
    readFileSync(path.resolve(import.meta.dirname, "../games/crime-or-die/structure.json"), "utf8"),
  );
  const { layers } = features;
  const rules = {
    ...{ folders, host, pure, screens, features: { layers, lists: {} } },
    allowed: NONE,
  };
  const uses = (text, file = "play/a.ts") => {
    const files = new Map(Object.entries({ "room/worker.ts": "", [file]: `\n${text}` }));
    return judge(look(files, rules), rules).problems;
  };

  test("they are red in the folders of the rules, and in the layers of a feature that are rules", () => {
    for (const text of [
      "const a = Math.random();",
      "const a = [1].map(Math.random);",
      'const a = Math["random"]();',
      "const { random } = Math;",
      "const a = Date.now();",
      "const a = new Date();",
      "const a = new Date;",
      "const a = Date();",
      "const a = performance.now();",
      "setTimeout(() => {}, 1);",
      "const later = setInterval;",
      "requestAnimationFrame(() => {});",
      "const a = crypto.randomUUID();",
      "const a = { crypto };",
      "globalThis.setTimeout(() => {}, 1);",
      "const a = window.Math.random();",
      "const { setTimeout: later } = globalThis;",
      "const { now } = performance;",
      "const a = Date(1);",
      "const a = [1]; const b = a[Math.random()];",
      "const { a = Math.random() } = {};",
      "const { a: { b = Date.now() } } = { a: {} };",
      'const a = document.createElement("canvas");',
      "const a = window.innerWidth;",
      "const a = globalThis.document;",
      "const { language } = navigator;",
      'localStorage.setItem("a", "1");',
    ]) {
      const found = uses(text);
      assert.equal(found.length, 1, `${text}: ${found}`);
      assert.match(found[0], /^play\/a\.ts:2 uses /, text);
    }
    for (const layer of ["types", "rules", "player", "wire"]) {
      assert.equal(uses("Math.random();", `features/races/${layer}.ts`).length, 1, layer);
    }
    for (const folder of ["map", "drive", "people", "shops", "casino", "traffic"]) {
      assert.equal(uses("Math.random();", `${folder}/a.ts`).length, 1, folder);
    }
  });

  test("a name of the file itself, a moment that is given, a type and a text are fine", () => {
    for (const text of [
      "const a = Math.floor(1);",
      "const a = new Date(0);",
      "const window = { x: 1 }; const a = window.x;",
      "const a = (performance: number) => performance * 2;",
      "const a = { crypto: 1 }; const b = a.crypto;",
      "const { crypto: b } = { crypto: 1 };",
      "function setTimeout() {} setTimeout();",
      "let a: ReturnType<typeof setTimeout>;",
      "interface A { performance: number }",
      '// Math.random()\nconst a = "Math.random()";',
      "class Game { setTimeout() {} go() { this.setTimeout(); } }",
      "const a = { crypto: { x: 1 } }; const b = a.crypto.x;",
      "const a = { Math: { random: () => 1 } }; const b = a.Math.random();",
      "const a = [1]; const i = 0; const b = a[i];",
      "for (const { a } of [{ a: 1 }]) a;",
    ]) {
      assert.deepEqual(uses(text), [], text);
    }
  });

  test("a package that draws is red there, and in what a feature has on the host", () => {
    for (const line of [
      'import { useState } from "react";',
      'import { createRoot } from "react-dom/client";',
      'import { Stage } from "@games/stage";',
      'export { Stage } from "@games/stage/light";',
      'const a = () => import("@games/react");',
    ]) {
      for (const file of ["play/a.ts", "features/races/rules.ts", "features/races/host.ts"]) {
        const found = uses(line, file);
        assert.equal(found.length, 1, `${file}, ${line}: ${found}`);
        assert.match(found[0], /:2 uses .+, and that draws\./);
      }
      assert.deepEqual(uses(line, "features/races/hud.tsx"), []);
      assert.deepEqual(uses(line, "draw/a.ts"), []);
    }
    for (const line of [
      'import type { ReactNode } from "react";',
      'import { deal } from "@games/cards";',
      'import { a } from "reactor";',
    ]) {
      assert.deepEqual(uses(line), [], line);
    }
  });

  test("a screen may look at the clock, and the page and the drawing of a feature too", () => {
    for (const file of ["draw/a.ts", "room/a.ts", "features/races/draw.ts"]) {
      assert.deepEqual(uses("const a = performance.now();", file), [], file);
    }
  });
});

describe("what a file gives on", () => {
  const given = (text) =>
    reexportsOf(parse(text)).map(({ to, name, line }) => `${line} ${to} ${name}`);

  test("is found however it is written, types too", () => {
    for (const [text, name] of [
      ['export { a } from "./b";', "a"],
      ['export { a as c } from "./b";', "a"],
      ['export type { a } from "./b";', "a"],
      ['export { type a } from "./b";', "a"],
      ['export * from "./b";', "*"],
      ['export * as b from "./b";', "*"],
      ['import { a } from "./b"; export { a };', "a"],
      ['import { a as c } from "./b"; export { c as d };', "a"],
      ['import type { a } from "./b"; export type { a };', "a"],
      ['export { a }; import { a } from "./b";', "a"],
      ['import a from "./b"; export { a };', "default"],
      ['import a from "./b"; export default a;', "default"],
      ['import * as b from "./b"; export { b };', "*"],
    ]) {
      assert.deepEqual(given(text), [`1 ./b ${name}`], text);
    }
    for (const text of [
      "const a = 1; export { a };",
      'import { a } from "./b"; export const c = a();',
      'import { a } from "./b"; const c = 1; export { c as a };',
      "export default function a() {}",
      "const a = 1; export default a;",
      "export default { a: 1 };",
      '// export { a } from "./b";',
    ]) {
      assert.deepEqual(given(text), [], text);
    }
  });

  const judged = (files, reexports) => {
    const rules = { ...RULES, reexports };
    const all = new Map(Object.entries({ "room/worker.ts": "", "play/b.ts": "", ...files }));
    return judge(look(all, rules), rules);
  };

  test("a new one is red, and says which line to add when it is meant so", () => {
    const files = { "play/a.ts": '\nexport { b, c } from "./b";' };
    const { problems } = judged(files, { "play/a.ts": { "play/b.ts": ["b"] } });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /play\/a\.ts:2 gives on c from play\/b\.ts/);
    assert.ok(problems[0].endsWith('"play/a.ts": { "play/b.ts": ["c"] }'), problems[0]);
    const both = judged(files, { "play/a.ts": { "play/b.ts": ["b", "c"] } });
    assert.deepEqual([both.problems, both.hints], [[], []]);

    // Two lines from the same file are one line there.
    const apart = { "play/a.ts": 'export { b } from "./b";\nexport { c } from "./b";' };
    assert.ok(judged(apart, {}).problems[0].endsWith('{ "play/b.ts": ["b","c"] }'));
  });

  test("a line is good for that name, out of that file, in that file only", () => {
    const known = { "play/a.ts": { "play/b.ts": ["b"] } };
    const other = { "play/c.ts": "" };
    for (const files of [
      { "play/a.ts": 'export { x } from "./b";' },
      { "play/a.ts": 'export { b } from "./c";' },
      { "play/d.ts": 'export { b } from "./b";' },
    ]) {
      assert.equal(judged({ ...other, ...files }, known).problems.length, 1);
    }
  });

  test("a barrel is there to give things on", () => {
    const rules = { ...RULES, reexports: {}, barrels: { "play/index.ts": ["play"] } };
    const files = {
      "play/index.ts": 'export * from "./b";',
      "play/b.ts": "",
      "room/worker.ts": "",
    };
    assert.deepEqual(judge(look(new Map(Object.entries(files)), rules), rules).problems, []);
  });

  test("one that is gone is a hint, and a file with a star may give on all it wants", () => {
    const gone = judged({}, { "play/a.ts": { "play/b.ts": ["b"] } });
    assert.deepEqual(gone.problems, []);
    assert.deepEqual(gone.hints, ["reexports: play/a.ts -> play/b.ts: b"]);
    const star = judged({ "play/a.ts": 'export * from "./b";' }, { "play/a.ts": "*" });
    assert.deepEqual([star.problems, star.hints], [[], []]);
  });
});

describe("circles with types, by name", () => {
  const FILES = {
    "play/town.ts": 'import { law } from "./law";',
    "play/law.ts": 'import type { Town } from "./town";',
    "play/ship.ts": 'import type { Boat } from "./boat";',
    "play/boat.ts": 'import type { Ship } from "./ship";',
  };
  const GROUPS = [
    ["play/town.ts", "play/law.ts", "play/town/*"],
    ["play/ship.ts", "play/boat.ts"],
  ];
  const judged = (files, typeCircles = GROUPS) => {
    const rules = { ...RULES, typeCircles };
    const all = new Map(Object.entries({ "room/worker.ts": "", ...FILES, ...files }));
    return judge(look(all, rules), rules);
  };

  test("those of today are green, and one that is gone is a hint", () => {
    assert.deepEqual(judged({}).problems, []);
    const less = judged({ "play/law.ts": "", "play/ship.ts": "" });
    assert.deepEqual(less.problems, []);
    assert.deepEqual(less.hints, [
      "typeCircles: play/town.ts",
      "typeCircles: play/law.ts",
      "typeCircles: play/ship.ts",
      "typeCircles: play/boat.ts",
    ]);
  });

  test("a new one is red once, with the shortest way round", () => {
    const { problems } = judged({
      "play/a.ts": 'import type { B } from "./b";',
      "play/b.ts": '\nimport type { A } from "./a";',
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^play\/a\.ts, play\/b\.ts: new in a circle of 2 files/);
    assert.match(problems[0], /play\/b\.ts:2 imports a type from play\/a\.ts/);
  });

  test("one type at the wrong place is one problem, with all names and three ways round", () => {
    // As the parts of the sound that took their type from their own list.
    const parts = ["a", "b", "c", "d", "e"];
    const files = Object.fromEntries(
      parts.map((name) => [`play/${name}.ts`, 'import type { Part } from "./list";']),
    );
    files["play/list.ts"] = parts.map((name) => `import { ${name} } from "./${name}";`).join("\n");
    const { problems } = judged(files);
    assert.equal(problems.length, 1);
    const names = ["a", "list", "b", "c", "d", "e"].map((name) => `play/${name}.ts`).join(", ");
    assert.ok(problems[0].startsWith(`${names}: new in a circle of 6 files`), problems[0]);
    assert.equal(problems[0].match(/imports a type from play\/list\.ts/g).length, 3);
    assert.match(problems[0], /play\/list\.ts:1 imports play\/a\.ts\n/);
  });

  test("a part of a hub is in its circle by its folder, and whom it pulls in is red", () => {
    const files = {
      "play/town.ts": 'import { law } from "./law";\nimport { fire } from "./town/fire";',
      "play/town/fire.ts": 'import type { Town } from "../town";',
    };
    assert.deepEqual(judged(files).problems, []);
    const { problems } = judged({
      ...files,
      "play/town/fire.ts": `${files["play/town/fire.ts"]}\nimport { hose } from "../hose";`,
      "play/hose.ts": 'import type { Town } from "../play/town";',
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^play\/hose\.ts: new in a circle of 4 files/);
  });

  test("two that become one are red, also when a part of a hub does it", () => {
    for (const from of ["play/town.ts", "play/town/fire.ts"]) {
      const use = 'import { law } from "./law";\nimport { fire } from "./town/fire";';
      const files = {
        "play/town.ts": use,
        "play/town/fire.ts": 'import type { Town } from "../town";',
        "play/ship.ts": `${FILES["play/ship.ts"]}\nimport type { Town } from "./town";`,
      };
      files[from] += `\nimport type { Ship } from "${from === "play/town.ts" ? "./" : "../"}ship";`;
      const { problems } = judged(files);
      assert.equal(problems.length, 1, from);
      assert.match(problems[0], /became one: the one with play\/town\.ts, the one with play\/ship/);
      assert.match(problems[0], /play\/ship\.ts:2 imports a type from play\/town\.ts/);
    }
  });

  test("a circle of values is red once, and not here too", () => {
    const { problems } = judged({
      "play/a.ts": 'import { b } from "./b";',
      "play/b.ts": 'import { a } from "./a";',
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /A new circle of 2 files that take values/);
  });
});

test("the report says `for now` only behind what is there", () => {
  const files = { "shops/b.ts": 'import { a } from "../play/a";', "play/a.ts": "" };
  const lines = report(guard(files).seen).split("\n");
  const line = (says) => lines.find((one) => one.includes(says));
  assert.match(line("Values the wrong way"), / 1 \(allowed for now\)$/);
  assert.match(line("Circles of values"), / 0 with 0 files$/);
  assert.match(line("Files changed on load"), / 0$/);
});

describe("the game itself", () => {
  const game = path.resolve(import.meta.dirname, "../games/crime-or-die");
  const text = readFileSync(path.join(game, "structure.json"), "utf8");
  const manifest = readFileSync(path.join(game, "package.json"), "utf8");
  const rules = JSON.parse(text);
  const files = read(game);
  const tests = read(game, true);
  const seen = lookAt(game, rules);

  test("nothing is new today, and its files are found", () => {
    assert.ok(files.size > 500);
    assert.ok(tests.size > 200);
    assert.deepEqual(judge(seen, rules, text).problems, []);
  });

  test("what --allowed prints is enough to be green", () => {
    const { problems, over } = judge(seen, { ...rules, allowed: allowedOf(seen) });
    assert.deepEqual({ problems, over }, { problems: [], over: [] });
  });

  test("what --reexports and --typecircles print is enough to be green, and nothing in it is too much", () => {
    const now = { reexports: reexportsNow(seen, rules), typeCircles: typeCirclesNow(seen, rules) };
    const { problems, hints } = judge(seen, { ...rules, ...now });
    assert.deepEqual({ problems, hints }, { problems: [], hints: [] });
  });

  test("every rule has its list: without one it would stop without a word", () => {
    for (const key of ["features", "contracts", "pure", "screens", "reexports", "typeCircles"]) {
      assert.ok(rules[key], key);
    }
    for (const { values, types, own } of Object.values(rules.features.layers)) {
      for (const folder of [values, types]) assert.ok(folder === null || rules.folders[folder]);
      for (const layer of own) assert.ok(rules.features.layers[layer], layer);
    }
    for (const folder of rules.pure) assert.ok(rules.folders[folder], folder);
    const named = rules.typeCircles.flat();
    assert.equal(new Set(named).size, named.length, "a file is in two circles");
  });

  test("a list that takes a line and does not use it is red in the lint, for each list that needs its lines", () => {
    const { layers, lists } = rules.features;
    const needs = (layer) => layers[layer].taken || layers[layer].whole;
    const asked = Object.keys(lists).filter((l) => lists[l] !== "*" && lists[l].some(needs));
    const lint = readFileSync(path.resolve(import.meta.dirname, "../biome.json"), "utf8");
    const strict = JSON.parse(lint).overrides.filter(
      ({ linter }) => linter?.rules.correctness?.noUnusedImports === "error",
    );
    assert.deepEqual(
      strict.flatMap(({ includes }) => includes).sort(),
      asked.map((list) => `games/crime-or-die/src/${list}`).sort(),
      "biome.json: the files under noUnusedImports",
    );
  });

  test("a part of the town may know the town, and nobody may pull in somebody from outside", () => {
    const withPart = (more) => {
      const all = new Map(files).set("play/town/part.ts", 'import type { Town } from "../town";');
      const use = 'import { part } from "./town/part";\n';
      all.set("play/town.ts", use + files.get("play/town.ts"));
      for (const [file, line] of Object.entries(more)) all.set(file, line + files.get(file));
      return judge(look(all, rules, manifest), rules, text).problems;
    };
    assert.deepEqual(withPart({}), []);
    // One that the town takes, that touches no other circle, and that is of no feature: those go to a folder of their own.
    const outside = "play/boxes.ts";
    assert.ok(files.has(outside), `${outside} is gone: take another one`);
    const [found, ...others] = withPart({
      [outside]: 'import type { P } from "./town/part";\n',
    });
    assert.deepEqual(others, []);
    assert.match(found, /^play\/boxes\.ts: new in a circle of \d+ files/);
  });

  test("the hints before the casino is red, on the page of a room and on that of the map maker", () => {
    const at = "designer/play.tsx";
    const early = new Map(files).set(at, `import "./hints";\n${files.get(at)}`);
    const { problems } = judge(look(early, rules, manifest), rules, text);
    assert.equal(problems.length, 2);
    // The first one behind `designer.css`: that is another one when the sheet of a feature moves.
    const [, next] = rules.sheets["room/module.ts"];
    for (const one of problems) {
      assert.ok(one.startsWith(`designer/hints.css loads before ${next} with `), one);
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
