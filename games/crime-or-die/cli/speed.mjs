// How fast the game is on this PC: one step of the host, and one frame of a page. How it measures, and what it can see: speed.md.
//
//   node cli/speed.mjs                          both, as a table and as one line of JSON
//   node cli/speed.mjs --against cli/speed.json and compares: over 5% slower is an error, and for the slow end 10%
//   node cli/speed.mjs --out <file>             and keeps the JSON there
//   node cli/speed.mjs --only step              only the evening: the host and its guests. Or: frame
//
//   --runs <n>    how many times everything is measured, to see the spread. Default 5
//   --plays <n>   how many times one measurement plays the same. Default: 3 for the host, 4 for the page
//   --raw <dir>   keeps every time of every play there, and a picture of the page
//
// End code 0: compared, and not slower than it may be. 1: slower, or this script broke. 2: the two cannot be compared.
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { createServer } from "node:http";
import { cpus, release, tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = resolve(HERE, "..");
const { values } = parseArgs({
  options: {
    ...{ against: { type: "string" }, out: { type: "string" }, only: { type: "string" } },
    ...{ runs: { type: "string", default: "5" }, plays: { type: "string" } },
    ...{ raw: { type: "string" } },
    // For the processes that this one starts: what to play, and where the builds are.
    ...{ play: { type: "string" }, built: { type: "string" } },
  },
});

/** Slower than this share is an error. The slow end is less steady, so there less than this says nothing. */
const LIMITS = { middle: 0.05, mean: 0.05, plain: 0.05, p95: 0.1 };
/** A spread over this is said: then a small difference means nothing. */
const STEADY = 0.02;
/** Physical cores for each of the two, and how many processors others may keep busy in that half of the machine when a play begins. */
const [CORES, BUSY] = [4, 2];
/** How many good plays there are in one run. A play of the page is short. */
const PLAYS = { step: 3, frame: 4 };
/** A play is good when it took at most this much longer than the quickest. After so many times what it needs, it gives up. */
const [NEAR, MOST] = [0.05, 5];
const SCREEN = { width: 1280, height: 800 };
/** A crossing in the middle of the default city, on a rainy evening: lamps, headlights, rain, traffic and people. */
const LOOK = {
  ...{ "view-x": 0, "view-y": 0, "view-height": 300, "day-length": 0, "time-of-day": 20 },
  ...{ weather: "rain" },
};
/** Frames before the clock runs: until the city lives and the code is warm. And those that are timed: ten seconds. */
const [WARM, TIMED] = [600, 600];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const sorted = (list) => [...list].sort((a, b) => a - b);
/** The value that so large a part of the list is below. */
const at = (list, part) => {
  const all = sorted(list);
  return all[Math.min(all.length - 1, Math.floor(all.length * part))];
};
const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;

// --- A process that plays, on its own cores ---

async function playStep(built) {
  const { playEvening } = await import(pathToFileURL(join(built, "step/speed-step.js")).href);
  return playEvening();
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
/** Serves a folder. With these two headers a page may read the clock in steps of 5 microseconds, and not of 100. */
async function serve(folder) {
  const server = createServer((ask, answer) => {
    const file = join(folder, new URL(ask.url, "http://page").pathname);
    if (!file.startsWith(folder) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      answer.writeHead(404).end();
      return;
    }
    answer.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
    });
    answer.end(fs.readFileSync(file));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return server;
}
async function playFrame(built) {
  const { chromium } = await import("playwright");
  const server = await serve(join(built, "page"));
  const browser = await chromium.launch({
    channel: "chromium",
    // The real graphics card, and no waiting for a screen: a frame begins as soon as the one before it is done.
    args: [
      ...["--use-angle=gl-egl", "--ignore-gpu-blocklist"],
      ...["--disable-gpu-vsync", "--disable-frame-rate-limit"],
    ],
  });
  try {
    const page = await browser.newPage({ viewport: SCREEN });
    const wrong = [];
    page.on("pageerror", (error) => wrong.push(String(error)));
    await page.addInitScript({ path: join(HERE, "speed-clock.js") });
    const { port } = server.address();
    await page.goto(`http://127.0.0.1:${port}/cli/speed.html?${new URLSearchParams(LOOK)}`);
    // No time passes for the game until the whole city is there.
    // Asked from here: inside the page the clock stands still, for who waits there too.
    for (let k = 0; !(await page.evaluate(() => Boolean(window.cityView?.city))); k++) {
      if (k > 200) throw new Error(`The city did not come. ${wrong[0] ?? ""}`);
      await sleep(100);
    }
    await page.evaluate(() => theClock.rest());
    await page.evaluate(() => theClock.run(60));
    await page.click(".cod-zoom button:text-is('Play')");
    await page.waitForSelector(".cod-play", { state: "attached" });
    await page.mouse.move(-1, -1);
    await page.evaluate((n) => theClock.run(n), WARM);
    const { script, whole } = await page.evaluate((n) => theClock.run(n), TIMED);
    const { work, card, isolated } = await page.evaluate(() => {
      const { cityView: view } = window;
      const gl = view.canvas.getContext("webgl2");
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const { living: _, ...stats } = view.stats;
      const { x, y } = view.play.hero;
      return {
        work: JSON.stringify({ ...stats, x, y }),
        card: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
        isolated: crossOriginIsolated,
      };
    });
    if (wrong.length > 0) throw new Error(`The page went wrong: ${wrong[0]}`);
    if (!isolated) throw new Error("The page has no precise clock");
    if (/swiftshader|llvmpipe/i.test(card)) throw new Error(`Not the graphics card: ${card}`);
    if (values.raw) await page.screenshot({ path: join(values.raw, "page.png") });
    return { lists: { script, whole }, work, card, browser: browser.version() };
  } finally {
    await browser.close();
    server.close();
  }
}

// --- The machine ---

const read = (file) => fs.readFileSync(file, "utf8").trim();
const tryRead = (file) => (fs.existsSync(file) ? read(file) : "unknown");
/** "0-7,16" as numbers. */
const listOf = (text) =>
  text.split(",").flatMap((part) => {
    const [from, to = from] = part.split("-").map(Number);
    return Array.from({ length: to - from + 1 }, (_, k) => from + k);
  });
const ticksOf = () =>
  new Map(
    [...read("/proc/stat").matchAll(/^cpu(\d+) (.+)$/gm)].map(([, n, line]) => {
      const all = line.split(" ").map(Number);
      const idle = all[3] + all[4];
      return [Number(n), { idle, all: all.slice(0, 8).reduce((sum, v) => sum + v, 0) }];
    }),
  );
/** How busy every processor is, from 0 to 1, over so long. */
async function busyFor(ms) {
  const was = ticksOf();
  await sleep(ms);
  const is = ticksOf();
  return new Map(
    [...is].map(([n, b]) => {
      const a = was.get(n);
      return [n, 1 - (b.idle - a.idle) / Math.max(1, b.all - a.all)];
    }),
  );
}
const CPU = "/sys/devices/system/cpu";
/**
 * The last half of the processor: each half has a cache of its own. The first one also has the desktop, and there everything takes 6%
 * longer and is less steady. So it is always the same half. `cores` are four in the middle of it, `all` is every thread.
 */
function halfOf() {
  const last = Math.max(...ticksOf().keys());
  const all = listOf(read(`${CPU}/cpu${last}/cache/index3/shared_cpu_list`));
  const isFirst = (n) => listOf(read(`${CPU}/cpu${n}/topology/thread_siblings_list`))[0] === n;
  return { cores: all.filter(isFirst).slice(2, 2 + CORES), all };
}
/** Waits until others leave that half alone. After five minutes it goes on: a play that was disturbed does not count. */
async function quiet({ all }, what) {
  const [begun, most] = [performance.now(), 300];
  for (let k = 0; ; k++) {
    const busy = await busyFor(1000);
    const load = all.reduce((sum, n) => sum + (busy.get(n) ?? 0), 0);
    if (load <= BUSY) return;
    const waited = Math.round((performance.now() - begun) / 1000);
    const why = `others keep ${load.toFixed(1)} of the processors ${all[0]} to ${all.at(-1)} busy`;
    if (waited >= most) {
      console.error(`The ${what} waited ${waited} seconds and plays anyway: ${why}`);
      return;
    }
    // About every half minute.
    if (k % 10 === 0) {
      console.error(
        `The ${what} waits until that is at most ${BUSY}, for ${waited} of ${most} seconds: ${why}`,
      );
    }
    await sleep(2000);
  }
}

// --- One measurement ---

async function build(folder) {
  const { build } = await import("vite");
  const shared = { root: GAME, configFile: false, logLevel: "error" };
  await build({
    ...shared,
    ssr: { noExternal: true },
    build: { ssr: "cli/speed-step.ts", outDir: join(folder, "step"), target: "node22" },
  });
  await build({
    ...shared,
    // As in a test build of the site: only there the page gives its view to scripts.
    define: {
      "process.env.NEXT_PUBLIC_TEST_TOOLS": '"1"',
      "process.env.NODE_ENV": '"production"',
    },
    worker: { format: "es" },
    build: {
      outDir: join(folder, "page"),
      rollupOptions: { input: join(HERE, "speed.html") },
    },
  });
}
/** The play that is going on. */
let playing = null;
/** Whoever stops this leaves nothing behind: not that play, its browser, or the builds. */
function cleansUp(built) {
  for (const [signal, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ]) {
    process.once(signal, () => {
      playing?.kill("SIGTERM");
      fs.rmSync(built, { recursive: true, force: true });
      process.exit(code);
    });
  }
}
async function playOnce(what, built, half) {
  await quiet(half, what);
  const args = ["--max-semi-space-size=64", fileURLToPath(import.meta.url), "--play", what];
  args.push("--built", built, ...(values.raw ? ["--raw", resolve(values.raw)] : []));
  const child = spawn("taskset", ["-c", half.cores.join(), process.execPath, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  playing = child;
  let text = "";
  child.stdout.on("data", (part) => {
    text += part;
  });
  const code = await new Promise((done, fail) => child.on("error", fail).on("close", done));
  playing = null;
  if (code !== 0) throw new Error(`Playing the ${what} stopped`);
  return JSON.parse(text);
}
const playsOf = (what) => Number(values.plays ?? PLAYS[what]);
/**
 * Plays the same until enough plays were left alone. Every play is the same work, so one that took clearly longer than the quickest was
 * disturbed: it is thrown away, and another one takes its place.
 */
async function playEnough(what, built, half, wanted) {
  const all = [];
  let stopped = 0;
  const pace = ({ lists }) => at(Object.values(lists)[0], 0.5);
  for (;;) {
    const quickest = Math.min(...all.map(pace));
    const good = all.filter((p) => pace(p) <= quickest * (1 + NEAR));
    if (good.length >= wanted) return { good: good.slice(0, wanted), thrown: all.length - wanted };
    if (all.length >= wanted * MOST) {
      throw new Error(
        `Too much else goes on here: only ${good.length} of ${all.length} plays of the ${what} are good`,
      );
    }
    let one;
    try {
      one = await playOnce(what, built, half);
    } catch (error) {
      // It happened once in about 150 plays that the browser did not open the page. That says nothing about the game, but three times does.
      if (++stopped >= 3) throw error;
      console.error(`${error.message}. Once more`);
      continue;
    }
    if (all[0] && all[0].work !== one.work) {
      throw new Error(`The ${what} is not the same work every time: ${all[0].work}, ${one.work}`);
    }
    if (values.raw) {
      fs.writeFileSync(join(values.raw, `${what}-${all.length}.json`), JSON.stringify(one));
    }
    all.push(one);
    console.error(`${what}, play ${all.length}: ${ms(pace(one))} ms`);
  }
}
/**
 * Step 200 is the same work in every play, so of each step the quickest one counts: what came in between in the others was not the game.
 * But when JavaScript cleans up, that is never at the same step twice, so there it does not show. So `plain` is the mean of one whole
 * play as it was, with all of that in it: that of the middle one of these plays.
 */
function numbersOf(plays) {
  const numbers = {};
  for (const [name, list] of Object.entries(plays[0].lists)) {
    const best = list.map((_, k) => Math.min(...plays.map((p) => p.lists[name][k])));
    const plain = at(
      plays.map((p) => mean(p.lists[name])),
      0.5,
    );
    numbers[name] = { middle: at(best, 0.5), p95: at(best, 0.95), mean: mean(best), plain };
  }
  return numbers;
}

// --- Tell ---

/** Which numbers come from which play. */
const FROM = { step: ["step", "sent", "guest", "heard"], frame: ["script", "whole"] };
const TITLES = {
  step: "One step of the host",
  sent: "One message that it makes",
  guest: "One step of a guest's page",
  heard: "One message that it takes in",
  script: "One frame, its script",
  whole: "One frame, until the next",
};
const git = (...args) => execFileSync("git", ["-C", GAME, ...args], { encoding: "utf8" }).trim();
const about = () => ({
  commit: git("rev-parse", "HEAD"),
  // New files count too: the game can use one that is not in git yet.
  changed: git("status", "--porcelain") !== "",
  at: new Date().toISOString(),
  node: process.version,
  processor: cpus()[0]?.model.trim(),
  kernel: release(),
  power: `${tryRead(`${CPU}/cpu0/cpufreq/scaling_governor`)}, ${tryRead(`${CPU}/cpu0/cpufreq/energy_performance_preference`)}`,
  screen: `${SCREEN.width}x${SCREEN.height}`,
});
const ms = (v) => v.toFixed(4);
const percent = (v) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

function table(result, old) {
  const rows = [["", "", "middle", "lowest", "highest", "spread", ...(old ? ["was", "now"] : [])]];
  const slower = [];
  for (const [name, all] of Object.entries(result.numbers)) {
    for (const [kind, runs] of Object.entries(all)) {
      const [low, mid, high] = [Math.min(...runs), at(runs, 0.5), Math.max(...runs)];
      const spread = (high - low) / mid;
      const row = [TITLES[name], kind, ms(mid), ms(low), ms(high), `${(spread * 100).toFixed(1)}%`];
      const was = old?.numbers[name]?.[kind];
      if (was) {
        const change = mid / at(was, 0.5) - 1;
        row.push(ms(at(was, 0.5)), percent(change));
        if (change > LIMITS[kind]) slower.push(`${TITLES[name]}, ${kind}: ${percent(change)}`);
      }
      if (spread > STEADY) row.push("not steady");
      rows.push(row);
    }
  }
  const wide = rows[0].map((_, k) => Math.max(...rows.map((r) => (r[k] ?? "").length)));
  const line = (row) => row.map((t, k) => (k < 2 ? t.padEnd(wide[k]) : t.padStart(wide[k] ?? 0)));
  return { text: rows.map((r) => line(r).join("  ")).join("\n"), slower };
}

/** Which two commits these are, and what makes that less certain. It does not stop anything. */
function whichTwo(result, old) {
  const of = ({ commit, at }) => `${commit} at ${at}`;
  const lines = [`Was ${of(old)}`, `Now ${of(result)}`];
  for (const [side, { changed }] of [
    ["Was", old],
    ["Now", result],
  ]) {
    if (changed) lines.push(`WARNING: "${side}" had changes that are in no commit`);
  }
  if (result.commit === old.commit) {
    lines.push(
      "WARNING: the same commit twice. This says how steady it is, and nothing about a change",
    );
  }
  return lines;
}
/** Why these two cannot be compared. Empty: they can. `wanted`: only what was measured now has to be on both sides. */
function whyNot(result, old, wanted) {
  const lines = [];
  const other = Object.keys(FROM).filter((what) => !wanted.includes(what));
  const left = new Set(other.flatMap((what) => FROM[what]));
  const kindsOf = ({ numbers }, name) => Object.keys(numbers[name] ?? {});
  for (const name of new Set([...Object.keys(result.numbers), ...Object.keys(old.numbers)])) {
    // Somebody asked for only the other half.
    if (left.has(name)) continue;
    const [is, was] = [kindsOf(result, name), kindsOf(old, name)];
    for (const kind of new Set([...is, ...was])) {
      if (is.includes(kind) && was.includes(kind)) continue;
      const side = is.includes(kind) ? "now" : "then";
      lines.push(`NOT COMPARED: ${TITLES[name] ?? name}, ${kind}. It is only there ${side}`);
    }
  }
  const same = ["node", "kernel", "power", "processor", "cores", "screen"];
  if (wanted.includes("frame")) same.push("browser", "card");
  for (const what of same) {
    if (result[what] === old[what]) continue;
    lines.push(`NOT THE SAME ${what}: it was ${old[what]}, and is ${result[what]}`);
  }
  for (const what of wanted) {
    const [is, was] = [result.plays[what], old.plays[what]];
    if (is !== was) lines.push(`NOT THE SAME plays of the ${what} in a run: ${was}, and now ${is}`);
    if (result.work[what] === old.work[what]) continue;
    lines.push(`NOT THE SAME WORK in the ${what}: the game does something else than it did`);
  }
  return lines;
}

async function main() {
  const runs = Number(values.runs);
  const wanted = values.only ? [values.only] : ["step", "frame"];
  if (wanted.some((what) => !(what in PLAYS))) throw new Error("--only step, or --only frame");
  const plays = Object.fromEntries(wanted.map((what) => [what, playsOf(what)]));
  if (![runs, ...Object.values(plays)].every((n) => Number.isInteger(n) && n > 0)) {
    throw new Error("--runs and --plays are whole numbers from 1");
  }
  const old = values.against && JSON.parse(fs.readFileSync(resolve(values.against), "utf8"));
  if (values.raw) fs.mkdirSync(values.raw, { recursive: true });
  const result = { ...about(), runs, plays, thrown: {}, work: {}, numbers: {} };
  const built = fs.mkdtempSync(join(tmpdir(), "speed-"));
  cleansUp(built);
  try {
    console.error("Building");
    await build(built);
    const half = halfOf();
    result.cores = half.cores.join();
    for (const what of wanted) {
      const count = plays[what];
      const { good, thrown } = await playEnough(what, built, half, runs * count);
      const [{ work, card, browser }] = good;
      result.work[what] = work;
      result.thrown[what] = thrown;
      if (card) Object.assign(result, { card, browser });
      // Plays that came after each other are in one run, so a slow quarter of an hour shows in the spread.
      const each = Array.from({ length: runs }, (_, k) =>
        numbersOf(good.slice(k * count, (k + 1) * count)),
      );
      for (const name of Object.keys(each[0])) {
        const all = (kind) => each.map((numbers) => Number(ms(numbers[name][kind])));
        const kinds = Object.keys(each[0][name]);
        result.numbers[name] = Object.fromEntries(kinds.map((kind) => [kind, all(kind)]));
      }
    }
  } finally {
    fs.rmSync(built, { recursive: true, force: true });
  }
  const { text, slower } = table(result, old);
  const count = (of) => wanted.map((what) => `${of[what]} of the ${what}`).join(", ");
  console.log(`\nMilliseconds, ${runs} runs. Plays in each: ${count(plays)}.`);
  console.log(`Plays that were disturbed and thrown away: ${count(result.thrown)}.\n\n${text}\n`);
  const not = old ? whyNot(result, old, wanted) : [];
  if (old) console.error([...whichTwo(result, old), ...not, ""].join("\n"));
  console.log(JSON.stringify(result));
  if (values.out) fs.writeFileSync(resolve(values.out), `${JSON.stringify(result, null, 2)}\n`);
  if (slower.length > 0) {
    console.error(`\nSLOWER THAN IT MAY BE:\n${slower.join("\n")}`);
    process.exitCode = 1;
  }
  // Then faster or slower says nothing either, so this one goes first.
  if (not.length > 0) {
    console.error(`\nTHESE TWO CANNOT BE COMPARED: ${not.length} reasons, see above`);
    process.exitCode = 2;
  }
}

if (values.play) {
  const own = await (values.play === "step" ? playStep : playFrame)(values.built);
  await new Promise((done) => process.stdout.write(JSON.stringify(own), done));
  process.exit(0);
} else await main();
