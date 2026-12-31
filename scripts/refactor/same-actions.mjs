// Whether the list of what somebody can do is still the same, and still asks the same. For part F5 of the refactor of Crime or Die, that
// cuts `actionsOf` in `play/actions.ts` in lines.
//
//   node --max-semi-space-size=64 scripts/refactor/same-actions.mjs --base <folder> [--long] [names]
//
//   --base   Another checkout, with its own install: how it was.
//   --long   The long evening and the bots, and not the short scenes.
//   names    Only scenes that begin with one of these.
//
// It plays every scene on both sides, one side after the other. After every step, 60 a second, it looks once more at what each player
// can do, and writes down two things:
//
//   - every question that the list asks of the player, in its order, as often as it is asked, with what it asks and a word about the
//     answer. So one that is asked twice, or not at all, is another look
//   - every action, with all that is in it but the function: `play/actions.test.ts` says what each of those does
//
// Each second of each player is one number. The first one that is not the same is played again, and both looks are printed.
//
// **What it does not see:** a question that somebody asks of something else than the player, such as `me.town.races.sight(me)`. Those
// are not in the list: `NOT_ASKED` says what is only read, and anything else that is no question stops it.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "../..");
const SECOND = 60;
/** What stands there with things in it. To read it is no question, and what the list does with it shows in the actions. */
const NOT_ASKED = new Set(["hero", "machines", "inside"]);
/** Parts of a player that are asked themselves. */
const PARTS = new Set(["hideout"]);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: "string" },
    long: { type: "boolean", default: false },
    // For the processes that this one starts: which checkout to play, and which look to print.
    play: { type: "string" },
    show: { type: "string" },
  },
});

// --- One look ---

/** A word about an answer: enough to see that it is another one. */
function word(answer) {
  if (answer === null || typeof answer !== "object") return String(answer);
  if (Array.isArray(answer)) return `[${answer.length}]`;
  return `{${Object.keys(answer).length}}`;
}
/** Somebody who writes down what they are asked. What they do with a question is what they always do. */
function asked(me, log, path = "") {
  return new Proxy(me, {
    get(own, name, from) {
      const says = Reflect.get(own, name, own);
      if (typeof name !== "string") return says;
      if (PARTS.has(name)) return asked(says, log, `${name}.`);
      if (typeof says !== "function") {
        if (!NOT_ASKED.has(name)) log.push(`${path}${name}=${word(says)}`);
        return says;
      }
      return function (...all) {
        // After `const { sale } = me` it has no player any more. In the game that breaks, so here too.
        if (this !== from) throw new Error(`${path}${name} is called without its player`);
        const answer = says.apply(own, all);
        log.push(`${path}${name}(${all.map(word).join()})=${word(answer)}`);
        return answer;
      };
    },
  });
}
const lineOf = ({ act, more, ...a }) => {
  const own = Object.keys(a).sort();
  const is = own.flatMap((k) => (a[k] === undefined ? [] : [`${k}: ${a[k]}`]));
  return [...is, typeof act, ...(more ?? []).map((m) => `more: ${m.label}`)].join(", ");
};

// --- A process that plays ---

async function plays(root) {
  const game = join(root, "games/crime-or-die");
  const { createServer } = await import(
    pathToFileURL(createRequire(join(game, "package.json")).resolve("vite")).href
  );
  const server = await createServer({
    ...{ root: game, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (file) => server.ssrLoadModule(`/src/${file}`);
  const { TestRoom } = await load("room/testroom.ts");
  const { actionsOf } = await load("play/actions.ts");
  const [scene, at] = values.show?.split("@") ?? [];
  /** How many looks there were, how many questions those asked, and how many actions they gave. */
  let many = { looks: 0, questions: 0, actions: 0 };
  let [seconds, step, now] = [[], 0, createHash("sha1")];
  const { run } = TestRoom.prototype;
  TestRoom.prototype.run = function (time, each) {
    run.call(this, time, () => {
      each?.();
      for (const { id, world } of this.pages) {
        if (!world) continue;
        const log = [];
        const all = actionsOf(asked(world, log)).map(lineOf);
        many.looks++;
        many.questions += log.length;
        many.actions += all.length;
        now.update(JSON.stringify([id, log, all]));
        if (at !== undefined && Math.floor(step / SECOND) === Number(at)) {
          console.log(JSON.stringify([`step ${step}, ${id}`, log, all]));
        }
      }
      if (++step % SECOND === 0) {
        seconds.push(now.digest("base64").slice(0, 10));
        now = createHash("sha1");
      }
    });
  };
  const { LONGS, playLong } = values.long ? await load("scenes/long.ts") : {};
  const { ALL, play } = await load("scenes/all.ts");
  const wanted = (LONGS ?? ALL).filter(({ name }) =>
    scene
      ? name === scene
      : positionals.length === 0 || positionals.some((p) => name.startsWith(p)),
  );
  for (const one of wanted) {
    // As in play.mjs: without a pause every town stays in memory.
    await new Promise((done) => setImmediate(done));
    many = { looks: 0, questions: 0, actions: 0 };
    [seconds, step, now] = [[], 0, createHash("sha1")];
    const film = LONGS ? await playLong(one, {}) : play(one);
    seconds.push(now.digest("base64").slice(0, 10));
    const failed = film.failed ?? null;
    if (!scene) console.log(JSON.stringify({ name: one.name, many, seconds, failed }));
  }
  await server.close();
}

// --- Both sides ---

function side(root, ...more) {
  const own = fileURLToPath(import.meta.url);
  const long = values.long ? ["--long"] : [];
  const args = ["--max-semi-space-size=64", own, "--play", root, ...long, ...more];
  const ran = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (ran.status !== 0) throw new Error(`${root} did not play: ${ran.stderr}`.slice(0, 3000));
  return ran.stdout
    .split("\n")
    .filter((line) => /^[[{]/.test(line))
    .map((line) => JSON.parse(line));
}

function compares() {
  if (!values.base) throw new Error("Which checkout is the base?");
  const base = resolve(values.base);
  const [was, is] = [base, ROOT].map((root) => side(root, ...positionals));
  if (was.length === 0 || was.length !== is.length) {
    throw new Error(`${was.length} scenes on the base, and ${is.length} here`);
  }
  let others = 0;
  const all = { looks: 0, questions: 0, actions: 0 };
  for (const [k, own] of is.entries()) {
    const old = was[k];
    if (old.name !== own.name) throw new Error(`${old.name} is ${own.name} here`);
    if (old.failed || own.failed) throw new Error(`${own.name} stops: ${old.failed ?? own.failed}`);
    for (const what of Object.keys(all)) all[what] += own.many[what];
    const at = own.seconds.findIndex((code, s) => code !== old.seconds[s]);
    if (at < 0 && JSON.stringify(own.many) === JSON.stringify(old.many)) continue;
    others++;
    console.log(`NOT THE SAME: ${own.name}, second ${at}`);
    const [a, b] = [base, ROOT].map((root) => side(root, "--show", `${own.name}@${at}`));
    const first = b.findIndex((look, n) => JSON.stringify(look) !== JSON.stringify(a[n]));
    console.log(`  was ${JSON.stringify(a[first])}\n  is  ${JSON.stringify(b[first])}`);
  }
  console.log(
    others > 0
      ? `${others} of ${is.length} scenes are not the same`
      : `The same: ${all.looks} looks in ${is.length} scenes, with ${all.questions} questions and ${all.actions} actions`,
  );
  if (others > 0) process.exitCode = 1;
}

if (values.play) await plays(resolve(values.play));
else compares();
