// Run with `node --test scripts/refactor/wire-parts.test.mjs`. In `npm run check` for as long as it is here: it goes, with
// its program, when the cuts of the network are in.
//
// A tiny wire goes through the move and the proof. Then somebody makes a mistake in the result, and the proof has to name it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { copyOf, filesFrom } from "./shared/files.mjs";
import { planOf } from "./shared/plan.mjs";
import { atLoadIn, compare, compareLoading, cut, strays } from "./wire-parts.mjs";

const GAME = {
  "src/room/bytes.ts": `export class Writer {
  length = 0;
}
`,
  "src/room/kinds.ts": `export const KINDS = ["a", "b"];
`,
  "src/room/wire.ts": `/** The wire. */
import { Writer } from "./bytes";
import { KINDS } from "./kinds";
import { PARTS } from "./parts";

export interface Near {
  x: number;
}
/** How many. */
const MOST = 3;
/** A table that is made while the file loads. */
export const PLACES = new Map(KINDS.map((k, i) => [k, i]));
export class NearWriter extends Writer {
  most = MOST;
}
export type Report = "in" | "out";
export const isNear = (n: Near): boolean => n.x < MOST;

export { KINDS };
const isIn = (r: Report): boolean => r === "in";
export const packNear = (n: Near): number => (isIn("in") && isNear(n) ? PARTS.length : PLACES.size);
`,
  "src/room/parts.ts": `import type { Near, NearWriter } from "./wire";

export const PARTS: ((w: NearWriter, n: Near) => void)[] = [];
`,
  "src/room/page.ts": `import { isNear, type Near, PLACES, type Report } from "./wire";

export const hear = (n: Near): Report => (isNear(n) && PLACES.size > 0 ? "in" : "out");
`,
};
const NEAR = {
  from: "src/room/wire",
  to: "src/room/wire/near",
  about: "What is near.",
  names: ["Near", "MOST", "PLACES", "NearWriter", "isNear"],
};
const REPORT = {
  ...{ from: "src/room/wire", to: "src/room/wire/report", about: "What they did." },
  names: ["Report"],
};
const step = {
  direct: ["src/room/parts"],
  plan: planOf({ name: "tiny", moves: [NEAR, REPORT] }),
};
const before = filesFrom(GAME);
const after = cut(before, step);
const textOf = (files, name) => files.get(`src/room/${name}`).text;
/** The files with one text in one of them replaced. */
function changed(files, name, from, to) {
  const known = files.get(`src/room/${name}`);
  assert.equal(known.text.split(from).length, 2, `${name} has this once: ${from}`);
  return copyOf(files).set(`src/room/${name}`, {
    ...known,
    text: known.text.replace(from, () => to),
  });
}
const wrongOf = (files, own = step) => compare(before, files, own).wrong.join("\n");

describe("the wire goes out in parts", () => {
  test("it hands on by name what it had, and only that", () => {
    const wire = textOf(after, "wire");
    assert.match(
      wire,
      /^export \{ isNear, type Near, NearWriter, PLACES \} from "\.\/wire\/near";$/m,
    );
    assert.match(wire, /^export type \{ Report \} from "\.\/wire\/report";$/m);
    assert.doesNotMatch(wire, /MOST|export \*/);
    assert.match(wire, /^export \{ KINDS \};$/m);
  });
  test("nobody else changes, but for those that the step names", () => {
    for (const name of ["page", "kinds", "bytes"])
      assert.equal(textOf(after, name), textOf(before, name));
    assert.match(textOf(after, "parts"), /from "\.\/wire\/near";/);
  });
  test("a second time it does nothing", () => {
    assert.equal(cut(after, step), after);
  });
  test("the proof agrees", () => {
    const { wrong, names, lines } = compare(before, after, step);
    assert.deepEqual(wrong, []);
    assert.deepEqual([names, lines], [7, 2]);
    assert.deepEqual(compareLoading(before, after, step).wrong, []);
    assert.deepEqual(atLoadIn(before, step.plan), ["MOST", "PLACES"]);
  });
  test("a next step puts its line between those that are there, and adds to a part what was private", () => {
    const next = {
      direct: [],
      plan: planOf({
        name: "next",
        moves: [
          { ...REPORT, to: "src/room/wire/pack", about: "Packs.", names: ["packNear"] },
          { ...REPORT, about: undefined, names: ["isIn"] },
        ],
        exports: [{ file: "src/room/wire/report", name: "isIn", why: "It was private." }],
      }),
    };
    const twice = cut(after, next);
    const ways = [...textOf(twice, "wire").matchAll(/^export .* from "(.*)";$/gm)];
    assert.deepEqual(
      ways.map(([, way]) => way),
      ["./wire/near", "./wire/pack", "./wire/report"],
    );
    assert.match(textOf(twice, "wire/report"), /^export type Report .*\nexport const isIn = /m);
    assert.doesNotMatch(textOf(twice, "wire"), /isIn/);
    assert.deepEqual(compare(after, twice, next).wrong, []);
    assert.deepEqual(compareLoading(after, twice, next).wrong, []);
    assert.equal(cut(twice, next), twice);
  });
  test("a part can get something of another file, and nobody hands that on", () => {
    const own = "export interface Stretch {\n  pack(w: NearWriter): void;\n}\n";
    const user = `import type { Stretch } from "./parts";\n\nexport const NONE: Stretch[] = [];\n`;
    const files = copyOf(after)
      .set("src/room/parts", {
        file: "src/room/parts.ts",
        text: `${textOf(after, "parts")}${own}`,
      })
      .set("src/room/none", { file: "src/room/none.ts", text: user });
    const moves = [{ from: "src/room/parts", to: "src/room/wire/near", names: ["Stretch"] }];
    const plan = planOf({ name: "stretch", moves });
    const moved = cut(files, { direct: ["src/room/parts", "src/room/none"], plan });
    assert.match(textOf(moved, "wire/near"), /export interface Stretch/);
    assert.match(textOf(moved, "none"), /from "\.\/wire\/near";/);
    assert.equal(textOf(moved, "wire"), textOf(files, "wire"));
    const whole = { direct: ["src/room/parts", "src/room/none"], plan };
    assert.deepEqual(compare(files, moved, whole).wrong, []);
    // Somebody who still takes it from its old place has to be named by the step.
    const less = { direct: ["src/room/parts"], plan };
    assert.match(compare(files, moved, less).wrong.join("\n"), /none: is another text/);
  });
});

