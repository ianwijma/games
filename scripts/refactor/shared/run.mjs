// What the three codemods do on the command line:
//
//   node scripts/refactor/<codemod>.mjs                 makes the moves. A second run changes nothing
//   node scripts/refactor/<codemod>.mjs --dry           only says what it would do
//   node scripts/refactor/<codemod>.mjs --verify <ref>  proves that the code of that commit only moved, see `proof.mjs` and
//                                                       `order.mjs`. It does that in three threads
//                              --also <file>            with `--verify`, more than once: what else changed, and is read by hand
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import {
  besideStops,
  besideWrongs,
  changedSince,
  fail,
  filesNow,
  filesOf,
  GAME,
  isTest,
  moveBeside,
  others,
  sheetStops,
  sheetsNow,
  sheetsOf,
  write,
} from "./files.mjs";
import { move } from "./move.mjs";
import { compareOrder, loadingOf } from "./order.mjs";
import { planOf } from "./plan.mjs";
import { bareNamesOf, byHand, compareCode, mentionsOf } from "./proof.mjs";

const say = (lines) => console.log(lines.join("\n"));
/** The ways into the game, for who wants to see how much each of them loads. */
const DOORS = [
  "src/room/worker",
  "src/room/module",
  "src/designer/Designer",
  "src/designer/worker",
  "cli/node",
  "cli/page",
];

export async function run(plan) {
  const [how, ref, ...more] = process.argv.slice(2);
  const began = performance.now();
  if (how === "--verify") {
    if (more.length % 2 > 0 || more.some((word, k) => k % 2 === 0 && word !== "--also"))
      fail("Behind the commit only --also <file>");
    const also = more.filter((_, k) => k % 2 === 1);
    await verify(plan, ref ?? fail("Which commit?"), also);
  } else if (how === undefined || how === "--dry") make(plan, how === "--dry");
  else fail(`What is ${how}?`);
  console.log(`${((performance.now() - began) / 1000).toFixed(1)} s`);
}

function make(plan, isDry) {
  const before = filesNow();
  const { files, notes } = move(before, plan);
  const stops = [...besideStops(plan.beside), ...sheetStops(plan.beside, sheetsNow())];
  if (stops.length > 0) fail(stops.join("\n"));
  const changed = [...files].filter(([name, { text }]) => before.get(name)?.text !== text);
  const gone = [...before.keys()].filter((name) => !files.has(name));
  if (isDry) say(notes.map(({ file, what }) => `${file}: ${what}`));
  else {
    write(before, files);
    moveBeside(plan.beside);
  }
  const tests = changed.filter(([name]) => isTest(name)).length;
  say([
    `${plan.name}: ${isDry ? "would write" : "wrote"} ${changed.length} files, of which ${tests} tests or helpers. Gone: ${gone.length}.`,
    ...[...plan.beside].map(([from, to]) => `Goes along: ${from} is ${to}`),
    ...todo(plan, files),
  ]);
}

/**
 * What is left to do by hand, because the move does not touch it: a comment, a document and a list of tests are no code. Also the comment
 * at the top of a file that gave something away, for as long as that file is there: it can still tell of what is gone.
 */
function todo(plan, files) {
  const code = [...files.values()].map(({ file, text }) => ({ file: `${GAME}/${file}`, text }));
  const bare = bareNamesOf(files, plan).map((one) => ({ ...one, file: `${GAME}/${one.file}` }));
  const found = [...mentionsOf([...code, ...others()], plan), ...bare];
  const gave = new Set(plan.moves.map(({ from }) => files.get(plan.files.get(from) ?? from)));
  const list = (title, lines) => (lines.length > 0 ? [title, ...lines] : []);
  return [
    ...list(
      "By hand, these name an old path:",
      found.map(({ file, line, old, now }) => `  ${file}:${line} ${old} is ${now}`),
    ),
    ...list(
      "By hand, read the comment at the top again. These gave something away:",
      [...gave].filter(Boolean).map(({ file }) => `  ${GAME}/${file}`),
    ),
  ];
}

/** The three slow parts of the proof. */
const PARTS = {
  code: (ref, plan) => compareCode(filesOf(ref), filesNow(), plan),
  before: (ref) => loadingOf(filesOf(ref)),
  now: () => loadingOf(filesNow(), true),
};

async function verify(plan, ref, also) {
  const hand = byHand(changedSince(ref), plan, also);
  const inThread = (part) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(import.meta.filename, {
        workerData: { part, ref, data: plan.data },
      });
      worker.once("message", resolve);
      worker.once("error", reject);
    });
  const [code, before, now] = await Promise.all(Object.keys(PARTS).map(inThread));
  const order = compareOrder(before, now, plan);
  const wrong = [
    ...code.wrong,
    ...order.wrong,
    ...besideWrongs(plan.beside, ref),
    ...sheetStops(plan.beside, sheetsOf(ref)),
  ];
  if (wrong.length > 0) {
    console.error([`Not the same: ${wrong.length} things.`, ...wrong.slice(0, 60)].join("\n"));
    process.exit(1);
  }
  const less = order.entries.filter(({ gone }) => gone.length > 0).length;
  const [was, is] = order.circles.map((all) => `${all.length} with ${all.flat().length} files`);
  say([
    `The same: ${code.count} statements in ${code.files[0]} files, now in ${code.files[1]}.`,
    ...hand.map((file) => `NOT LOOKED AT, read it by hand: ${file}`),
    ...(plan.beside.size > 0
      ? [`${plan.beside.size} pins and style sheets went along, byte for byte the same.`]
      : []),
    `Not a move, and exactly as the plan says: ${plan.edits.length} edits of a comment, ${plan.exports.length} times the word export.`,
    `The order of loading is good with each of ${order.entries.length} files first. ${order.loud} loud files run in the same order.`,
    `No file reads a value of a file that did not run yet: ${order.count.toLocaleString("en")} times held against the order.`,
    `${less} files load fewer others now. Circles of values: ${was}, now ${is}.`,
    ...DOORS.flatMap((file) => {
      const one = order.entries.find((entry) => entry.file === file);
      return one ? [`  ${file}: ${one.was} files, now ${one.now}`] : [];
    }),
  ]);
}

if (!isMainThread && workerData?.part) {
  const { part, ref, data } = workerData;
  parentPort.postMessage(PARTS[part](ref, planOf(data)));
}
