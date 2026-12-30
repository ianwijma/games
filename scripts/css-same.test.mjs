// Run with `npm run check` (or `node --test scripts/css-same.test.mjs`).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { compare, rulesOf, slicesOf } from "./css-same.mjs";

const script = path.resolve(import.meta.dirname, "css-same.mjs");

const ONE = "/* The buttons. */\n.a {\n  color: red;\n}\n";
const TWO = "@media (max-width: 9px) {\n  .a {\n    color: blue;\n  }\n}\n.b::after {\n";
const THREE = '  content: "} /* no */ ;";\n}\n';
const OLD = ONE + TWO + THREE;
const cut = (...all) => all.map((css, k) => ({ name: `${k + 1}.css`, css }));
const same = (...all) => compare({ name: "old.css", css: OLD }, cut(...all));

describe("the rules of a sheet", () => {
  test("a block with all in it is one rule, and it says on which line that begins", () => {
    const rules = rulesOf(OLD, "old.css").map(({ text, line }) => [line, text]);
    assert.deepEqual(rules, [
      [2, ".a { color: red; }"],
      [5, "@media (max-width: 9px) { .a { color: blue; } }"],
      [10, '.b::after { content: "} /* no */ ;"; }'],
    ]);
  });
  test("texts and escapes stay as they are", () => {
    const [rule] = rulesOf(".a\\{b { content: 'it\\'s  }'; }");
    assert.equal(rule.text, ".a\\{b { content: 'it\\'s  }'; }");
  });
  test("a rule without a block counts too", () => {
    assert.equal(rulesOf('@layer a, b;\n@import "./x.css";').length, 2);
  });
  test("what is not whole is refused, with its place", () => {
    assert.throws(
      () => rulesOf(".a {}\n.b {\n", "x.css"),
      /x\.css:2 stops in the middle of a rule/,
    );
    assert.throws(() => rulesOf(".a {}\n}", "x.css"), /x\.css:2 has a } too many/);
    assert.throws(() => rulesOf(".a {}\n/* oh", "x.css"), /x\.css:2 has a comment without an end/);
    assert.throws(() => rulesOf('.a { content: "oh\n"; }'), /a text without an end/);
  });
});

describe("the index", () => {
  test("gives the slices in its order", () => {
    const index = '/* In this order. */\n@import "./b.css";\n@import url("./a.css");\n';
    assert.deepEqual(slicesOf(index), ["./b.css", "./a.css"]);
  });
  test("holds plain imports and nothing else", () => {
    for (const wrong of [
      '@import "./a.css" layer(x);',
      '@import "./a.css" screen;',
      '@import "https://a.b/c.css";',
      '@import url("./a.css";',
      '@import "./a.css");',
      ".a { color: red; }",
    ]) {
      assert.throws(
        () => slicesOf(`@import "./x.css";\n${wrong}`, "i.css"),
        /i\.css:2 is not a plain/,
      );
    }
    assert.throws(() => slicesOf("/* none */"), /imports nothing/);
    assert.throws(() => slicesOf('@import "./a.css";@import "./a.css";'), /\.\/a\.css twice/);
  });
});

describe("the slices against the old file", () => {
  test("cut between two rules they are the same", () => {
    assert.equal(same(ONE, TWO + THREE), 3);
  });
  test("another comment or empty line is not the same, and it says on which line", () => {
    const why = /Not the same bytes.*was {2}old\.css:1 {2}"\/\* The.*is {3}"\/\* Slice one/s;
    assert.throws(() => same(`/* Slice one. */\n${ONE}`, TWO + THREE), why);
    assert.throws(() => same(ONE, `${TWO + THREE}\n`), /Not the same bytes.*is {3}""/s);
    assert.throws(() => same(ONE, (TWO + THREE).trimEnd()), /Not the same bytes/);
  });
  test("a comment between two classes is not the same as a space", () => {
    const old = { name: "old.css", css: ".a/**/.b { color: red; }\n" };
    assert.throws(() => compare(old, cut(".a .b { color: red; }\n")), /Not the same bytes/);
  });
  test("another order is not the same", () => {
    assert.throws(() => same(TWO + THREE, ONE), /Another order: this rule is at 2\.css:2 now/);
  });
  test("a rule that is gone, changed, new or there twice is not the same", () => {
    assert.throws(() => same(TWO + THREE), /not in the slices.*was {2}old\.css:2 {2}\.a/s);
    assert.throws(() => same(ONE), /not in the slices.*is {3}nothing more/s);
    const pink = ONE.replace("red", "pink");
    assert.throws(() => same(pink, TWO + THREE), /is {3}1\.css:2 {2}\.a \{ color: pink/);
    assert.throws(() => same(ONE, TWO + THREE, ".c {}"), /more rules than the old.*3\.css:1/s);
    assert.throws(() => same(ONE, ONE, TWO + THREE), /2\.css:2/);
  });
  test("two values that changed places in a rule are not the same", () => {
    const old = { name: "old.css", css: ".a { color: red; color: blue; }" };
    assert.throws(() => compare(old, cut(".a { color: blue; color: red; }")), /not in the slices/);
  });
  test("a cut through a rule is refused, although the bytes are the same", () => {
    assert.throws(() => same(ONE + TWO, THREE), /1\.css:10 stops in the middle of a rule/);
  });
  test("a slice cannot import, and is not empty", () => {
    assert.throws(() => same(ONE, `@import "./x.css";${TWO}${THREE}`), /2\.css:1 is a slice/);
    assert.throws(() => same(ONE, "/* later */", TWO + THREE), /2\.css has no rules/);
  });
});

describe("as a script", () => {
  function run(t, files, ...args) {
    const cwd = mkdtempSync(path.join(tmpdir(), "css-same-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    for (const [name, css] of Object.entries(files)) writeFileSync(path.join(cwd, name), css);
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
      ...{ cwd, encoding: "utf8" },
    });
    return { status, out: stdout + stderr };
  }
  const files = {
    ...{ "old.css": OLD, "one.css": ONE, "two.css": TWO + THREE },
    ...{ "good.css": '@import "./one.css";\n@import "./two.css";\n' },
    ...{ "bad.css": '@import "./two.css";\n@import "./one.css";\n' },
    "lost.css": '@import "./three.css";\n',
  };
  test("says that they are the same", (t) => {
    const { status, out } = run(t, files, "old.css", "good.css");
    assert.equal(out, "The same, byte for byte: 3 rules in 2 slices.\n");
    assert.equal(status, 0);
  });
  test("fails with the place of the first difference", (t) => {
    const { status, out } = run(t, files, "old.css", "bad.css");
    assert.equal(status, 1);
    assert.match(out, /Another order: this rule is at one\.css:2 now/);
  });
  test("fails when a file is not there, or nothing was asked", (t) => {
    assert.match(run(t, files, "old.css", "lost.css").out, /There is no file three\.css/);
    assert.match(run(t, files, "nowhere:old.css", "good.css").out, /Git does not have nowhere/);
    const { status, out } = run(t, files);
    assert.equal(status, 1);
    assert.match(out, /Usage/);
  });
});
