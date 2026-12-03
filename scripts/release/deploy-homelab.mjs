// Release workflow, `deploy` job (per-version relays, deploy/README.md): adds the relay for a new
// stable version to the homelab checkout, moves the `live` pointer in the relay-live ConfigMap,
// and removes the relays whose drain time has passed. It edits files only; the workflow commits.
//
//   node scripts/release/deploy-homelab.mjs --homelab <checkout> --version 0.2.4 \
//     --games boxed-in,ohno [--now 2026-12-03T20:40:00Z] [--drain-minutes 60] [--template <file>]
//     [--allow-downgrade]
//
// A version lower than the live one is refused unless --allow-downgrade is given.
//
// Prints a markdown summary on stdout. Idempotent: running it again for the live version changes
// nothing (the drain deadlines are not pushed forward). No dependencies. Tested in
// deploy-homelab.test.mjs.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const PRODUCTION_DIR = "kubernetes/apps/games/production";
export const LIVE_FILE = "relay-live.yaml";
export const RELAYS_DIR = "relays";
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const GAMES_PATTERN = /^[a-z0-9-]+(,[a-z0-9-]+)*$/;
const RELAY_FILE_PATTERN = /^relay-(\d+-\d+-\d+)\.yaml$/;

/** `0.2.4` becomes `0-2-4`: the name part of the relay's objects and file. */
export function slug(version) {
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`Not a stable version (X.Y.Z): '${version}'`);
  }
  return version.replaceAll(".", "-");
}

/** `0-2-4` becomes `0.2.4`. */
export function versionOfSlug(s) {
  return s.replaceAll("-", ".");
}

/** Fills the `__NAME__` placeholders. Fails on a missing value or a placeholder left over. */
export function render(template, vars) {
  const out = template.replace(/__([A-Z]+)__/g, (_, name) => {
    if (!(name in vars)) throw new Error(`The template uses __${name}__ but no value was given`);
    return vars[name];
  });
  return out;
}

/** The values for the relay template. */
export function templateVars(version, games) {
  if (!GAMES_PATTERN.test(games)) throw new Error(`Not a list of game ids: '${games}'`);
  return { VERSION: version, SLUG: slug(version), GAMES: games };
}

function iso(date) {
  return `${date.toISOString().slice(0, 19)}Z`;
}

function time(value, version) {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`draining.${version} is not a time: '${value}'`);
  return ms;
}

/** Compares two stable versions (X.Y.Z): negative, 0 or positive. Anything else throws. */
export function compareStable(a, b) {
  const parts = (v) => {
    if (!VERSION_PATTERN.test(v)) throw new Error(`Not a stable version (X.Y.Z): '${v}'`);
    return v.split(".").map(Number);
  };
  const [pa, pb] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

/**
 * The new `{ live, draining }`. The previous live version starts draining for `minutes` from now;
 * draining entries stay while their time is in the future. When `version` is already live nothing
 * changes, so a re-run never moves a deadline. A `version` lower than the live one is refused
 * (re-running the Deploy job of an old release must not make it live again) unless
 * `allowDowngrade` is set.
 */
export function nextLive(current, version, now, minutes = 60, { allowDowngrade = false } = {}) {
  const live = current?.live ?? null;
  const draining = current?.draining ?? {};
  if (live === version) return { live, draining: { ...draining } };
  if (live && !allowDowngrade && compareStable(live, version) > 0) {
    throw new Error(
      `Production already has ${live} live, which is newer than ${version}. Deploying ${version} ` +
        `would make it live again and start draining ${live}. Pass --allow-downgrade only to go ` +
        `back on purpose (deploy/README.md, "Rolling back").`,
    );
  }
  const next = {};
  for (const [v, until] of Object.entries(draining)) {
    if (v !== version && time(until, v) > now.getTime()) next[v] = until;
  }
  if (live) next[live] = iso(new Date(now.getTime() + minutes * 60_000));
  return { live: version, draining: next };
}

/**
 * Which relay files to write and delete. `existing` are the file names in relays/. Files that do
 * not look like relay-X-Y-Z.yaml are left alone.
 */
export function planFiles(existing, live) {
  const keep = new Set([live.live, ...Object.keys(live.draining)].filter(Boolean).map(slug));
  const remove = [];
  for (const file of existing) {
    const match = RELAY_FILE_PATTERN.exec(file);
    if (match && !keep.has(match[1])) remove.push(file);
  }
  return { write: [...keep].sort().map((s) => `relay-${s}.yaml`), remove: remove.sort() };
}

const LIVE_KEY = /^(\s*)live\.json:\s*\|[-+]?\s*$/;

/** The `live.json` of the ConfigMap file as an object. A missing `live` reads as null. */
export function parseLiveFile(text) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => LIVE_KEY.test(line));
  if (start < 0) throw new Error("relay-live.yaml has no `live.json: |` block");
  const keyIndent = LIVE_KEY.exec(lines[start])[1].length;
  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    const indent = lines[i].length - lines[i].trimStart().length;
    if (lines[i].trim() !== "" && indent <= keyIndent) break;
    body.push(lines[i]);
  }
  const data = JSON.parse(body.join("\n").trim() || "{}");
  const draining = data.draining ?? {};
  if (typeof draining !== "object" || Array.isArray(draining)) {
    throw new Error("live.json: `draining` must be an object");
  }
  return { live: data.live ?? null, draining };
}

