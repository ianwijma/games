// Run with `npm run check` (or `node --test scripts/check-test-tools.test.mjs`).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { MARKERS } from "./check-test-tools.mjs";

const script = path.resolve(import.meta.dirname, "check-test-tools.mjs");

/** A small build folder: the given texts spread over a .js, a .css and a .html file. */
function build(t, texts) {
  const dir = mkdtempSync(path.join(tmpdir(), "test-tools-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "_next", "static", "chunks"), { recursive: true });
  writeFileSync(path.join(dir, "index.html"), "<html><body>plain page</body></html>");
  writeFileSync(path.join(dir, "_next", "static", "chunks", "main.js"), "console.log(1);");
  writeFileSync(path.join(dir, "_next", "static", "chunks", "a.css"), ".x{color:red}");
  const [a, b, c] = [".js", ".css", ".html"];
  texts.forEach((text, i) => {
    const ext = [a, b, c][i % 3];
    writeFileSync(path.join(dir, "_next", "static", "chunks", `chunk-${i}${ext}`), `/* ${text} */`);
  });
  return dir;
}

function run(args, env = {}) {
  const { NEXT_PUBLIC_SITE_VERSION: _drop, ...rest } = process.env;
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...rest, ...env },
  });
  return { code: result.status, out: result.stdout + result.stderr };
}

const all = MARKERS.map((m) => m.text);

describe("check-test-tools", () => {
  test("--absent passes a build with no marker", (t) => {
    assert.equal(run([build(t, []), "--absent"]).code, 0);
  });

  test("--absent fails on any marker, in .js, .css and .html, and names it", (t) => {
    for (const marker of all) {
      const { code, out } = run([build(t, [marker]), "--absent"]);
      assert.equal(code, 1, marker);
      assert.match(out, new RegExp(marker));
    }
    assert.equal(run([build(t, all), "--absent"]).code, 1);
  });

  test("--present passes a build with every marker", (t) => {
    assert.equal(run([build(t, all), "--present"]).code, 0);
  });

  test("--present fails on a missing marker and names it", (t) => {
    for (const missing of all) {
      const { code, out } = run([
        build(
          t,
          all.filter((m) => m !== missing),
        ),
        "--present",
      ]);
      assert.equal(code, 1, missing);
      assert.match(out, new RegExp(`"${missing}".*not found`));
    }
  });

  test("--auto is --present for a pr- site version, else --absent", (t) => {
    const none = build(t, []);
    const full = build(t, all);
    assert.equal(run([none, "--auto"]).code, 0);
    assert.equal(run([full, "--auto"]).code, 1);
    assert.equal(run([none, "--auto"], { NEXT_PUBLIC_SITE_VERSION: "1.2.3" }).code, 0);
    assert.equal(run([none, "--auto"], { NEXT_PUBLIC_SITE_VERSION: "pr-7-abc" }).code, 1);
    assert.equal(run([full, "--auto"], { NEXT_PUBLIC_SITE_VERSION: "pr-7-abc" }).code, 0);
  });

  test("a bad flag, a missing folder or no folder is a usage error", (t) => {
    assert.equal(run([build(t, []), "--sideways"]).code, 2);
    assert.equal(run([path.join(tmpdir(), "no-such-build-folder"), "--absent"]).code, 2);
    assert.equal(run([]).code, 2);
  });
});