describe("the proof names", () => {
  const LINE = 'export { isNear, type Near, NearWriter, PLACES } from "./wire/near";';
  /** Another line in its place. */
  const says = (from, to) => LINE.replace(from, () => to);
  const mistakes = [
    ["a star", "wire", LINE, 'export * from "./wire/near";', /hands on \* from/],
    ["a star beside it", "wire", LINE, `${LINE}\nexport * from "./kinds";`, /hands on \* from/],
    ["a name that is gone", "wire", LINE, says("isNear, ", ""), /isNear .*, but is nothing/],
    [
      "a value as a type",
      "wire",
      LINE,
      says("NearW", "type NearW"),
      /NearWriter should be a value/,
    ],
    ["a type as a value", "wire", LINE, says("type Near,", "Near,"), /does not hand on/],
    ["another name", "wire", LINE, says("PLACES", "PLACES as SPOTS"), /SPOTS should be nothing/],
    [
      "one that was private",
      "wire",
      LINE,
      says("PLACES", "PLACES, MOST"),
      /MOST should be nothing/,
    ],
    ["a comment at such a line", "wire", LINE, `// Not so.\n${LINE}`, /not as the program/],
    ["a comment behind it", "wire", LINE, `${LINE} // Not so.`, /not as the program/],
    ["a comment in it", "wire", LINE, says("PLACES", "/* Not so. */ PLACES"), /not as the program/],
    ["another number", "wire/near", "MOST = 3", "MOST = 4", /statement 2/],
    ["a comment that is gone", "wire/near", "/** How many. */\n", "", /statement 2/],
    [
      "code that changed in the old file",
      "wire",
      "n: Near): number",
      "n: Near): any",
      /wire, statement/,
    ],
    ["somebody else that changed", "page", '"in" : "out"', '"out" : "in"', /page: is another text/],
    [
      "another thing under the same name",
      "wire/near",
      'from "../kinds"',
      'from "../bytes"',
      /KINDS/,
    ],
    ["what is exported and was not", "wire/near", "const MOST", "export const MOST", /statement 2/],
  ];
  for (const [what, name, from, to, why] of mistakes) {
    test(what, () => assert.match(wrongOf(changed(after, name, from, to)), why));
  }
  test("a new file that is not there", () => {
    const less = copyOf(after);
    less.delete("src/room/wire/report");
    assert.match(wrongOf(less), /report: is not there/);
  });
  test("a file that somebody added", () => {
    const more = copyOf(after).set("src/room/more", { file: "src/room/more.ts", text: "" });
    assert.match(wrongOf(more), /more: is another text/);
  });
  test("what is no code and changed too, such as a list that a test stored", () => {
    const own = ["wire.ts", "parts.ts", "wire/near.ts", "wire/report.ts"];
    const others = ["packets.json", "wire.css", "wire/near.test.ts", "page.ts"];
    const at = (name) => `games/crime-or-die/src/room/${name}`;
    const far = ["packages/stage/src/room/wire.ts", "games/crime-or-die/cli/split.ts"];
    const all = [...own, ...others].map(at);
    assert.deepEqual(strays([...all, ...far], step), [...others.map(at), ...far]);
  });
  test("a table above what it is made of", () => {
    const text = textOf(after, "wire/near");
    const [most] = /\/\*\* How many\. \*\/\nconst MOST = 3;\n/.exec(text);
    const late = changed(after, "wire/near", most, "").get("src/room/wire/near").text;
    const files = copyOf(after).set("src/room/wire/near", {
      file: "src/room/wire/near.ts",
      text: `${late.replace("new Map(", "new Map(MOST > 9 ? [] : ")}${most}`,
    });
    assert.match(compareLoading(before, files, step).wrong.join("\n"), /PLACES reads MOST above/);
  });
  test("a part that takes a value of the old file: that is a circle", () => {
    const text = textOf(after, "wire/near").replace('"../kinds"', '"../wire"');
    const files = copyOf(after).set("src/room/wire/near", { file: "src/room/wire/near.ts", text });
    const wrong = compareLoading(before, files, step).wrong.join("\n");
    assert.match(wrong, /A circle of values: .*src\/room\/wire, src\/room\/wire\/near/);
  });
});

