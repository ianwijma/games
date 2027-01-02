// Run with `node --test scripts/refactor/lists-by-number.test.mjs`. `DICE=42` in front of it: other programs for the last test.
//
// First what it writes for each form, to the letter. Then little programs by dice, that are played before and after: what comes out has to be
// the same, and everything has to happen in the same order.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import ts from "typescript";
import { rewritten } from "./lists-by-number.mjs";

const OPTIONS = {
  ...{ target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, lib: ["lib.es2022.d.ts"] },
  ...{ strict: true, noUncheckedIndexedAccess: true, noUnusedLocals: true, types: [] },
};
/** The files of TypeScript itself are read once. */
const known = new Map();
function programOf(code) {
  const host = ts.createCompilerHost(OPTIONS);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, ...more) => {
    if (name === "own.ts") return ts.createSourceFile(name, code, OPTIONS.target, true);
    if (!known.has(name)) known.set(name, read(name, ...more));
    return known.get(name);
  };
  return ts.createProgram(["own.ts"], OPTIONS, host);
}
/** What it makes of this code, without a type that is wrong. `all`: what it said. */
function write(code) {
  const program = programOf(code);
  const wrongIn = (p) =>
    ts.getPreEmitDiagnostics(p).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
  assert.deepEqual(wrongIn(program), [], "before");
  const said = [];
  const next = rewritten(program.getSourceFile("own.ts"), program.getTypeChecker(), (one) => {
    said.push(one);
  });
  assert.deepEqual(wrongIn(programOf(next)), [], `after: ${next}`);
  return { next, said };
}
const inOneLine = (code) => code.replace(/\s+/g, " ").trim();

const HEAD = `
type Point = readonly [x: number, y: number];
declare const at: (k: number) => [number, number];
declare const near: (k: number) => Point | null;
declare const use: (...all: unknown[]) => number;
declare const all: Point[];
declare const names: Map<string, number>;
declare function walk(): Generator<number>;
`;
/** The body of a function, before and after. Without an after it stays as it is. */
function becomes(before, after = before) {
  const shell = (body) =>
    `${HEAD}\nexport function own(a: number, b: number, there: boolean) {\n${body}\n}\n`;
  const { next, said } = write(shell(before));
  assert.equal(inOneLine(next), inOneLine(shell(after)));
  return said;
}

