// Run with `node --test scripts/refactor/plant.test.mjs`. In `npm run check` for as long as the cuts lean on it: part G3 takes it out.
//
// The code with all mistakes in it has to do the same as before while none is on, and something else with one.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import ts from "typescript";
import { planted } from "./plant.mjs";
import { describe } from "./suite.mjs";

const WAS = `const MOST = 3;
class World {
  far = 2;
  private wild = false;
  walk(steps: number, runs?: boolean): number {
    if (steps < 1 || this.wild) return 0;
    this.far = 5;
    for (let k = 0; k < 2; k++) steps += 1;
    const pace = runs && steps > 1 ? MOST : -1;
    return Math.min(this.far, steps * pace);
  }
  rest() {
    return 7;
  }
}
export const all = { World, MOST };
`;
const names = ["MOST", "wild", "walk"];
const { code, all } = planted(WAS, names);
const { outputText } = ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});
/** What the little game does with this mistake on. -1: with none. */
function plays(on) {
  globalThis.planted = { on, met: new Set() };
  const module = { exports: {} };
  new Function("exports", outputText)(module.exports);
  const says = [
    [4, true],
    [4, false],
    [0, true],
  ].map(([steps, runs]) => {
    const one = new module.exports.all.World();
    return [one.walk(steps, runs), one.far, one.rest()];
  });
  return { says: JSON.stringify(says), met: globalThis.planted.met };
}
const of = (was, what) => all.findIndex((m) => m.was === was && m.what === what);

beforeEach(() => {
  delete globalThis.planted;
});