describe("what does something outside while it loads", () => {
  // Now the writer is loud, as in the game: the class that it extends uses `btoa`.
  const loud = filesFrom({
    ...GAME,
    "src/room/bytes.ts": `export class Writer {
  length = 0;
  text = () => btoa("x");
}
`,
  });
  const cutLoud = cut(loud, step);
  const wrongIn = (files) => compareLoading(loud, files, step).wrong.join("\n");
  const add = (files, name, text) =>
    copyOf(files).set(`src/room/${name}`, { file: `src/room/${name}.ts`, text });

  test("may go to a part with its code", () => assert.equal(wrongIn(cutLoud), ""));
  test("not when the part does more than the old file did", () => {
    const text = `${textOf(cutLoud, "wire/near")}self.near = true;\n`;
    assert.match(wrongIn(add(cutLoud, "wire/near", text)), /near does something outside .*self/);
  });
  test("not when another one runs between the two", () => {
    // Below the parts, so it runs after `near` and before the old file.
    const wire = textOf(cutLoud, "wire").replace(
      'import { PARTS } from "./parts";',
      'import { PARTS } from "./parts";\nimport { NearWriter as N } from "./wire/near";\nimport "./night.css";',
    );
    assert.match(wrongIn(add(cutLoud, "wire", wire)), /night\.css runs between/);
  });
  test("not when somebody only loads the part", () => {
    const parts = textOf(cutLoud, "parts").replace("import type", "import");
    const kinds = `import { NearWriter } from "./wire/near";\n${GAME["src/room/kinds.ts"]}export const W = NearWriter;\n`;
    const files = add(add(cutLoud, "parts", parts), "kinds", kinds);
    assert.match(wrongIn(files), /kinds first src\/room\/wire\/near runs, and .* does not/);
  });
  test("all of it may go to one part, when that runs where the old file did", () => {
    const sheet = 'import "./night.css";\n';
    const text = GAME["src/room/wire.ts"].replace(
      "\nexport interface",
      `${sheet}\nexport interface`,
    );
    const files = add(before, "wire", `${text}export const CODE = btoa("1");\n`);
    const code = { from: "src/room/wire", to: "src/room/wire/code", about: "A code." };
    const plan = planOf({ name: "code", moves: [{ ...code, names: ["CODE"] }] });
    const own = { direct: [], plan };
    const good = cut(files, own);
    assert.deepEqual(compareLoading(files, good, own).wrong, []);
    // The sheet after it, and not before it as it was.
    const wire = textOf(good, "wire");
    const late = add(good, "wire", `${wire.replace(sheet, "")}${sheet}`);
    const wrong = compareLoading(files, late, own).wrong.join("\n");
    assert.match(wrong, /page first src\/room\/wire\/code does not run where src\/room\/wire did/);
    // And when it does more than that file did.
    const more = add(good, "wire/code", `${textOf(good, "wire/code")}self.code = CODE;\n`);
    assert.match(compareLoading(files, more, own).wrong.join("\n"), /code does something outside/);
  });
  test("not when it is a call that runs then: two of them would turn round", () => {
    // `SECOND` goes to a part, and a part runs before the old file. Both were in there, so the old file was loud for the same thing.
    const calls = 'export const FIRST = btoa("1");\nexport const SECOND = btoa("2");\n';
    const files = add(loud, "wire", `${GAME["src/room/wire.ts"]}${calls}`);
    const moves = [{ ...NEAR, names: [...NEAR.names, "SECOND"] }, REPORT];
    const turned = { ...step, plan: planOf({ name: "turned", moves }) };
    const { wrong } = compareLoading(files, cut(files, turned), turned);
    assert.match(wrong.join("\n"), /wire\/near does something outside while it loads, and did not/);
  });
});

test("a step that cannot be right does not run", () => {
  const more = { ...REPORT, to: "src/room/kinds", about: undefined };
  const plan = planOf({ name: "bad", moves: [more] });
  assert.throws(() => cut(before, { direct: [], plan }), /exports Report: give that a new file/);
  const gone = planOf({ name: "old", moves: [{ ...REPORT, names: ["Report", "Fled"] }] });
  assert.throws(() => cut(before, { direct: [], plan: gone }), /has no Fled/);
});
