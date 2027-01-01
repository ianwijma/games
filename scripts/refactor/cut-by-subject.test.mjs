// A tiny test file is cut, and then somebody makes a mistake in the pieces: the proof has to see each of them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cut, notAlone, otherNames, problems } from "./cut-by-subject.mjs";

const OLD = `/** All about boats and cars. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity, type City } from "../map";
import { sail } from "./sail";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity("small");
const SIZES = [1, 2];
const near = (n: number) => expect.closeTo(n, 6);
/** One for all tests. */
const street = { city, cars: 0 };
function start() {
  street.cars = 0;
  return street;
}
let turn = 0;
beforeEach(() => {
  turn = 1;
});
const turned = () => turn + 1;

// --- Boats ---

test("a boat sails", () => {
  // As fast as it can.
  expect(sail(start().city)).toEqual(near(3));
  expect(turned()).toBe(2);
});
test("a boat sinks", () => expect(start().cars).toBe(0));

describe("cars", () => {
  const wheels = 4;
  beforeEach(() => void start());
  test("a car drives", () => {
    for (const size of SIZES) expect(size * wheels).toBeGreaterThan(3);
  });
  test.each([1, 2])("car %i brakes", (n) => expect(n + turned()).toEqual(near(n + 2)));
});
describe("people", () => {
  test("somebody walks", () => {
    const own: City = start().city;
    expect(own.size + (SIZES[0] ?? 0)).toBe(1);
  });
});
`;
const PLAN = {
  from: "src/all.test.ts",
  shared: {
    file: "testall.ts",
    about: "/** What they share. */",
    make: "streets",
    says: "/** Once for each file. */",
    still: ["SIZES"],
  },
  into: [
    { file: "all.test.ts", about: "/** Boats. */", takes: [["a boat sails", "a boat sinks"]] },
    {
      file: "cars.test.ts",
      about: "/** Cars that drive. */",
      takes: [{ of: "cars", takes: ["a car drives"] }],
    },
    {
      file: "rest.test.ts",
      about: "/** The rest. */",
      takes: [{ of: "cars", takes: ["car %i"] }, "people"],
    },
  ],
};
/** The plan with another list of what each piece takes. */
const taking = (...takes) => ({
  ...PLAN,
  into: PLAN.into.map((p, k) => ({ ...p, takes: takes[k] ?? p.takes })),
});