describe("a name for each", () => {
  test("a list that is written out is gone", () =>
    becomes("const [x, y] = [a + 1, b]; use(x, y);", "const x = a + 1; const y = b; use(x, y);"));
  test("a let that nobody changes is a const", () =>
    becomes("let [x, y] = [a, b]; x++; use(x, y);", "let x = a; const y = b; x++; use(x, y);"));
  test("the types stay, unless everybody sees them", () =>
    becomes(
      "let [best, least]: [Point | null, number] = [null, Infinity]; for (const p of all) { best = p; least = p[0]; } use(best, least);",
      "let best: Point | null = null; let least = Infinity; for (const p of all) { best = p; least = p[0]; } use(best, least);",
    ));
  test("as const, and as a list", () =>
    becomes(
      'const [x, y] = [[1, 2], "a"] as const; const [p, q] = [a, b] as [number, number]; use(x, y, p, q);',
      'const x = [1, 2] as const; const y = "a"; const p = (a) as number; const q = (b) as number; use(x, y, p, q);',
    ));
  test("a list of somebody else gets a name", () =>
    becomes(
      "const [x, y] = at(a); const [x1, y1] = at(b); use(x, y, x1, y1);",
      "const xy = at(a); const x = xy[0]; const y = xy[1]; const x1Y1 = at(b); const x1 = x1Y1[0]; const y1 = x1Y1[1]; use(x, y, x1, y1);",
    ));
  test("that name is free", () =>
    becomes(
      "const xy = 3; const [x, y] = at(a); use(x, y, xy);",
      "const xy = 3; const xy2 = at(a); const x = xy2[0]; const y = xy2[1]; use(x, y, xy);",
    ));
  test("a list that has a name needs no other one", () =>
    becomes(
      "const p = at(a); const [x, y] = p; use(x, y);",
      "const p = at(a); const x = p[0]; const y = p[1]; use(x, y);",
    ));
  test("one of them is taken at once", () =>
    becomes(
      "const [, y] = at(a); const [p] = all as [Point]; use(y, p);",
      "const y = at(a)[1]; const p = (all as [Point])[0]; use(y, p);",
    ));
  test("one of two lists", () =>
    becomes(
      "const [x, y] = there ? [a, b] : [b, 0]; use(x, y);",
      "const x = there ? a : b; const y = there ? b : 0; use(x, y);",
    ));
  test("one of two lists, and asking which does something", () =>
    becomes(
      "const [x, y] = use() > 1 ? [a, b] : [b, 0]; use(x, y);",
      "const xy: [number, number] = use() > 1 ? [a, b] : [b, 0]; const x = xy[0]; const y = xy[1]; use(x, y);",
    ));
  test("or a list for when there is none: only when its type can be written", () => {
    becomes("const [x, y] = near(a) ?? [0, 0]; use(x, y);");
    becomes(
      "const [x, y] = (there ? at(a) : null) ?? [0, 0]; use(x, y);",
      "const xy: [number, number] = (there ? at(a) : null) ?? [0, 0]; const x = xy[0]; const y = xy[1]; use(x, y);",
    );
  });
  test("lists in a list", () =>
    becomes(
      "const [[x, y], [p, q]] = [at(a), [a, b]]; use(x, y, p, q);",
      "const xy = at(a); const x = xy[0]; const y = xy[1]; const p = a; const q = b; use(x, y, p, q);",
    ));
  test("the head of a for", () =>
    becomes(
      "for (let [i, n] = [0, a]; i < n; i++) use(i);",
      "for (let i = 0, n = a; i < n; i++) use(i);",
    ));
  test("a comment stays where it was", () =>
    becomes(
      "// Why.\nconst [x, y] = [a, b]; // And so.\nuse(x, y);",
      "// Why.\nconst x = a;\nconst y = b; // And so.\nuse(x, y);",
    ));
});

describe("what it leaves", () => {
  const leaves = (why, body) => {
    const said = becomes(body);
    assert.ok(
      said.some((s) => s.kind === "left" && s.why === why),
      JSON.stringify(said),
    );
  };
  test("loops", () => becomes("for (const [x, y] of all) use(x, y);"));
  test("no list", () => leaves("no list", "const [x] = names; const [n] = walk(); use(x, n);"));
  test("a rest", () =>
    leaves("a default or a rest inside of the list", "const [x, ...more] = all; use(x, more);"));
  test("a default in a list", () =>
    leaves("a default or a rest inside of the list", "const [x = 1] = [a]; use(x);"));
  test("a place that nobody takes, but it is worked out", () =>
    leaves("a place that nobody takes", "const [, x] = [use(1), a]; use(x);"));
  test("a comment that would get lost", () =>
    leaves("a comment would get lost", "const [x, y] = [a, /* half */ b]; use(x, y);"));
  test("a function with a default", () =>
    leaves(
      "a function with a default",
      "const far = ([x, y]: Point, to = y) => x + to; use(far);",
    ));
  test("a generator: that takes them before it begins", () =>
    leaves("a generator", "function* own2([x, y]: Point) { yield x + y; } use(own2);"));
  test("what runs once", () => {
    const code = "const [WIDE, HIGH] = [4, 5];\nexport const size = WIDE * HIGH;\n";
    assert.equal(write(code).next, code);
  });
});

