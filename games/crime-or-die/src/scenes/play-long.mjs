// Plays the long evening and the bots, and compares them with another commit: what is too long for a pull request (see long.md).
//
//   node src/scenes/play-long.mjs                    plays them, and looks whether everything is as it always is
//   node src/scenes/play-long.mjs bots/3             only names that begin with this
//   node src/scenes/play-long.mjs --twice            and again, from the last to the first and without the rules: it has to be the same
//   node src/scenes/play-long.mjs --against HEAD^1   compares with that commit. It gets an install of its own
//   node src/scenes/play-long.mjs --kept <folder>    compares with the last commit that was fine, and keeps this one there when it is
//   node src/scenes/play-long.mjs --short road       the short scenes with the rules of always.ts. Without a word: all of them
//
//   --base <folder>   where the other commit is checked out. Not given: a new folder that is thrown away
//   --accept          with --kept: what differs from the last one is meant, so keep this commit. A scene that stops or a new break of a
//                     rule stays red
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { DOOR, keepsDoor } from "./doorfiles.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const GAME = "games/crime-or-die";
const SCENES = `${GAME}/src/scenes`;
/** A machine of GitHub has two real cores, and each process needs about 3 GB. The scenes are dealt out by about how many seconds they take. */
const PARTS = 2;
const [COSTS, BOTS] = [{ evening: 110 }, 16];

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ...{ against: { type: "string" }, base: { type: "string" }, kept: { type: "string" } },
    ...{ accept: { type: "boolean", default: false }, twice: { type: "boolean", default: false } },
    short: { type: "boolean", default: false },
    // For the processes that this one starts: which scenes, where to write what came out, until which fingerprint, and whether nobody
    // looks at the rules.
    ...{ play: { type: "string" }, out: { type: "string" }, asks: { type: "string" } },
    plain: { type: "boolean", default: false },
  },
});

// --- A process that plays ---