test("what the pieces share is made once for each file, and what does something is in every piece", () => {
  const files = cut(OLD, PLAN);
  assert.deepEqual(
    [...files.keys()],
    ["src/all.test.ts", "src/cars.test.ts", "src/rest.test.ts", "src/testall.ts"],
  );
  assert.deepEqual(problems(OLD, files, PLAN), []);
  const shared = files.get("src/testall.ts");
  assert.match(shared, /^\/\*\* What they share\. \*\/\nimport \{ expect \} from "vitest";/);
  assert.match(shared, /\nexport const SIZES = \[1, 2\];\nexport const near = /);
  assert.match(shared, /export function streets\(\) \{\nconst city = makeCity\("small"\);/);
  assert.match(shared, /\nreturn \{ start \};\n\}\n$/);
  for (const name of ["all", "cars", "rest"]) {
    const text = files.get(`src/${name}.test.ts`);
    assert.match(
      text,
      /vi\.setConfig[\s\S]*const \{ start \} = streets\(\);[\s\S]*let turn = 0;\nbeforeEach/,
      name,
    );
  }
  assert.match(
    files.get("src/cars.test.ts"),
    /const wheels = 4;\n {2}beforeEach\(\(\) => void start\(\)\);\n {2}test\("a car drives"/,
  );
  assert.doesNotMatch(files.get("src/rest.test.ts"), /wheels|a car drives|sail/);
});

test("an object that takes over another one is plain too, when the list says so. With a call in it, it is made", () => {
  for (const [value, isMade] of [
    ["{ ...{ ...AT, h: 9 }, far: 1 }", false],
    ["{ ...{ ...AT, h: make() }, far: 1 }", true],
  ]) {
    const { old, plan } = small(`const AT = { x: 1 };\nconst made = ${value};`);
    const shared = { ...plan.shared, still: ["AT", "made"] };
    const text = cut(old, { ...plan, shared }).get("src/testall.ts");
    assert.equal(/function makes/.test(text), isMade, value);
  }
});

test("a name behind a dot in a type is only its letters, and the one before the dot is not", () => {
  const typed = small(
    "const made = (() => ({ deep: { far: 1 } }))();",
    'test("own", () => {\n  const own = made;\n  const at = (a: typeof own.deep.far) => a;\n  at(1);\n});',
  );
  const into = typed.plan.into.map((p, k) => (k ? p : { ...p, takes: ["one", "own"] }));
  const all = { old: typed.old, plan: { ...typed.plan, into } };
  const says = (after) => swapped(all, "src/all.test.ts", "typeof own.deep.far", after);
  assert.match(says("typeof own.deep.near"), /own/);
  assert.match(says("typeof made.deep.far"), /own/);
});

test("a type of what is made is said again by who uses it, and is not left behind in the shared file", () => {
  const typed = (more) => {
    const { old, plan } = small(
      `const made = make();\ntype Made = typeof made;${more}`,
      'test("own", (a: Made) => {});\ntest("other", (a: Made) => {});',
    );
    const into = plan.into.map((p, k) => ({ ...p, takes: [...p.takes, ["own", "other"][k]] }));
    const files = cut(old, { ...plan, into });
    assert.deepEqual(problems(old, files, { ...plan, into }), []);
    for (const { file } of into)
      assert.match(files.get(`src/${file}`), /\ntype Made = typeof made;/);
    return files.get("src/testall.ts");
  };
  assert.doesNotMatch(typed(""), /type Made/);
  assert.match(typed("\nconst all = (a: Made) => a;\nbeforeEach(() => all(made));"), /makes/);
});

test("without a shared file each piece has its own, and a list that nobody vouched for is made for each file", () => {
  const { shared, ...alone } = PLAN;
  const files = cut(OLD, alone);
  assert.equal(files.size, 3);
  assert.deepEqual(problems(OLD, files, alone), []);
  const careful = { ...PLAN, shared: { ...shared, still: [] } };
  const made = cut(OLD, careful);
  assert.deepEqual(problems(OLD, made, careful), []);
  assert.match(
    made.get("src/testall.ts"),
    /export function streets\(\) \{[\s\S]*const SIZES = \[1, 2\];/,
  );
});

test("it stops when a test is nowhere, twice, or not there", () => {
  assert.throws(() => cut(OLD, taking(["a boat sails"])), /In 0 files: a boat sinks/);
  assert.throws(
    () => cut(OLD, taking(undefined, undefined, ["people"])),
    /In 0 files: cars > car %i brakes/,
  );
  assert.throws(
    () => cut(OLD, taking(undefined, undefined, [["cars", "people"]])),
    /In 1 files: cars|In 2 files: cars/,
  );
  assert.throws(() => cut(OLD, taking(["a boat"])), /2 times there, and not once: a boat/);
  assert.throws(() => cut(OLD, taking(["a plane"])), /0 times there/);
  const noMaker = { ...PLAN, shared: { ...PLAN.shared, make: undefined } };
  assert.throws(() => cut(OLD, noMaker), /needs `make`: city, street, start/);
});

test("the proof sees every mistake that somebody makes in the pieces", () => {
  const files = cut(OLD, PLAN);
  const mistakes = [
    ["all", "toEqual(near(3))", "toEqual(near(4))", /a boat sails/],
    [
      "all",
      'test("a boat sinks", () => expect(start().cars).toBe(0));',
      "",
      /0 times there: a boat sinks/,
    ],
    ["all", 'test("a boat sinks"', 'test.skip("a boat sinks"', /a boat sinks/],
    ["all", 'from "./sail"', 'from "./row"', /sail comes from src\/row/],
    ["all", "turn = 1", "turn = 2", /./],
    ["all", "vi.setConfig({ testTimeout: 60_000 });", "", /does not do this: vi\.setConfig/],
    ["all", "// As fast as it can.", "", /A comment is gone: \/\/ As fast/],
    ["cars", "beforeEach(() => void start());", "", /cars does not do this: beforeEach/],
    ["cars", "const wheels = 4", "const wheels = 5", /in wheels/],
    ["cars", "const wheels = 4", "let wheels = 4", /in wheels/],
    ["cars", 'describe("cars"', 'describe.skip("cars"', /another describe/],
    ["rest", "test.each([1, 2])", "test.each([1])", /car %i brakes/],
    ["rest", 'test("somebody walks"', 'test("somebody runs"', /new test: people > somebody runs/],
    [
      "rest",
      "let turn = 0;",
      "let turn = 0;\nconst extra = start();",
      /something new: const extra/,
    ],
    ["testall", "street.cars = 0", "street.cars = 1", /in start/],
    ["testall", 'makeCity("small")', 'makeCity("big")', /in city/],
    ["testall", "[1, 2]", "[1, 3]", /in SIZES/],
    [
      "testall",
      "export const SIZES",
      "vi.setConfig({});\nexport const SIZES",
      /does something by itself|something new/,
    ],
  ];
  for (const [file, old, fresh, says] of mistakes) {
    const name = file === "testall" ? "src/testall.ts" : `src/${file}.test.ts`;
    const text = files.get(name);
    assert.ok(text.includes(old), `${file} has no ${old}`);
    const found = problems(OLD, new Map(files).set(name, text.replace(old, fresh)), PLAN);
    assert.match(found.join("\n"), says, `${file}: ${fresh || `without ${old}`}`);
  }
});

/** A small file with this at its top, and two tests that each go to a file of their own. */
const small = (top, body = "", more = {}) => {
  const old = `/** Small. */
import { beforeEach, describe, expect, it, test, vi } from "vitest";
import { make } from "./make";

${top}
test("one", () => {
  expect(made).toBe(1);
});
${body}
test("two", () => {
  expect(made).toBe(2);
});
`;
  const plan = {
    from: "src/all.test.ts",
    shared: { file: "testall.ts", about: "/** Shared. */", make: "makes", says: "/** Makes. */" },
    into: [
      { file: "all.test.ts", about: "/** One. */", takes: ["one"] },
      { file: "more.test.ts", about: "/** Two. */", takes: ["two"] },
    ],
    ...more,
  };
  return { old, plan };
};
const MADE = "const made = make();";
/** What the proof says when this stands in the place of that, in one of the pieces. */
const swapped = ({ old, plan }, name, before, after) => {
  const files = cut(old, plan);
  assert.deepEqual(problems(old, files, plan), []);
  const text = files.get(name);
  assert.ok(text.includes(before), `${name} has no ${before}:\n${text}`);
  return problems(old, new Map(files).set(name, text.replace(before, after)), plan).join("\n");
};

test("it stops at a statement that it does not know, and the proof does too", () => {
  const loop = 'for (const n of [1, 2]) {\n  test("more " + n, () => {});\n}';
  for (const body of [
    loop,
    'if (made) test("more", () => {});',
    "{\n}",
    "made.push(1);",
    "story();",
  ]) {
    const { old, plan } = small(MADE, body);
    assert.throws(() => cut(old, plan), /which piece gets this\?/, body);
    const without = cut(small(MADE).old, plan);
    assert.match(problems(old, without, plan).join("\n"), /nobody can say what this does/, body);
  }
  const inCut = small(
    MADE,
    `describe("three", () => {\n${loop}\n  test("a", () => {});\n  test("b", () => {});\n});`,
  );
  const into = inCut.plan.into.map((p, k) => ({
    ...p,
    takes: [...p.takes, { of: "three", takes: ["ab"[k]] }],
  }));
  assert.throws(() => cut(inCut.old, { ...inCut.plan, into }), /which piece gets this\? for/);
  // Nobody has to know it in a `describe` that stays whole.
  const whole = inCut.plan.into.map((p, k) => (k ? { ...p, takes: [...p.takes, "three"] } : p));
  const plan = { ...inCut.plan, into: whole };
  const files = cut(inCut.old, plan);
  assert.deepEqual(problems(inCut.old, files, plan), []);
  const text = files.get("src/more.test.ts");
  const gone = new Map(files).set("src/more.test.ts", text.replace(loop, ""));
  assert.notDeepEqual(problems(inCut.old, gone, plan), []);
});

test("what the list says under `every` is done by each piece, at its own place", () => {
  const before = `import { expect, test } from "vitest";
import { says } from "./says";

const made = [1];
// Before anybody asks.
says(made);
const all = made.length;
test("one", () => expect(all).toBe(1));
test("two", () => expect(made).toEqual([1]));
`;
  const into = ["one", "two"].map((own, k) => ({
    file: ["all.test.ts", "more.test.ts"][k],
    about: "/** Some. */",
    takes: [own],
  }));
  const plan = { from: "src/all.test.ts", into, every: ["says(made)"] };
  assert.throws(() => cut(before, { ...plan, every: [] }), /which piece gets this\? says/);
  for (const words of ["says(other)", "const all", "expect("])
    assert.throws(() => cut(before, { ...plan, every: [words] }), /0 times there/, words);
  const files = cut(before, plan);
  assert.deepEqual(problems(before, files, plan), []);
  assert.match(files.get("src/more.test.ts"), /\/\/ Before anybody asks\.\nsays\(made\);/);
  const change = (from, to) => swapped({ old: before, plan }, "src/all.test.ts", from, to);
  assert.match(change("says(made);", ""), /does not do this: says/);
  assert.match(change("says(made);", "says(made, 2);"), /./);
  const late = change(
    "says(made);\nconst all = made.length;",
    "const all = made.length;\nsays(made);",
  );
  assert.match(late, /does not do this: says/);
});

test("`it` is a test, and so is a function that the list names", () => {
  const { old, plan } = small(MADE, 'it("three", () => {});');
  assert.throws(() => cut(old, plan), /In 0 files: three/);
  const story =
    "const story = (name: string, n: number) => test(name, () => expect(n).toBe(made));";
  const told = small(`${MADE}\n${story}`, 'story("three", 3);');
  assert.throws(() => cut(told.old, told.plan), /which piece gets this\? story/);
  assert.throws(() => cut(told.old, { ...told.plan, tests: ["story"] }), /In 0 files: three/);
  const into = told.plan.into.map((p, k) => (k ? { ...p, takes: ["three", "two"] } : p));
  const named = { ...told, plan: { ...told.plan, tests: ["story"], into } };
  assert.match(
    swapped(named, "src/more.test.ts", 'story("three", 3);', ""),
    /0 times there: three/,
  );
});

test("what the top says to Vitest is in every piece", () => {
  const { old, plan } = small(MADE);
  const line = "// @vitest-environment jsdom";
  const files = cut(`${line}\n${old}`, plan);
  for (const p of plan.into)
    assert.ok(files.get(`src/${p.file}`).startsWith(`${line}\n/** `), p.file);
  assert.ok(!files.get("src/testall.ts").includes("jsdom"));
  const says = swapped({ old: `${line}\n${old}`, plan }, "src/more.test.ts", `${line}\n`, "");
  assert.match(says, /more\.test\.ts does not say \/\/ @vitest-environment jsdom/);
  assert.throws(() => cut(`/** @vitest-environment jsdom */\n${old}`, plan), /a line of its own/);
});

test("what is made is made where it was: behind what stood above it, and before what stood below", () => {
  const spy = 'vi.stubGlobal("a", 1);';
  const between = small(`const first = make();\n${spy}\nconst made = [first, make()];`);
  assert.throws(
    () => cut(between.old, between.plan),
    /stands between what `makes` makes: vi\.stub/,
  );
  // Only the first test uses this one, so it stays there. A list may stand in between, and something that is made may not.
  const own = 'test("own", () => {\n  expect(all.length + made.length).toBe(1);\n});';
  const list = (value, reads = []) => {
    const { old, plan } = small(
      `const first = make();\nconst all = ${value};\nconst made = [first, make()];`,
      own,
    );
    plan.shared.reads = reads;
    const into = plan.into.map((p, k) => (k ? p : { ...p, takes: ["one", "own"] }));
    const files = cut(old, { ...plan, into });
    assert.deepEqual(problems(old, files, { ...plan, into }), []);
    return files.get("src/all.test.ts");
  };
  assert.match(
    list("[first, 2]"),
    /const \{ first, made \} = makes\(\);\nconst all = \[first, 2\];/,
  );
  assert.throws(() => list("[first, make()]"), /stands between what `makes` makes: const all/);
  // Unless the list of the cut says that it only looks.
  assert.match(list("[first.size()]", ["all"]), /makes\(\);\nconst all = \[first\.size\(\)\];/);
  assert.throws(() => list("[first.size()]", ["nobody"]), /has no nobody/);
  const above = small(`${spy}\n${MADE}\nbeforeEach(() => {});`);
  const call = "const { made } = makes();";
  const text = cut(above.old, above.plan).get("src/all.test.ts");
  assert.ok(
    text.indexOf(spy) < text.indexOf(call) && text.indexOf(call) < text.indexOf("beforeEach(()"),
  );
  for (const [before, after] of [
    [spy, `${call}\n${spy}`],
    ["beforeEach(() => {});", `beforeEach(() => {});\n${call}`],
  ]) {
    const files = cut(above.old, above.plan);
    const moved = text.replace(call, "").replace(before, after);
    const says = problems(above.old, new Map(files).set("src/all.test.ts", moved), above.plan);
    assert.match(says.join("\n"), /calls makes at another place/);
  }
});

test("a spy at the top is in every piece, also where nobody names it. A new `vi.fn()` is not", () => {
  const spy = 'const log = vi.spyOn(console, "log");';
  const all = small(`${MADE}\n${spy}\nconst free = vi.fn();`);
  const files = cut(all.old, all.plan);
  for (const p of all.plan.into) {
    assert.ok(files.get(`src/${p.file}`).includes(spy), p.file);
    assert.ok(!files.get(`src/${p.file}`).includes("free"), p.file);
  }
  assert.match(swapped(all, "src/more.test.ts", spy, ""), /does not do this: const log/);
});

test("a comment stays with its own statement, in every piece that has it", () => {
  const ignore = "// biome-ignore lint/suspicious/noConsole: to see it";
  const all = small(
    `${MADE} // Only once.\n${ignore}\nbeforeEach(() => console.log(1)); // Each time.`,
  );
  const files = cut(all.old, all.plan);
  assert.match(files.get("src/testall.ts"), /const made = make\(\); \/\/ Only once\.\n/);
  for (const p of all.plan.into)
    assert.match(
      files.get(`src/${p.file}`),
      /to see it\nbeforeEach\(.*\); \/\/ Each time\.\n/,
      p.file,
    );
  assert.match(swapped(all, "src/more.test.ts", ignore, ""), /more\.test\.ts has other comments/);
});

test("a piece with a mock needs a process of its own", () => {
  const files = new Map([
    ["src/a.test.ts", 'vi.mock("./b");'],
    ["src/c.test.ts", "vi.fn();"],
  ]);
  assert.equal(notAlone(files, "").length, 1);
  assert.deepEqual(notAlone(files, 'const ALONE = ["src/a.test.ts"];'), []);
});

test("what Vitest plays is counted by name, and not only how many there are", () => {
  assert.deepEqual(otherNames(["a", "b", "b"], ["b", "a", "b"]), []);
  assert.deepEqual(otherNames(["a", "b", "b"], ["b", "c", "a"]), ["-1 b", "+1 c"]);
});

test("the rows of a test.each go over two files: together they are the old ones, each once", () => {
  const old = `import { expect, test } from "vitest";

const PARTS = 3;
test.each(Array.from({ length: PARTS }, (_, part) => part))("part %i", (part) => {
  expect(part).toBeLessThan(PARTS);
}, 9_000);
`;
  const rows = (...both) => ({
    from: "cli/all.test.ts",
    into: both.map((own, k) => ({
      file: ["all.test.ts", "more.test.ts"][k],
      about: "/** Some. */",
      takes: [{ each: "part", rows: own }],
    })),
  });
  const plan = rows([0, 2], [1]);
  const files = cut(old, plan);
  assert.deepEqual(problems(old, files, plan), []);
  assert.match(files.get("cli/all.test.ts"), /const PARTS = 3;\ntest\.each\(\[0,2\]\)\("part %i"/);
  for (const wrong of [rows([0], [1]), rows([0, 1], [1, 2]), rows([0, 2], [3])])
    assert.match(problems(old, cut(old, wrong), wrong).join(), /Other rows: part %i/);
  const change = (before, after) => {
    const text = files.get("cli/more.test.ts");
    assert.ok(text.includes(before));
    const now = new Map(files).set("cli/more.test.ts", text.replace(before, after));
    return problems(old, now, plan).join("\n");
  };
  assert.match(change("[1]", "[1, 0]"), /Other rows/);
  assert.match(change("toBeLessThan", "toBeGreaterThan"), /more\.test\.ts, part %i/);
  assert.match(change("9_000", "9_001"), /more\.test\.ts, part %i/);
  assert.match(change("PARTS = 3", "PARTS = 4"), /in PARTS/);
  assert.match(change("test.each([1])", "test"), /./);
});

test("a thing that is made once for all files, and not for each, is seen", () => {
  const files = cut(OLD, PLAN);
  const shared = files.get("src/testall.ts");
  const city = 'const city = makeCity("small");';
  const moved = shared
    .replace(city, "")
    .replace("export const SIZES", `${city}\nexport const SIZES`);
  const found = problems(OLD, new Map(files).set("src/testall.ts", moved), PLAN);
  assert.match(found.join("\n"), /makes it once for all files: city/);
});
