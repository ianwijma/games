// For the programs that play every scene in two checkouts and compare what is on the screen: `same-marks.mjs` and `same-screens.mjs`.
//
// Such a program starts itself once for each side with `--play <checkout>`. That process plays the scenes, and prints one line for each:
// `{ name, many, codes, failed }`, with a code for every picture and in `many` what was counted. With `--show <scene>@<picture>` it only
// prints that picture, as a list.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ROOT = resolve(import.meta.dirname, "../../..");
export const codeOf = (text) => createHash("sha1").update(text).digest("base64").slice(0, 10);

/** A page without a browser in this process: just enough for React. `load` gives a file of the game in that checkout. */
export async function opens(root) {
  const game = join(root, "games/crime-or-die");
  const need = createRequire(join(game, "package.json"));
  const { JSDOM } = need("jsdom");
  const { window } = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" });
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  for (const name of ["HTMLElement", "HTMLCanvasElement", "Element", "Node", "localStorage"]) {
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  }
  const { createServer } = await import(pathToFileURL(need.resolve("vite")).href);
  const server = await createServer({
    ...{ root: game, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const { act, createElement } = await import(pathToFileURL(need.resolve("react")).href);
  const { createRoot } = await import(pathToFileURL(need.resolve("react-dom/client")).href);
  const load = (file) => server.ssrLoadModule(`/src/${file}`);
  return { ...{ window, load, act, createElement, createRoot }, close: () => server.close() };
}

/**
 * Plays the scenes, and looks at every player so many steps after the last time. `sees(player, room, turn)` gives the picture as a list of
 * texts and numbers, and `counts` what to count of it. `ends` comes behind every scene.
 */
export async function playsAll({ load, every, show, names, sees, counts, ends }) {
  const { TestRoom } = await load("room/testroom.ts");
  const { ALL, play } = await load("scenes/all.ts");
  const [scene, at] = show?.split("@") ?? [];
  let [codes, step, many] = [[], 0, {}];
  const { run } = TestRoom.prototype;
  TestRoom.prototype.run = function (time, each) {
    run.call(this, time, () => {
      each?.();
      if (++step % every !== 0) return;
      for (const page of this.pages) {
        if (!page.world) continue;
        const picture = sees(page, this, codes.length);
        if (at !== undefined && codes.length === Number(at)) {
          console.log(JSON.stringify([`step ${step}, ${page.id}`, picture]));
        }
        for (const [what, n] of Object.entries(counts(picture))) many[what] = (many[what] ?? 0) + n;
        codes.push(codeOf(JSON.stringify([page.id, picture])));
      }
    });
  };
  const wanted = ALL.filter(({ name }) =>
    scene ? name === scene : names.length === 0 || names.some((p) => name.startsWith(p)),
  );
  for (const one of wanted) {
    // As in scenes/play.mjs: without a pause every town stays in memory.
    await new Promise((done) => setImmediate(done));
    [codes, step, many] = [[], 0, {}];
    const film = play(one);
    ends();
    if (!scene) {
      console.log(JSON.stringify({ name: one.name, many, codes, failed: film.failed ?? null }));
    }
  }
}

// --- Both sides ---

function side(program, root, ...more) {
  const node = ["--max-semi-space-size=64", "--max-old-space-size=5000"];
  const args = [...node, program, "--play", root, ...more];
  const ran = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 29 });
  if (ran.status !== 0) throw new Error(`${root} did not play: ${ran.stderr}`.slice(0, 3000));
  return ran.stdout
    .split("\n")
    .filter((line) => /^[[{]/.test(line))
    .map((line) => JSON.parse(line));
}
/** The first place where two of these are not the same, and what stands there. Of two long texts only what is round it. */
function firstOther(a, b, path = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (typeof a === "string" && typeof b === "string") {
    let k = 0;
    while (a[k] === b[k]) k++;
    const round = (text) => text.slice(Math.max(0, k - 120), k + 200);
    return { path, was: round(a), is: round(b) };
  }
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return { path, was: a, is: b };
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = firstOther(a[key], b[key], `${path}/${key}`);
    if (found) return found;
  }
  return { path, was: a, is: b };
}

/** Plays both, and says what is not the same. `tells`: the words for what was counted, when all of it is the same. */
export function compares({ program, base, names, tells }) {
  if (!base) throw new Error("Which checkout is the base?");
  const roots = [resolve(base), ROOT];
  const [was, is] = roots.map((root) => side(program, root, ...names));
  if (was.length === 0 || was.length !== is.length) {
    throw new Error(`${was.length} scenes on the base, and ${is.length} here`);
  }
  let [others, half] = [0, 0];
  const all = {};
  for (const [k, own] of is.entries()) {
    const old = was[k];
    if (old.name !== own.name) throw new Error(`${old.name} is ${own.name} here`);
    // Then this program gets in the way of the scene. What came before that is still compared, and so are all others.
    if (old.failed || own.failed) {
      const stops = (one) => (one.failed ? `stops: ${one.failed}` : "plays on");
      console.log(
        `${own.name}, picture ${own.codes.length}: it ${stops(own)}. The base ${stops(old)}`,
      );
      if (old.failed === own.failed) half++;
    }
    for (const [what, n] of Object.entries(own.many)) all[what] = (all[what] ?? 0) + n;
    const at = own.codes.findIndex((code, n) => code !== old.codes[n]);
    const alike = own.codes.length === old.codes.length && own.failed === old.failed;
    if (at < 0 && alike) continue;
    others++;
    if (at < 0) {
      console.log(`NOT THE SAME: ${own.name}, one of the two stops before the other`);
      continue;
    }
    console.log(`NOT THE SAME: ${own.name}, picture ${at}`);
    const [[a], [b]] = roots.map((root) => side(program, root, "--show", `${own.name}@${at}`));
    console.log(`  ${JSON.stringify(firstOther(a, b))}`.slice(0, 2000));
  }
  console.log(
    others > 0 ? `${others} of ${is.length} scenes are not the same` : tells(all, is.length),
  );
  if (half > 0) console.log(`But ${half} of them only as far as they played`);
  if (others > 0 || half > 0) process.exitCode = 1;
}