test("without a mistake it is the same game", () => {
  assert.equal(plays(-1).says, "[[5,5,7],[-6,5,7],[0,2,7]]");
});
test("every line has its mistakes, and only of the names that were asked for", () => {
  const expected = [
    ["3", "(3 * 1.3)"],
    ["false", "true"],
    ["steps < 1 || this.wild", "true"],
    ["steps < 1 || this.wild", "false"],
    ["steps < 1", "false"],
    ["this.far = 5;", "(gone)"],
    ["steps += 1;", "(gone)"],
    ["runs", "true"],
    ["steps * pace", "(steps / pace)"],
    ["-1", "(1)"],
  ];
  for (const [was, what] of expected) assert.notEqual(of(was, what), -1, `${was} -> ${what}`);
  assert.deepEqual(
    all.filter((m) => m.atLoad).map((m) => m.was),
    ["3"],
    "only a constant at the top asks while the file loads",
  );
  assert.equal(of("7", "(7 * 1.3)"), -1, "rest was not asked for");
  assert.equal(of("2", "(2 * 1.3)"), -1, "the head of a loop stays as it is");
  assert.equal(of("||", "false"), -1, "a sign is not a side");
});
test("a mistake that is met makes another game, and one that is not met does not", () => {
  const { says, met } = plays(-1);
  for (const k of all.keys()) {
    const now = plays(k).says;
    if (!met.has(k)) assert.equal(now, says, `${all[k].was} -> ${all[k].what} was not met`);
  }
  for (const [was, what] of [
    ["steps < 1", "false"],
    ["this.far = 5;", "(gone)"],
    ["runs", "true"],
    ["3", "(3 * 1.3)"],
  ]) {
    assert.ok(met.has(of(was, what)), `${was} is met`);
  }
  assert.notEqual(plays(of("this.far = 5;", "(gone)")).says, says);
  assert.notEqual(plays(of("runs", "true")).says, says);
});
describe("one line at a time", () => {
  /** Runs this as the body of a function `run(tells, n)`, with that mistake on. */
  const line = (body) => {
    const text = `function run(tells: (x: unknown) => number, n: number): unknown {\n${body}\n}`;
    const own = planted(text, ["run"]);
    const { outputText } = ts.transpileModule(own.code, {
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
    });
    const run = (on, n = 1) => {
      globalThis.planted = { on, met: new Set() };
      const told = [];
      const tells = (x) => told.push(x);
      const gives = new Function(`${outputText}\nreturn run;`)()(tells, n);
      return { gives, told, met: [...globalThis.planted.met] };
    };
    const find = (was, what) => own.all.findIndex((m) => m.was === was && m.what === what);
    return { ...own, run, find };
  };

  test("a function that gives nothing back", () => {
    const { run, find } = line("if (n > 5) { return 5; }\nreturn n;");
    assert.equal(run(-1).gives, 1);
    assert.equal(run(find("return n;", "(gives nothing back)")).gives, undefined);
  });
  test("an operator in a text is left alone", () => {
    const { all } = line('return "a" + n + `b${n}`;');
    assert.deepEqual(
      all.filter((m) => m.what.includes("-")),
      [],
    );
  });
  test("what calls something does not run twice to see what it would say", () => {
    const { run, find, all } = line("return tells(n) * 2;");
    assert.deepEqual(run(-1).told, [1], "once, and not once more for the other operator");
    assert.ok(all.length > 0 && run(-1).met.includes(find("tells(n) * 2", "(tells(n) / 2)")));
  });
  test("a type and the name of a field are no number of the game", () => {
    const { all } = line("const a: 3 | 4 = 3;\nconst b = { 5: a, c: 6 };\nreturn b;");
    assert.deepEqual(
      all.map((m) => m.was),
      ["3", "6", "return b;"],
    );
  });
  test("a mistake is only met where it would say something else", () => {
    const { run, find } = line("const is = n > 3 && n < 9;\nreturn is ? 1 : 1;");
    const [low, high] = [find("n > 3", "true"), find("n < 9", "true")];
    assert.ok(low >= 0 && high >= 0);
    assert.deepEqual(
      [1, 5, 20].map((n) => run(-1, n).met.includes(low)),
      [true, false, false],
    );
    assert.deepEqual(
      [1, 5, 20].map((n) => run(-1, n).met.includes(high)),
      [false, false, true],
    );
    assert.ok(!run(-1).met.includes(find("is ? 1 : 1", "(1)")), "both answers are the same");
  });
  test("a side that gives something is another one than true", () => {
    const { run, find } = line("const own = n > 0 && { n };\nreturn own;");
    assert.ok(run(-1).met.includes(find("{ n }", "true")));
  });
  test("an if says which of the two would be another one", () => {
    const { run, find } = line("if (n > 3) tells(n);\nreturn n;");
    const [yes, no] = [find("n > 3", "true"), find("n > 3", "false")];
    assert.deepEqual([run(-1, 1).met.includes(yes), run(-1, 1).met.includes(no)], [true, false]);
    assert.deepEqual([run(-1, 5).met.includes(yes), run(-1, 5).met.includes(no)], [false, true]);
    assert.deepEqual([run(yes, 1).told, run(no, 5).told], [[1], []]);
  });
  test("what waits for something still loads", () => {
    const text =
      "async function run(a: Promise<number>) {\n  if (await a) return 2;\n  return (await a) + 1;\n}";
    const { code } = planted(text, ["run"]);
    const { diagnostics } = ts.transpileModule(code, { reportDiagnostics: true });
    assert.deepEqual(diagnostics, []);
  });
});
describe("other kinds, only when somebody asks for them", () => {
  const line = (body, ...more) => {
    const text = `function run(tells: (x: unknown) => number, n: number): unknown {\n${body}\n}`;
    const { code, all } = planted(text, ["run"], more);
    const { outputText } = ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
    });
    /** What it gives and tells with each mistake on, by what that is called. */
    const plays = (n = 1) => {
      const play = (on) => {
        globalThis.planted = { on, met: new Set() };
        const told = [];
        const run = new Function(`${outputText}\nreturn run;`)();
        return JSON.stringify([run((x) => told.push(x), n) ?? null, told]);
      };
      return { none: play(-1), by: Object.fromEntries(all.map((m, k) => [m.what, play(k)])) };
    };
    return { all, plays };
  };
  const only = (kind, body, n) => {
    const { none, by } = line(body, kind).plays(n);
    const usual = new Set(line(body).all.map((m) => m.what));
    return [none, Object.fromEntries(Object.entries(by).filter(([what]) => !usual.has(what)))];
  };

  test("the edge of a comparison", () => {
    const [none, by] = only("edge", "return n > 1;");
    assert.deepEqual([none, by], ["[false,[]]", { "(n >= 1)": "[true,[]]" }]);
  });
  test("nothing in the place of a default", () => {
    const [none, by] = only("default", "const a: any = undefined;\nreturn a ?? 5;");
    assert.deepEqual([none, by], ["[5,[]]", { "(a)": "[null,[]]" }]);
  });
  test("another way to round", () => {
    const [none, by] = only("rounds", "return Math.floor(n + 0.5) + Math.max(n, 3);");
    assert.deepEqual(none, "[4,[]]");
    assert.deepEqual(by, { "Math.ceil(n + 0.5)": "[5,[]]", "Math.min(n, 3)": "[2,[]]" });
  });
  test("a field that is left out", () => {
    const [none, by] = only("dropped", "return { n, b: tells(n) };");
    assert.equal(none, '[{"n":1,"b":1},[1]]');
    assert.deepEqual(by, { "({ b: tells(n) })": '[{"b":1},[1]]', "({ n })": '[{"n":1},[]]' });
  });
  test("two neighbours the other way round, in a list and in lines", () => {
    const [none, by] = only("swapped", "return [n, 2, 2, 3];");
    assert.equal(none, "[[1,2,2,3],[]]");
    assert.deepEqual(by, { "[2, n, 2, 3]": "[[2,1,2,3],[]]", "[n, 2, 3, 2]": "[[1,2,3,2],[]]" });
    const body = 'tells("a");\ntells("b");\ntells("c");\nconst d = 1;\ntells("d");\nreturn d;';
    const [usual, lines] = only("swapped", body);
    assert.equal(usual, '[1,["a","b","c","d"]]');
    assert.deepEqual(lines, {
      'after tells("b");': '[1,["b","a","c","d"]]',
      'after tells("c");': '[1,["a","c","b","d"]]',
    });
  });
  test("what stands on the left of a = is no list", () => {
    const body = "let a: any = 1;\nlet b: any = 2;\n[a, { b }] = [b, { b: a }];\nreturn a + b;";
    const { none, by } = line(body, "swapped", "dropped").plays();
    assert.equal(none, "[3,[]]");
    assert.ok(!Object.keys(by).some((what) => what.includes("[{ b }, a]") || what === "({  })"));
  });
  test("the lines still have the usual mistakes, and nothing else is asked for", () => {
    const body = 'tells("a");\ntells(n + 2);\nif (n > 0) { tells(3); tells(4); }\nreturn n;';
    const usual = line(body).all.map((m) => m.what);
    const all = line(body, "swapped").all.map((m) => m.what);
    assert.deepEqual(
      all.filter((what) => !what.startsWith("after ")),
      usual,
    );
    assert.throws(() => line(body, "colours"), /There is no colours/);
  });
});
test("every name of a list has its own, and one that is not there stops it", () => {
  const list = "const [A, B] = [4, 5];\nexport const all = [A, B];";
  for (const name of ["A", "B"]) assert.equal(planted(list, [name]).all.length, 2);
  assert.throws(() => planted(WAS, ["fly"]), /There is no fly/);
});
test("a getter and its setter, and every head of a function, belong to one name", () => {
  const text = `class World {
  private own = 1;
  get far(): number {
    return this.own + 2;
  }
  set far(to: number) {
    this.own = to * 3;
  }
  goes(to: number): number;
  goes(to: string): number;
  goes(to: number | string): number {
    return Number(to) - 4;
  }
}`;
  const { code, all } = planted(text, ["far", "goes"]);
  const has = all.map((m) => m.was);
  for (const was of ["this.own + 2", "this.own = to * 3;", "to * 3", "Number(to) - 4"])
    assert.ok(has.includes(was), was);
  const { diagnostics } = ts.transpileModule(code, { reportDiagnostics: true });
  assert.deepEqual(diagnostics, []);
});
test("a .tsx has its mistakes too, and what is on the screen stays", () => {
  const text = `export function Bar({ part, isOn }: { part: number; isOn: boolean }) {
  const is = <b>{part}</b>;
  return (
    <p className="bar" data-n={part * 100}>
      Half, or more
      {isOn && <i title="on">{part > 0.5 ? <b>much</b> : is}</i>}
    </p>
  );
}`;
  const { code, all } = planted(text, ["Bar"], [], "bar.tsx");
  const { outputText, diagnostics } = ts.transpileModule(code, {
    fileName: "bar.tsx",
    reportDiagnostics: true,
    compilerOptions: {
      ...{ jsx: ts.JsxEmit.React, jsxFactory: "el" },
      ...{ module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
    },
  });
  assert.deepEqual(diagnostics, []);
  const draws = (on) => {
    globalThis.planted = { on, met: new Set() };
    const exports = {};
    const el = (tag, has, ...inside) => ({ tag, has, inside });
    new Function("exports", "el", outputText)(exports, el);
    return JSON.stringify(exports.Bar({ part: 0.6, isOn: true }));
  };
  const usual = draws(-1);
  assert.match(usual, /"data-n":60.*Half, or more.*much/);
  const at = (was, what) => all.findIndex((m) => m.was === was && m.what === what);
  assert.match(draws(at("part * 100", "(part / 100)")), /"data-n":0.006/);
  assert.doesNotMatch(draws(at("part > 0.5 ? <b>much</b> : is", "(is)")), /much/);
});