describe("put somewhere", () => {
  const before = "let p = a; let q = b; const o = { x: 1, y: 2 }; const l = [1, 2, 3]; ";
  const puts = (one, other) =>
    becomes(`${before}${one} use(p, q, o, l);`, `${before}${other} use(p, q, o, l);`);
  test("one after the other", () => puts("[p, q] = [a, 2];", "p = a; q = 2;"));
  test("the other way round when that is what it takes", () =>
    puts("[p, q] = [a, p];", "q = p; p = a;"));
  test("a swap", () => puts("[p, q] = [q, p];", "const wasP = p; p = q; q = wasP;"));
  test("a swap in a list", () =>
    puts(
      "[l[a], l[b]] = [l[b] as number, l[a] as number];",
      "const wasOne = l[a] as number; l[a] = l[b] as number; l[b] = wasOne;",
    ));
  test("each needs the other", () =>
    puts("[p, q] = [q + 1, p + 1];", "const nextP = q + 1; q = p + 1; p = nextP;"));
  test("two numbers that are not the same place", () =>
    puts("[l[0], l[1]] = [a, l[1]! + 1];", "l[0] = a; l[1] = l[1]! + 1;"));
  test("maybe the same place: then the last one counts", () =>
    puts(
      "[l[a], l[b]] = [1, l[a]! + 1];",
      "const nextOne = 1; const nextOne2 = l[a]! + 1; l[a] = nextOne; l[b] = nextOne2;",
    ));
  test("a call may see what is there already", () =>
    puts("[o.x, o.y] = [a, use(o)];", "const nextX = a; o.y = use(o); o.x = nextX;"));
  test("a list of somebody else", () =>
    puts("[o.x, q] = at(a);", "const xq = at(a); o.x = xq[0]; q = xq[1];"));
  test("the same name twice: the last one counts", () =>
    puts("[p, o.x, p] = [1, q, 2];", "p = 1; o.x = q; p = 2;"));
  test("a call that may change where it goes", () =>
    puts(
      "const f = () => q++; [l[q], p] = [f(), 2];",
      "const f = () => q++; const nextOne = f(); p = 2; l[q] = nextOne;",
    ));
  test("behind an if", () => puts("if (there) [p, q] = [1, 2];", "if (there) { p = 1; q = 2; }"));
});

describe("what a function gets", () => {
  test("short: each where it is used", () =>
    becomes(
      "return all.map(([x, y]) => x * a + y * b);",
      "return all.map((xy) => xy[0] * a + xy[1] * b);",
    ));
  test("by name in an object", () =>
    becomes(
      "return all.map(([x, y]) => ({ x, far: y }));",
      "return all.map((xy) => ({ x: xy[0], far: xy[1] }));",
    ));
  test("one of each", () =>
    becomes(
      "return [...all].sort(([, p], [, q]) => p - q);",
      "return [...all].sort((p, q) => p[1] - q[1]);",
    ));
  test("its type stays", () =>
    becomes(
      "const far = ([x, y]: Point) => x + y; use(far);",
      "const far = (xy: Point) => xy[0] + xy[1]; use(far);",
    ));
  test("used often: then it has a name", () =>
    becomes(
      "return all.map(([x, y]) => x * x * x + y);",
      "return all.map((xy) => { const x = xy[0]; const y = xy[1]; return x * x * x + y; });",
    ));
  test("with a body", () =>
    becomes(
      "return all.map(([x, y]) => { use(x); return y; });",
      "return all.map((xy) => { const x = xy[0]; const y = xy[1]; use(x); return y; });",
    ));
});

test("a second time changes nothing", () => {
  const code = `${HEAD}
export function own(a: number, b: number) {
  let [x, y] = at(a);
  if (a > b) [x, y] = [y, x];
  return all.filter(([p, q]) => p > x && q > y);
}
`;
  const { next } = write(code);
  assert.notEqual(next, code);
  assert.equal(write(next).next, next);
});

