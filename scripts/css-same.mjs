// Proves that a stylesheet that was cut in slices is still the same one: the slices, in the order in which the index file
// imports them, are the old file, byte for byte. The order of CSS counts, so nothing may move. Comments and white space count
// too: `.a/**/.b` is one element with both classes, and `.a .b` is one inside of the other.
//
//   node scripts/css-same.mjs <old file> <index file>
//   node scripts/css-same.mjs <commit before the cut>:games/crime-or-die/src/designer/designer.css \
//     games/crime-or-die/src/designer/designer.css
//
// The old file can come out of git, as `<branch or commit>:<path>`: after the cut the file of that name can be the index.
//
// The index file holds nothing but `@import "./slice.css";` lines and comments. A cut goes between two rules, so never
// through an `@media` block.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The outer rules of a sheet, each with the line it begins on. An `@media` block is one rule, with all that is in it. A comment
 * and every stretch of white space is one space here, but not in a text between quotes. So this finds where two sheets differ,
 * and does not prove that they are the same.
 */
export function rulesOf(css, name = "the sheet") {
  const rules = [];
  let [text, from, line, deep] = ["", 0, 1, 0];
  const fail = (at, what) => {
    throw new Error(`${name}:${at} ${what}`);
  };
  const add = (piece) => {
    if (text === "") {
      if (/^\s*$/.test(piece)) return;
      from = line;
    }
    text += piece;
  };
  const end = () => {
    rules.push({ text: text.trim(), file: name, line: from });
    text = "";
  };
  for (let i = 0; i < css.length; ) {
    const c = css[i];
    let next = i + 1;
    if (css.startsWith("/*", i)) {
      const close = css.indexOf("*/", i + 2);
      if (close < 0) fail(line, "has a comment without an end");
      next = close + 2;
      if (!text.endsWith(" ")) add(" ");
    } else if (c === '"' || c === "'") {
      while (next < css.length && css[next] !== c) {
        if (css[next] === "\n") fail(line, "has a text without an end");
        next += css[next] === "\\" ? 2 : 1;
      }
      if (next >= css.length) fail(line, "has a text without an end");
      next++;
      add(css.slice(i, next));
    } else if (c === "\\") {
      next = i + 2;
      add(css.slice(i, next));
    } else if (/\s/.test(c)) {
      if (!text.endsWith(" ")) add(" ");
    } else {
      add(c);
      if (c === "{") deep++;
      if (c === "}") {
        deep--;
        if (deep < 0) fail(line, "has a } too many");
      }
      if (deep === 0 && (c === "}" || c === ";")) end();
    }
    for (let k = i; k < next; k++) if (css[k] === "\n") line++;
    i = next;
  }
  if (text.trim() !== "") {
    fail(from, "stops in the middle of a rule. A cut goes between two rules, not through one");
  }
  return rules;
}

/** The two ways to write an import: `@import "./one.css";` and `@import url("./one.css");`. */
const PLAIN = /^@import (?:("[^"']+"|'[^"']+')|url\(("[^"']+"|'[^"']+')\)) ?;$/;

/** What an index file imports, in its order. */
export function slicesOf(index, name = "the index") {
  const names = rulesOf(index, name).map(({ text, line }) => {
    const [, bare, inUrl] = PLAIN.exec(text) ?? [];
    const slice = (bare ?? inUrl)?.slice(1, -1);
    // A layer or a screen size behind it would change what the rules in the slice do.
    if (!slice || !/^\.{1,2}\/.+\.css$/.test(slice)) {
      throw new Error(
        `${name}:${line} is not a plain import such as @import "./one.css"; but ${text}`,
      );
    }
    return slice;
  });
  if (names.length === 0) throw new Error(`${name} imports nothing`);
  const twice = names.find((n, k) => names.indexOf(n) !== k);
  if (twice) throw new Error(`${name} imports ${twice} twice`);
  return names;
}

const short = (text) => (text.length > 160 ? `${text.slice(0, 160)}…` : text);
const says = (rule) => (rule ? `${rule.file}:${rule.line}  ${short(rule.text)}` : "nothing more");

/**
 * `old` and every slice: `{ name, css }`, the slices in the order of the index. Throws at the first rule that differs, or else at
 * the first line. Gives how many rules there are.
 */
export function compare(old, slices) {
  const was = rulesOf(old.css, old.name);
  const is = slices.flatMap(({ css, name }) => {
    const own = rulesOf(css, name);
    const late = own.find((r) => /^@(import|charset)\b/i.test(r.text));
    // A browser only listens to those at the top of a sheet.
    if (late)
      throw new Error(`${name}:${late.line} is a slice, so it cannot have ${short(late.text)}`);
    if (own.length === 0) throw new Error(`${name} has no rules in it`);
    return own;
  });
  const many = Math.max(was.length, is.length);
  for (let k = 0; k < many; k++) {
    const [a, b] = [was[k], is[k]];
    if (a?.text === b?.text) continue;
    const has = (list, rule) => rule && list.find((r) => r.text === rule.text);
    const now = has(is, a);
    const why = !a
      ? "The slices have more rules than the old file"
      : now
        ? `Another order: this rule is at ${now.file}:${now.line} now`
        : "This rule is not in the slices as it was";
    throw new Error(`${why}\n  was  ${says(a)}\n  is   ${says(b)}`);
  }
  const joined = slices.map((s) => s.css).join("");
  if (joined !== old.css) {
    const [a, b] = [old.css.split("\n"), joined.split("\n")];
    const at = a.findIndex((line, k) => line !== b[k]);
    const k = at < 0 ? a.length : at;
    const line = (all) => (k < all.length ? JSON.stringify(short(all[k])) : "nothing more");
    throw new Error(
      `Not the same bytes: a comment or white space differs, and that can change what a rule means\n  was  ${old.name}:${k + 1}  ${line(a)}\n  is   ${line(b)}`,
    );
  }
  return was.length;
}

/** A file on this disk, or one out of git. */
function read(name) {
  if (existsSync(name)) return readFileSync(name, "utf8");
  if (!name.includes(":")) throw new Error(`There is no file ${name}`);
  try {
    return execFileSync("git", ["show", name], {
      encoding: "utf8",
      maxBuffer: 2 ** 26,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error(
      `Git does not have ${name}. Write it as <branch or commit>:<path from the root>`,
    );
  }
}

// Run as a script (not when the tests import it).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [old, index] = process.argv.slice(2);
  try {
    if (!old || !index) throw new Error("Usage: node scripts/css-same.mjs <old file> <index file>");
    const names = slicesOf(read(index), index);
    const slices = names.map((n) => {
      const name = path.join(path.dirname(index), n);
      return { name, css: read(name) };
    });
    const rules = compare({ name: old, css: read(old) }, slices);
    console.log(`The same, byte for byte: ${rules} rules in ${slices.length} slices.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