/** The ConfigMap file with its `live.json` block replaced; the rest of the file is kept. */
export function writeLiveFile(text, live) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => LIVE_KEY.test(line));
  if (start < 0) throw new Error("relay-live.yaml has no `live.json: |` block");
  const keyIndent = LIVE_KEY.exec(lines[start])[1].length;
  let end = start + 1;
  while (end < lines.length) {
    const indent = lines[end].length - lines[end].trimStart().length;
    if (lines[end].trim() !== "" && indent <= keyIndent) break;
    end++;
  }
  // Keep blank lines that trail the block (they separate it from what follows).
  while (end > start + 1 && lines[end - 1].trim() === "") end--;
  const pad = " ".repeat(keyIndent + 2);
  const json = JSON.stringify({ live: live.live, draining: live.draining }, null, 2).split("\n");
  lines.splice(start + 1, end - start - 1, ...json.map((line) => pad + line));
  return lines.join("\n");
}

const RESOURCES_KEY = /^resources:\s*(#.*)?$/;
const ITEM = /^\s*-(\s|$)/;
const ITEM_NAME = /^\s*-\s+(?:"([^"]*)"|'([^']*)'|([^\s#"'][^#]*?))\s*(#.*)?$/;

/**
 * The kustomization with the `resources` list edited: `relay-live.yaml` is there, the relay files in
 * `add` are there, the ones in `remove` are gone. Other lines and comments stay as they are. Items
 * may be quoted; blank lines and comments inside the list, a missing final newline and CRLF line
 * ends are kept. Throws when there is no `resources:` block list (an inline `[a, b]` list counts as
 * none) rather than appending blindly.
 */
export function editResources(text, { add = [], remove = [] }) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => RESOURCES_KEY.test(line));
  if (start < 0) {
    throw new Error(
      "kustomization.yaml has no `resources:` block list (a line `resources:` followed by `- item` " +
        "lines); an inline `resources: [..]` list is not supported",
    );
  }
  let end = start + 1;
  while (
    end < lines.length &&
    (lines[end].trim() === "" || /^\s*#/.test(lines[end]) || ITEM.test(lines[end]))
  )
    end++;
  while (end > start + 1 && !ITEM.test(lines[end - 1])) end--; // trailing blanks and comments are not ours
  const items = lines.slice(start + 1, end);
  const indent = (/^(\s*)-/.exec(items.find((line) => ITEM.test(line)) ?? "") ?? [null, "  "])[1];
  const name = (line) => {
    const m = ITEM_NAME.exec(line);
    return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
  };
  const dropped = new Set(remove);
  const kept = items.filter((line) => !dropped.has(name(line)));
  const present = new Set(kept.map(name));
  const wanted = [LIVE_FILE, ...add].filter((entry) => !present.has(entry));
  // New entries go after the last relay entry, else at the end of the list.
  let at = kept.length;
  for (let i = kept.length - 1; i >= 0; i--) {
    if ((name(kept[i]) ?? "").startsWith(`${RELAYS_DIR}/`)) {
      at = i + 1;
      break;
    }
  }
  const fresh = [];
  for (const entry of wanted) fresh.push(`${indent}- ${entry}`);
  kept.splice(at, 0, ...fresh);
  lines.splice(start + 1, end - start - 1, ...kept);
  return lines.join(eol);
}

/**
 * The pointer must move after the new relay and the site (Argo CD sync wave 1). A relay-live.yaml
 * with another wave would drain the old relay before the new site is up.
 */
