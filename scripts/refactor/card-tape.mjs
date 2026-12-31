// Does Crime or Die still tell the graphics card exactly the same, call by call? Plays two checkouts and says which moment is the first that
// differs. Made in part S3 of the refactor, and the proof of every cut in the drawing: S5, and S7 next.
//
//   git worktree add --detach <somewhere> <the commit before> && (cd <somewhere> && npm ci)
//   node scripts/refactor/card-tape.mjs --base <somewhere>
//
// It takes some five minutes, two for each, one after the other, and up to 8 GB: give it a limit on a machine that others use too. Both play
// the worlds of `testworlds.ts`, the stories of `teststeps.ts` and the moments of `testmoments.ts`, and a card that is lost. Those files, and
// `testview.ts` and `testcard.ts`, have to be the same on both sides: when they are not it says so, and then a difference can be theirs.
//
// What it does not see: what is no call to the card, such as the size of the canvas, and how fast it is. The tests of `draw/` allow more
// than this does: two calls that only tell the card something may stand the other way round there, and not here.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const HERE = join(import.meta.dirname, "../..");
const GAME = "games/crime-or-die";
const SAME = ["testcard.ts", "testmoments.ts", "teststeps.ts", "testview.ts", "testworlds.ts"];

const { base } = parseArgs({ options: { base: { type: "string" } } }).values;
if (!base) throw new Error("Which checkout has the version before? --base <folder>");
const [before, after] = [resolve(base), HERE];

for (const name of SAME) {
  const [a, b] = [before, after].map((root) =>
    readFileSync(join(root, GAME, "src/draw", name), "utf8"),
  );
  if (a !== b)
    console.log(`${name} is not the same on both sides: a difference can come from that`);
}
/** One line for each moment: its name, how many calls there were by then, and one number for all of them. */
function tapeOf(root) {
  const ran = spawnSync(
    "npx",
    ["vitest", "run", "--config", join(import.meta.dirname, "card-tape/config.mjs")],
    {
      cwd: join(HERE, GAME),
      env: { ...process.env, TAPE_OF: join(root, GAME) },
      encoding: "utf8",
      maxBuffer: 1 << 26,
    },
  );
  const tape = /^TAPE\n([\s\S]*?)\nEND$/m.exec(ran.stdout)?.[1];
  if (!tape) throw new Error(`${root} does not play: ${`${ran.stdout}${ran.stderr}`.slice(-3000)}`);
  return tape.split("\n");
}
const [a, b] = [before, after].map(tapeOf);
const first = a.findIndex((line, k) => line !== b[k]);
if (first < 0 && a.length === b.length) {
  console.log(`The same: ${a.length} moments. How many calls, and their number: ${a.at(-1)}`);
} else {
  const at = first < 0 ? a.length : first;
  console.log(`Different from moment ${at + 1} on.\n  before: ${a[at]}\n  after:  ${b[at]}`);
  process.exitCode = 1;
}