async function loads(file) {
  const { createServer } = await import("vite");
  const server = await createServer({
    root: resolve(HERE, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  return { server, module: await server.ssrLoadModule(`/src/scenes/${file}`) };
}
async function playsThese(names, out, options) {
  const { server, module } = await loads("long.ts");
  const reels = [];
  for (const name of names) {
    const scene = module.LONGS.find((s) => s.name === name);
    const begun = performance.now();
    const reel = await module.playLong(scene, options);
    const took = ((performance.now() - begun) / 1000).toFixed(1);
    const seconds = Math.round((reel.marks.at(-1)?.[0] ?? 0) / 60);
    console.log(`${name.padEnd(16)} ${seconds} seconds of the game in ${took}`);
    reels.push(reel);
  }
  await server.close();
  // The very last thing: a process that did not come to its end wrote nothing.
  fs.writeFileSync(out, JSON.stringify(reels));
}

// --- The processes of one side ---

/** Plays these scenes in fresh processes. Throws when one of them did not come to a good end. */
async function plays(label, root, names, { reverse = false, plain = false, asks } = {}) {
  const parts = Array.from({ length: asks === undefined ? PARTS : 1 }, () => ({
    names: [],
    cost: 0,
  }));
  for (const name of names) {
    const [least] = [...parts].sort((a, b) => a.cost - b.cost);
    least.names.push(name);
    least.cost += COSTS[name] ?? BOTS;
  }
  const folder = fs.mkdtempSync(join(tmpdir(), "long-"));
  try {
    const all = await Promise.all(
      parts.map(async (part, k) => {
        if (part.names.length === 0) return [];
        const out = join(folder, `${k}.json`);
        const own = reverse ? part.names.toReversed() : part.names;
        const args = [
          "--max-semi-space-size=64",
          "src/scenes/play-long.mjs",
          "--play",
          own.join(","),
        ];
        if (asks !== undefined) args.push("--asks", String(asks));
        if (plain) args.push("--plain");
        const child = spawn(process.execPath, [...args, "--out", out], {
          cwd: join(root, GAME),
          stdio: ["ignore", "pipe", "inherit"],
        });
        child.stdout.on("data", (text) => process.stdout.write(`${label} | ${text}`));
        const code = await new Promise((done, fail) => child.on("error", fail).on("close", done));
        if (code !== 0)
          throw new Error(`BROKEN: a process of ${label} stopped. Its last lines say why.`);
        return JSON.parse(fs.readFileSync(out, "utf8"));
      }),
    );
    return names.map((name) => all.flat().find((r) => r.scene === name));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// --- The other commit ---

const git = (...args) =>
  execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", maxBuffer: 1e8 }).trim();

/** Undefined: there is none. For a new branch GitHub says that the push before was `000…`. */
function commitOf(name) {
  try {
    return execFileSync("git", ["-C", ROOT, "rev-parse", "-q", "--verify", `${name}^{commit}`], {
      encoding: "utf8",
    }).trim();
  } catch {
    return undefined;
  }
}
/** What the numbers follow from, besides the game itself. The door is not in it: every side has its own. */
function madeOf() {
  const files = fs
    .readdirSync(HERE, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !/\.md$|\.test\.ts$/.test(f.name))
    .map((f) => relative(HERE, join(f.parentPath, f.name)))
    .filter((f) => !DOOR.includes(f))
    .sort();
  const hash = createHash("sha256");
  for (const f of files) hash.update(`${f}\0`).update(fs.readFileSync(join(HERE, f)));
  return { scenes: hash.digest("hex").slice(0, 16), node: process.version, arch: process.arch };
}
/** What was kept of the last commit that was fine. Undefined: nothing, or it cannot be read. */
function readKept(file) {
  try {
    const { commit, made, reels } = JSON.parse(fs.readFileSync(file, "utf8"));
    const isReel = (r) => typeof r?.scene === "string" && Array.isArray(r.marks);
    const isWhole = /^[0-9a-f]{40}$/.test(commit) && Array.isArray(reels) && reels.every(isReel);
    return isWhole ? { commit, made, reels } : undefined;
  } catch {
    return undefined;
  }
}
/** What came in after that commit: when runs in between were skipped it is more than one, and any of them can be to blame. */
function mergesSince(commit) {
  try {
    const all = git("log", "--first-parent", "--format=%h %s", `${commit}..HEAD`);
    return all ? ["What came in since then:", ...all.split("\n").map((line) => `  ${line}`)] : [];
  } catch {
    return [`What came in since ${commit.slice(0, 8)} is not known: this checkout has no history.`];
  }
}
/** A checkout of that commit, with the scenes of this one behind its own door. Only made when something asks for it. */
function otherSide(commit) {
  let ready;
  const make = () => {
    const folder = values.base
      ? resolve(values.base)
      : join(fs.mkdtempSync(join(tmpdir(), "long-base-")), "base");
    // Its folder with scenes is replaced.
    if (folder === ROOT) throw new Error("The other commit has to be another checkout");
    try {
      git("cat-file", "-e", `${commit}^{commit}`);
    } catch {
      git("fetch", "-q", "--depth=1", "origin", commit);
    }
    if (!fs.existsSync(folder)) git("worktree", "add", "-q", "--detach", folder, commit);
    const at = (...args) => execFileSync("git", ["-C", folder, ...args], { encoding: "utf8" });
    if (at("rev-parse", "HEAD").trim() !== commit) throw new Error(`${folder} is another commit`);
    console.log(`Getting ${commit.slice(0, 8)} ready`);
    if (!fs.existsSync(join(folder, "node_modules"))) {
      execFileSync("npm", ["ci", "--no-audit", "--no-fund", "--loglevel=error"], {
        cwd: folder,
        stdio: ["ignore", "ignore", "inherit"],
      });
    }
    const scenes = join(folder, SCENES);
    fs.rmSync(scenes, { recursive: true, force: true });
    fs.cpSync(HERE, scenes, { recursive: true });
    keepsDoor(scenes, (file) => {
      const path = `${SCENES}/${file}`;
      const has = at("ls-tree", "--name-only", "HEAD", "--", path).trim() !== "";
      return has ? at("show", `HEAD:${path}`) : undefined;
    });
    return folder;
  };
  return {
    get root() {
      ready ??= make();
      return ready;
    },
    /** Only what this made itself. */
    ends() {
      if (!ready || values.base) return;
      git("worktree", "remove", "--force", ready);
      fs.rmSync(dirname(ready), { recursive: true, force: true });
    },
  };
}

// --- Compare ---

/** The first fingerprint that is not the same. Below zero: all of them are. */
const firstOther = (was, is) => {
  const k = is.marks.findIndex((mark, n) => !isDeepStrictEqual(mark, was.marks[n]));
  return k < 0 && was.marks.length > is.marks.length ? is.marks.length : k;
};
/**
 * What there is to say about one scene. The words are those of the lock on a pull request. Until fingerprint `k` both sides are the same,
 * so what differs in that one is where it began. Both play until there once more, and give it in full.
 */
async function verdictOf(kit, was, is, roots) {
  const { scene } = is;
  if (is.failed !== undefined) return { scene, says: "broken", side: "head", why: is.failed };
  if (!was) return { scene, says: "missing", side: "base" };
  if (was.lacks !== undefined) return { scene, says: "new", lacks: was.lacks };
  if (was.failed !== undefined) return { scene, says: "broken", side: "base", why: was.failed };
  const k = firstOther(was, is);
  if (k < 0) return { scene, says: "same", prints: is.marks.length };
  const second = (is.marks[k] ?? was.marks[k])[0] / 60;
  const prints = [];
  for (const [label, root, reel] of [
    ["base", roots.base(), was],
    ["head", roots.head, is],
  ]) {
    const [again] = await plays(`${label} until there`, root, [scene], { asks: k });
    // Alone in its process, and without the rules, it plays something else.
    if (!isDeepStrictEqual(again.marks, reel.marks.slice(0, k + 1))) {
      return { scene, says: "depends", second, side: label };
    }
    prints.push(again.print);
  }
  const [first, ...more] = kit.fieldsOf(...prints);
  return { scene, says: "differs", second, first: first ?? { field: "?" }, more: more.length };
}
function tellOf(kit, v) {
  if (v.says !== "depends") return kit.tell(v);
  const why = `Played alone and without the rules, the ${v.side} is not the same as before.`;
  const what =
    "DEPENDS ON THE SCENES BEFORE IT, on chance, or on a rule of always.ts that changes something";
  return `${v.scene}: ${what}, before second ${v.second}. ${why}`;
}
const isFine = ({ says }) => says === "same" || says === "new";

/** What broke that is always so. What is known has an issue, and is no reason to stop. */
function tellBreaks(reels) {
  const lines = { fresh: [], known: [] };
  for (const { scene, breaks } of reels) {
    const text = ({ rule, where, is, second, times }) => {
      const often = times > 1 ? `, in ${times} fingerprints` : "";
      return `${scene}: NOT "${rule}" after ${+second.toFixed(2)} seconds. ${where}: ${is}${often}`;
    };
    lines.fresh.push(...breaks.filter((b) => b.issue === undefined).map(text));
    // One line for every issue: the same bug can be in many places.
    for (const issue of new Set(breaks.flatMap((b) => b.issue ?? []))) {
      const [first, ...more] = breaks.filter((b) => b.issue === issue);
      const places = more.length > 0 ? `, and in ${more.length} more places` : "";
      lines.known.push(`${text(first)}${places} (known: #${issue})`);
    }
  }
  return lines;
}

// --- Tell ---

const { GITHUB_ACTIONS, GITHUB_STEP_SUMMARY } = process.env;
/** `warns` and `notices`: what is no reason to stop, but should not only be in the log. */
function ends(title, wrong, others, { warns = [], notices = [] } = {}) {
  console.log(`\n${[title, ...wrong, ...others].join("\n")}`);
  if (GITHUB_ACTIONS) {
    const clean = (t) => t.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
    const note = (kind, text) => console.log(`::${kind} title=The long evening::${clean(text)}`);
    for (const text of wrong) note("error", text);
    for (const text of warns) note("warning", text);
    for (const text of notices) note("notice", text);
  }
  if (GITHUB_STEP_SUMMARY) {
    const block = [...wrong, ...others];
    const own = block.length > 0 ? ["````", ...block, "````"] : [];
    fs.appendFileSync(GITHUB_STEP_SUMMARY, [`### ${title}`, "", ...own, ""].join("\n"));
  }
  process.exitCode = wrong.length > 0 ? 1 : 0;
}

/** The short scenes, with the rules that always hold. In one process: this is for who writes a scene. */
async function playsShort(words) {
  const { server, module } = await loads("long.ts");
  const { ALL, play } = await server.ssrLoadModule("/src/scenes/all.ts");
  const { guarded } = await server.ssrLoadModule("/src/scenes/always.ts");
  const reels = [];
  for (const scene of ALL.filter(
    (s) => words.length === 0 || words.some((w) => s.name.startsWith(w)),
  )) {
    await new Promise((done) => setImmediate(done));
    const count = module.counter();
    const { failed } = play(guarded(scene, count.add));
    console.log(`${scene.name}${failed === undefined ? "" : `  STOPPED. ${failed}`}`);
    reels.push({ scene: scene.name, breaks: count.all(), failed });
  }
  await server.close();
  const { fresh, known } = tellBreaks(reels);
  const stopped = reels.filter((r) => r.failed !== undefined).map((r) => `${r.scene}: BROKEN`);
  const wrong = [...stopped, ...fresh];
  ends(
    wrong.length > 0 ? "Not as it always is" : `As it always is: ${reels.length} scenes`,
    wrong,
    known,
  );
}

async function main() {
  const { server, module } = await loads("long.ts");
  const names = module.LONGS.map((s) => s.name).filter(
    (name) => positionals.length === 0 || positionals.some((word) => name.startsWith(word)),
  );
  const kit = await server.ssrLoadModule("/src/scenes/compare.ts");
  await server.close();
  if (names.length === 0) throw new Error("No long scene like that");
  if (values.kept && positionals.length > 0) throw new Error("--kept is for all of them");
  // That plays this commit twice, and no other one. So it says nothing about another commit, and is nothing to keep.
  if (values.twice && (values.kept || values.against))
    throw new Error("--twice compares this commit with itself: not with --against or --kept");
  // Without this it only plays this commit, and ends green.
  if (values.base && !values.against && !values.kept)
    throw new Error("--base says where the other commit is. Which one it is: --against <commit>");

  const [commit, made] = [git("rev-parse", "HEAD"), madeOf()];
  const file = values.kept && join(resolve(values.kept), "long.json");
  const kept = file && readKept(file);
  const against = kept ? kept.commit : values.against && commitOf(values.against);
  // Otherwise this ends green, and is kept as something to compare with, while nobody compared it with anything.
  const isItself = against === commit && !kept && git("diff", "--name-only", "HEAD") === "";
  const why =
    (isItself && "that is this commit itself") ||
    (values.against && !against && `there is no commit ${values.against}`) ||
    (file && !against && "nothing was kept, and no commit is known to be fine (--against)");
  if (why && !values.accept) {
    return ends("NOT COMPARED", [`There is nothing to compare with: ${why}.`], []);
  }
  // Also for who accepts it: they have to see what.
  const other = against && !isItself ? otherSide(against) : undefined;
  const instead = other ? `Compared with ${against} instead.` : "Compared with nothing.";
  if (file && !kept) console.log(`Nothing was kept of the last commit that was fine. ${instead}`);

  const reels = await plays("head", ROOT, names);
  const { fresh, known } = tellBreaks(reels);
  const verdicts = [];
  try {
    if (values.twice) {
      // Without the rules: when looking at those changes the play, this one is not the same.
      const again = await plays("again", ROOT, names, { reverse: true, plain: true });
      const roots = { head: ROOT, base: () => ROOT };
      for (const [k, is] of again.entries())
        verdicts.push(await verdictOf(kit, reels[k], is, roots));
    } else if (other) {
      const isKept = kept && isDeepStrictEqual(kept.made, made);
      if (kept) console.log(`The last commit that was fine: ${against.slice(0, 8)}`);
      const base = isKept ? kept.reels : await plays("base", other.root, names);
      const roots = { head: ROOT, base: () => other.root };
      for (const is of reels) {
        const was = base.find((r) => r.scene === is.scene);
        verdicts.push(await verdictOf(kit, was, is, roots));
      }
    } else {
      for (const { scene, failed: why } of reels) {
        if (why !== undefined) verdicts.push({ scene, says: "broken", side: "head", why });
      }
    }
  } finally {
    other?.ends();
  }
  const told = (all) => all.map((v) => tellOf(kit, v));
  // Otherwise nobody hears that it is not compared any more.
  const gone = (kept?.reels ?? [])
    .filter((r) => !names.includes(r.scene))
    .map(
      (r) => `${r.scene}: REMOVED. ${kept.commit.slice(0, 8)} has it, and this commit does not.`,
    );
  // A scene that stops here is no difference, so nobody can accept that.
  const stops = (v) => v.says === "broken" && v.side === "head";
  // One new scene is a warning. When all of them are, nobody compared anything, and that is not "the same".
  const nothing =
    verdicts.length > 0 && verdicts.every((v) => v.says === "new")
      ? ["NOT COMPARED: the other commit can play none of these scenes, its door lacks something."]
      : [];
  const differs = [...nothing, ...told(verdicts.filter((v) => !isFine(v) && !stops(v))), ...gone];
  const wrong = [...told(verdicts.filter(stops)), ...(values.accept ? [] : differs), ...fresh];
  const accepted = values.accept ? differs : [];
  const since = other && wrong.length + accepted.length > 0 ? mergesSince(against) : [];
  const others = [...accepted, ...since, ...told(verdicts.filter(isFine)), ...known];
  const than = values.twice ? "twice" : other ? `as in ${against.slice(0, 8)}` : "";
  const news = told(verdicts.filter((v) => v.says === "new"));
  const open = news.length > 0 ? `. New, so NOT compared: ${news.length}` : "";
  let title = `Played: ${names.length} long scenes`;
  if (than) title = `The same ${than}: ${names.length - news.length} long scenes${open}`;
  if (accepted.length > 0) title = `Accepted, and NOT the same ${than}: ${accepted.length} things`;
  if (wrong.length > 0) title = `Not right: ${wrong.length} things`;
  const lost =
    file && !kept ? [`Nothing was kept of the last commit that was fine. ${instead}`] : [];
  // Whatever came in while this waited is in there too, so nobody accepts that unseen.
  const notices = accepted.length > 0 ? [[title, ...accepted, ...since].join("\n")] : [];
  ends(title, wrong, others, { warns: [...lost, ...news], notices });
  // Only what is fine is something to compare with. After the lead undid a merge it has to be the same as before that.
  if (file && wrong.length === 0) {
    fs.mkdirSync(dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ commit, made, reels }));
  }
}

if (values.play) {
  const asks = values.asks === undefined ? {} : { asks: Number(values.asks) };
  await playsThese(values.play.split(","), values.out, { ...asks, looks: !values.plain });
  process.exit(0);
} else if (values.short) {
  await playsShort(positionals);
  process.exit();
} else {
  await main();
  process.exit();
}