export function assertLiveWave(text) {
  if (!/^\s*argocd\.argoproj\.io\/sync-wave:\s*["']?1["']?\s*(#.*)?$/m.test(text)) {
    throw new Error(
      `${LIVE_FILE} needs the annotation argocd.argoproj.io/sync-wave: "1" (the pointer moves after ` +
        "the new relay and the site; deploy/README.md, migration).",
    );
  }
}

/** Kustomize's `images` would retag every relay to one version, so games-relay must not be there. */
export function assertNoRelayImageOverride(kustomization) {
  if (/^\s*-?\s*name:\s*["']?ghcr\.io\/ianwijma\/games-relay["']?\s*$/m.test(kustomization)) {
    throw new Error(
      "kustomization.yaml still has an `images` entry for ghcr.io/ianwijma/games-relay: it would " +
        "retag every per-version relay. Remove it (deploy/README.md, migration).",
    );
  }
}

/**
 * Does the work in the homelab checkout. Returns what changed:
 * { added, live, draining, pruned, unchanged }.
 */
export function deploy({
  homelab,
  version,
  games,
  now,
  minutes = 60,
  template,
  allowDowngrade = false,
}) {
  const production = path.join(homelab, PRODUCTION_DIR);
  const liveFile = path.join(production, LIVE_FILE);
  if (!existsSync(liveFile))
    throw new Error(`${liveFile} does not exist: not the per-version layout`);
  const kustFile = path.join(production, "kustomization.yaml");
  const kustomization = readFileSync(kustFile, "utf8");
  assertNoRelayImageOverride(kustomization);

  const liveText = readFileSync(liveFile, "utf8");
  assertLiveWave(liveText);
  const before = parseLiveFile(liveText);
  const after = nextLive(before, version, now, minutes, { allowDowngrade });
  const relaysDir = path.join(production, RELAYS_DIR);
  mkdirSync(relaysDir, { recursive: true });
  const existing = readdirSync(relaysDir);
  const plan = planFiles(existing, after);

  const file = `relay-${slug(version)}.yaml`;
  const rendered = render(readFileSync(template, "utf8"), templateVars(version, games));
  const target = path.join(relaysDir, file);
  const isNew = !existsSync(target);
  const changedRelay = isNew || readFileSync(target, "utf8") !== rendered;
  if (changedRelay) writeFileSync(target, rendered);

  const liveChanged = JSON.stringify(before) !== JSON.stringify(after);
  if (liveChanged) writeFileSync(liveFile, writeLiveFile(liveText, after));

  for (const old of plan.remove) rmSync(path.join(relaysDir, old));
  const edited = editResources(kustomization, {
    // Only files that exist: a listed draining version without a file must not break kustomize.
    add: plan.write
      .filter((f) => existsSync(path.join(relaysDir, f)))
      .map((f) => `${RELAYS_DIR}/${f}`),
    remove: plan.remove.map((f) => `${RELAYS_DIR}/${f}`),
  });
  if (edited !== kustomization) writeFileSync(kustFile, edited);

  return {
    added: isNew ? version : null,
    rewritten: !isNew && changedRelay,
    live: after.live,
    draining: after.draining,
    pruned: plan.remove.map((f) => versionOfSlug(RELAY_FILE_PATTERN.exec(f)[1])),
    unchanged:
      !changedRelay && !liveChanged && edited === kustomization && plan.remove.length === 0,
  };
}

/** The markdown summary for the job summary. */
export function summarize(result, version) {
  const out = [];
  if (result.unchanged) {
    out.push(`Production already has a relay for \`${version}\` and nothing to drain or prune.`);
  }
  if (result.added) out.push(`- Added relay \`${result.added}\` (live).`);
  if (result.rewritten) out.push(`- Rewrote the relay file of \`${version}\`.`);
  for (const [v, until] of Object.entries(result.draining)) {
    out.push(`- Draining \`${v}\` until ${until}.`);
  }
  for (const v of result.pruned) out.push(`- Removed relay \`${v}\`.`);
  return out.join("\n");
}

function main() {
  const { values } = parseArgs({
    options: {
      homelab: { type: "string" },
      version: { type: "string" },
      games: { type: "string" },
      now: { type: "string" },
      "drain-minutes": { type: "string", default: "60" },
      "allow-downgrade": { type: "boolean", default: false },
      template: {
        type: "string",
        default: path.join(import.meta.dirname, "..", "..", "deploy", "relay.template.yaml"),
      },
    },
  });
  for (const key of ["homelab", "version", "games"]) {
    if (!values[key]) throw new Error(`--${key} is required`);
  }
  const now = values.now ? new Date(values.now) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error(`--now is not a time: '${values.now}'`);
  const minutes = Number(values["drain-minutes"]);
  if (!Number.isFinite(minutes) || minutes < 0) throw new Error("--drain-minutes must be >= 0");
  const result = deploy({
    homelab: values.homelab,
    version: values.version,
    games: values.games,
    now,
    minutes,
    template: values.template,
    allowDowngrade: values["allow-downgrade"],
  });
  console.log(summarize(result, values.version));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