test("programs by dice do the same before and after", () => {
  let seed = Number(process.env.DICE ?? 7);
  const dice = (n) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >> 8) % n;
  };
  const one = (...of) => of[dice(of.length)];
  // `p` is the same thing as `o`, and `m` the same list as `l`: two names for one place.
  const place = () =>
    one(
      "a",
      "b",
      "c",
      "o.x",
      "o.y",
      "p.x",
      "l[0]",
      "l[1]",
      "m[1]",
      "l[a & 3]",
      "l[b & 3]",
      "m[c & 3]",
    );
  const value = (deep = 2) => {
    if (deep === 0) return one(place(), String(dice(9)));
    const v = () => value(deep - 1);
    return one(
      ...[place(), String(dice(9)), `${v()} + ${v()}`, `Math.max(${v()}, ${v()})`],
      ...[`f(${v()})`, `(${v()} > ${v()} ? ${v()} : ${v()})`, `pair(${v()}, ${v()})[0]`],
    );
  };
  const list = () =>
    one(
      ...[`[${value()}, ${value()}]`, `[${value()}, ${value()}]`, `pair(${value()}, ${value()})`],
      `${value(1)} > ${value(1)} ? [${value(1)}, ${value(1)}] : [${value(1)}, ${value(1)}]`,
    );
  let names = 0;
  const line = () => {
    const [n, m] = [`n${names++}`, `n${names++}`];
    const [p, q] = [place(), place()];
    return one(
      ...[`[${p}, ${q}] = ${list()};`, `[${p}, ${q}] = [${q}, ${p}];`],
      `[${p}, ${q}, ${place()}] = [${value(1)}, ${value(1)}, ${value(1)}];`,
      ...[`const [${n}, ${m}] = ${list()}; log.push(${n}, ${m});`],
      `let [${n}, ${m}] = ${list()}; [${n}, ${m}] = [${m}, ${n}]; log.push(${n}, ${m});`,
      `log.push(...[pair(${value()}, ${value()})].map(([${n}, ${m}]) => ${n} * 2 + ${m}));`,
      `if (${value()} > ${value()}) [${p}, ${q}] = ${list()};`,
    );
  };
  // `f` is asked while the places change, sees them, and changes one itself.
  const body = () => `
  let a = 1;
  let b = 2;
  let c = 3;
  const o = { x: 4, y: 5 };
  const p = o;
  const l: number[] = [6, 7, 8, 9];
  const m = l;
  const log: number[] = [];
  const f = (n: number): number => {
    log.push(n, a, o.x, l[1]);
    a = (a + n) % 97;
    return a + l[0];
  };
  const pair = (x: number, y: number): [number, number] => {
    log.push(x, y);
    return [x, y];
  };
  ${Array.from({ length: 6 }, line).join("\n  ")}
  return JSON.stringify([a, b, c, o, p, l, m, log]);`;
  const many = 250;
  const code = Array.from(
    { length: many },
    (_, k) => `export function own${k}() {${body()}\n}`,
  ).join("\n");
  // Here every number in a list is there.
  const before = OPTIONS.noUncheckedIndexedAccess;
  const unused = OPTIONS.noUnusedLocals;
  Object.assign(OPTIONS, { noUncheckedIndexedAccess: false, noUnusedLocals: false });
  const { next, said } = write(code);
  Object.assign(OPTIONS, { noUncheckedIndexedAccess: before, noUnusedLocals: unused });
  assert.ok(said.filter((s) => s.kind !== "left").length > many * 4, "it changed most of them");
  const plays = (text) => {
    const js = ts.transpileModule(text, { compilerOptions: { target: OPTIONS.target } }).outputText;
    return new Function(
      `${js.replace(/^export /gm, "")}\nreturn [${Array.from({ length: many }, (_, k) => `own${k}`)}];`,
    )();
  };
  const [old, now] = [plays(code), plays(next)];
  // Without the lines that all of them begin with.
  const own = (f) => String(f).split("return [x, y];")[1];
  for (let k = 0; k < many; k++)
    assert.ok(now[k]() === old[k](), `own${k}, from ${own(old[k])}\n to ${own(now[k])}`);
});
