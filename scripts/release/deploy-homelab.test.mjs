// Run with `npm run check` (or `node --test scripts/release/deploy-homelab.test.mjs`).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import {
  assertNoRelayImageOverride,
  compareStable,
  deploy,
  editResources,
  nextLive,
  PRODUCTION_DIR,
  parseLiveFile,
  planFiles,
  render,
  slug,
  summarize,
  writeLiveFile,
} from "./deploy-homelab.mjs";

const template = path.resolve(import.meta.dirname, "..", "..", "deploy", "relay.template.yaml");
const at = (iso) => new Date(iso);
const T0 = "2026-12-03T20:00:00Z";

describe("slug and render", () => {
  test("slug replaces the dots", () => assert.equal(slug("0.2.4"), "0-2-4"));
  test("slug refuses anything but X.Y.Z", () => {
    assert.throws(() => slug("0.2.4-rc.0"));
    assert.throws(() => slug("../x"));
  });
  test("render fills every placeholder", () => {
    assert.equal(
      render("a-__SLUG__ __VERSION__ __SLUG__", { SLUG: "0-2-4", VERSION: "0.2.4" }),
      "a-0-2-4 0.2.4 0-2-4",
    );
  });
  test("render fails on a placeholder without a value", () => {
    assert.throws(() => render("__GAMES__", { SLUG: "x" }), /GAMES/);
  });
  test("the real template renders without leftovers", () => {
    const out = render(readFileSync(template, "utf8"), {
      VERSION: "0.2.4",
      SLUG: "0-2-4",
      GAMES: "a,b",
    });
    assert.doesNotMatch(out, /__[A-Z]+__/);
    assert.match(out, /image: ghcr\.io\/ianwijma\/games-relay:0\.2\.4/);
    assert.match(out, /path: \/0\.2\.4$/m);
  });
});

describe("nextLive", () => {
  test("the first version: nothing to drain", () => {
    assert.deepEqual(nextLive({ live: null, draining: {} }, "0.2.4", at(T0)), {
      live: "0.2.4",
      draining: {},
    });
    assert.deepEqual(nextLive(undefined, "0.2.4", at(T0)), { live: "0.2.4", draining: {} });
  });
  test("the previous live version drains for 60 minutes", () => {
    assert.deepEqual(nextLive({ live: "0.2.4", draining: {} }, "0.2.5", at(T0)), {
      live: "0.2.5",
      draining: { "0.2.4": "2026-12-03T21:00:00Z" },
    });
  });
  test("the drain length is a parameter", () => {
    const next = nextLive({ live: "0.2.4", draining: {} }, "0.2.5", at(T0), 5);
    assert.equal(next.draining["0.2.4"], "2026-12-03T20:05:00Z");
  });
  test("draining entries in the future stay, expired ones go", () => {
    const current = {
      live: "0.2.5",
      draining: { "0.2.3": "2026-12-03T19:59:59Z", "0.2.4": "2026-12-03T20:30:00Z" },
    };
    assert.deepEqual(nextLive(current, "0.2.6", at(T0)), {
      live: "0.2.6",
      draining: { "0.2.4": "2026-12-03T20:30:00Z", "0.2.5": "2026-12-03T21:00:00Z" },
    });
  });
  test("a version that is live already changes nothing, also later", () => {
    const current = { live: "0.2.5", draining: { "0.2.4": "2026-12-03T20:30:00Z" } };
    assert.deepEqual(nextLive(current, "0.2.5", at("2026-12-03T23:00:00Z")), current);
  });
  test("going back to a draining version needs allowDowngrade and takes it out of draining", () => {
    const current = { live: "0.2.5", draining: { "0.2.4": "2026-12-03T20:30:00Z" } };
    assert.throws(() => nextLive(current, "0.2.4", at(T0)), /newer than 0\.2\.4/);
    assert.deepEqual(nextLive(current, "0.2.4", at(T0), 60, { allowDowngrade: true }), {
      live: "0.2.4",
      draining: { "0.2.5": "2026-12-03T21:00:00Z" },
    });
  });
  test("a lower version than live is refused, the numbers compare as numbers", () => {
    const current = { live: "0.10.0", draining: {} };
    assert.throws(() => nextLive(current, "0.9.9", at(T0)), /0\.10\.0 live.*--allow-downgrade/);
    assert.throws(() => nextLive({ live: "1.0.0", draining: {} }, "0.99.99", at(T0)));
    assert.throws(() => nextLive({ live: "0.2.5", draining: {} }, "0.1.9", at(T0)));
    assert.equal(nextLive({ live: "0.9.9", draining: {} }, "0.10.0", at(T0)).live, "0.10.0");
  });
});

describe("compareStable", () => {
  test("orders X.Y.Z numerically", () => {
    assert.equal(compareStable("0.2.4", "0.2.4"), 0);
    assert.ok(compareStable("0.2.5", "0.2.4") > 0);
    assert.ok(compareStable("0.2.5", "0.10.0") < 0);
    assert.ok(compareStable("1.0.0", "0.99.99") > 0);
    assert.ok(compareStable("0.0.10", "0.0.9") > 0);
  });
  test("refuses prereleases and junk", () => {
    assert.throws(() => compareStable("0.2.4-rc.0", "0.2.4"));
    assert.throws(() => compareStable("0.2.4", "x"));
  });
});

describe("nextLive errors", () => {
  test("a broken time fails", () => {
    assert.throws(
      () => nextLive({ live: "0.2.5", draining: { "0.2.4": "soon" } }, "0.2.6", at(T0)),
      /0\.2\.4/,
    );
  });
});

describe("planFiles", () => {
  const files = ["relay-0-2-3.yaml", "relay-0-2-4.yaml", "relay-0-2-5.yaml", "notes.txt"];
  test("deletes the relays that are neither live nor draining", () => {
    const plan = planFiles(files, { live: "0.2.5", draining: { "0.2.4": "x" } });
    assert.deepEqual(plan.remove, ["relay-0-2-3.yaml"]);
    assert.deepEqual(plan.write, ["relay-0-2-4.yaml", "relay-0-2-5.yaml"]);
  });
  test("leaves files that are not relay files alone", () => {
    assert.ok(!planFiles(files, { live: "0.2.5", draining: {} }).remove.includes("notes.txt"));
  });
});

const liveYaml = `# comment
apiVersion: v1
kind: ConfigMap
metadata:
  name: relay-live
  namespace: games
  annotations:
    argocd.argoproj.io/sync-wave: "1"
data:
  live.json: |
    {
      "draining": {}
    }
`;

describe("the ConfigMap file", () => {
  test("reads a first file without a live version", () => {
    assert.deepEqual(parseLiveFile(liveYaml), { live: null, draining: {} });
  });
  test("writes live.json and keeps the rest", () => {
    const out = writeLiveFile(liveYaml, {
      live: "0.2.5",
      draining: { "0.2.4": "2026-12-03T21:00:00Z" },
    });
    assert.match(out, /^# comment/);
    assert.deepEqual(parseLiveFile(out), {
      live: "0.2.5",
      draining: { "0.2.4": "2026-12-03T21:00:00Z" },
    });
    assert.equal(writeLiveFile(out, parseLiveFile(out)), out);
  });
  test("keeps keys that follow live.json", () => {
    const text = `${liveYaml}  other.txt: hello\n`;
    const out = writeLiveFile(text, { live: "0.2.5", draining: {} });
    assert.match(out, /^ {2}other\.txt: hello$/m);
    assert.equal(parseLiveFile(out).live, "0.2.5");
  });
  test("a file without the block fails", () => {
    assert.throws(() => parseLiveFile("kind: ConfigMap\n"), /live\.json/);
  });
});

const kustomization = `apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - ../base
# comment
patches:
  - path: relay-games.yaml
images:
  - name: ghcr.io/ianwijma/games-web
    newTag: 0.2.3
`;

describe("editResources", () => {
  test("adds relay-live.yaml and the relays, keeps the rest", () => {
    const out = editResources(kustomization, { add: ["relays/relay-0-2-4.yaml"] });
    assert.match(
      out,
      /resources:\n {2}- \.\.\/base\n {2}- relay-live\.yaml\n {2}- relays\/relay-0-2-4\.yaml\n# comment\npatches:/,
    );
  });
  test("adds the next relay after the last relay, removes pruned ones, is stable", () => {
    let out = editResources(kustomization, { add: ["relays/relay-0-2-4.yaml"] });
    out = editResources(out, { add: ["relays/relay-0-2-4.yaml", "relays/relay-0-2-5.yaml"] });
    assert.equal(editResources(out, { add: ["relays/relay-0-2-5.yaml"] }), out);
    const pruned = editResources(out, { remove: ["relays/relay-0-2-4.yaml"] });
    assert.doesNotMatch(pruned, /0-2-4/);
    assert.match(pruned, /relay-0-2-5\.yaml/);
    assert.match(pruned, /images:\n {2}- name: ghcr\.io\/ianwijma\/games-web/);
  });
  const wrap = (list) =>
    `apiVersion: kustomize.config.k8s.io/v1beta1\nkind: Kustomization\nresources:\n${list}\npatches:\n  - path: x.yaml\n`;
  const count = (text, needle) => text.split(needle).length - 1;
  test("quoted items (double and single) are recognised, no duplicates", () => {
    const text = wrap(
      `  - ../base\n  - "relay-live.yaml"\n  - "relays/relay-0-2-4.yaml"\n  - 'relays/relay-0-2-5.yaml'`,
    );
    const out = editResources(text, {
      add: ["relays/relay-0-2-4.yaml", "relays/relay-0-2-5.yaml"],
    });
    assert.equal(out, text);
    const pruned = editResources(text, { remove: ["relays/relay-0-2-4.yaml"] });
    assert.doesNotMatch(pruned, /0-2-4/);
    assert.match(pruned, /'relays\/relay-0-2-5\.yaml'/);
    const grown = editResources(text, { add: ["relays/relay-0-2-6.yaml"] });
    assert.match(grown, /'relays\/relay-0-2-5\.yaml'\n {2}- relays\/relay-0-2-6\.yaml\npatches:/);
  });
  test("blank lines and comments inside the list stay, a quoted comment too", () => {
    const text = wrap(
      `  - ../base # the base\n\n  # the live pointer\n  - relay-live.yaml\n\n  # relays\n  - relays/relay-0-2-4.yaml # old`,
    );
    assert.equal(editResources(text, { add: ["relays/relay-0-2-4.yaml"] }), text);
    const out = editResources(text, { add: ["relays/relay-0-2-5.yaml"] });
    assert.match(out, /# the base\n\n {2}# the live pointer\n/);
    assert.match(
      out,
      /# relays\n {2}- relays\/relay-0-2-4\.yaml # old\n {2}- relays\/relay-0-2-5\.yaml\npatches:/,
    );
    assert.equal(count(out, "relay-live.yaml"), 1);
  });
  test("a comment after the list is not part of it", () => {
    const text = `resources:\n  - ../base\n\n# patches follow\npatches: []\n`;
    const out = editResources(text, { add: ["relays/relay-0-2-4.yaml"] });
    assert.match(
      out,
      /- relay-live\.yaml\n {2}- relays\/relay-0-2-4\.yaml\n\n# patches follow\npatches/,
    );
  });
  test("no final newline stays without one", () => {
    const text = "resources:\n  - ../base\n  - relay-live.yaml";
    const out = editResources(text, { add: ["relays/relay-0-2-4.yaml"] });
    assert.equal(out, `${text}\n  - relays/relay-0-2-4.yaml`);
    assert.equal(editResources(out, { add: ["relays/relay-0-2-4.yaml"] }), out);
  });
  test("CRLF stays CRLF, no duplicates", () => {
    const text = wrap("  - ../base\n  - relay-live.yaml\n  - relays/relay-0-2-4.yaml").replaceAll(
      "\n",
      "\r\n",
    );
    assert.equal(editResources(text, { add: ["relays/relay-0-2-4.yaml"] }), text);
    const out = editResources(text, {
      add: ["relays/relay-0-2-5.yaml"],
      remove: ["relays/relay-0-2-4.yaml"],
    });
    assert.doesNotMatch(out, /[^\r]\n/);
    assert.doesNotMatch(out, /0-2-4/);
    assert.match(out, /relay-0-2-5\.yaml\r\npatches:/);
  });
  test("items without indent work", () => {
    const out = editResources("resources:\n- ../base\npatches: []\n", { add: ["relays/a.yaml"] });
    assert.equal(out, "resources:\n- ../base\n- relay-live.yaml\n- relays/a.yaml\npatches: []\n");
  });
  test("refuses when there is no resources block list", () => {
    assert.throws(() => editResources("kind: Kustomization\n", {}), /resources:/);
    assert.throws(() => editResources("resources: [../base]\n", {}), /inline/);
    assert.throws(() => editResources("  resources:\n    - a\n", {}), /resources:/);
  });
  test("the images guard", () => {
    assertNoRelayImageOverride(kustomization);
    assert.throws(
      () =>
        assertNoRelayImageOverride(
          `${kustomization}  - name: ghcr.io/ianwijma/games-relay\n    newTag: 0.2.3\n`,
        ),
      /games-relay/,
    );
  });
});

/** A homelab checkout with the new layout and nothing live yet. */
function homelab(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "deploy-homelab-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const production = path.join(dir, PRODUCTION_DIR);
  mkdirSync(production, { recursive: true });
  writeFileSync(path.join(production, "kustomization.yaml"), kustomization);
  writeFileSync(path.join(production, "relay-live.yaml"), liveYaml);
  return { dir, production };
}

const run = (dir, version, now) =>
  deploy({ homelab: dir, version, games: "boxed-in,ohno", now: at(now), template });

describe("deploy", () => {
  test("three releases, then a re-run", (t) => {
    const { dir, production } = homelab(t);
    const state = () => ({
      relays: readdirSync(path.join(production, "relays")).sort(),
      live: parseLiveFile(readFileSync(path.join(production, "relay-live.yaml"), "utf8")),
      kustomization: readFileSync(path.join(production, "kustomization.yaml"), "utf8"),
    });

    run(dir, "0.2.4", "2026-12-03T20:00:00Z");
    assert.deepEqual(state().relays, ["relay-0-2-4.yaml"]);
    assert.deepEqual(state().live, { live: "0.2.4", draining: {} });

    run(dir, "0.2.5", "2026-12-03T20:20:00Z");
    assert.deepEqual(state().relays, ["relay-0-2-4.yaml", "relay-0-2-5.yaml"]);
    assert.deepEqual(state().live, {
      live: "0.2.5",
      draining: { "0.2.4": "2026-12-03T21:20:00Z" },
    });

    run(dir, "0.2.6", "2026-12-03T21:30:00Z");
    assert.deepEqual(state().relays, ["relay-0-2-5.yaml", "relay-0-2-6.yaml"]);
    assert.deepEqual(state().live, {
      live: "0.2.6",
      draining: { "0.2.5": "2026-12-03T22:30:00Z" },
    });
    assert.doesNotMatch(state().kustomization, /0-2-4/);
    assert.match(
      state().kustomization,
      /relays\/relay-0-2-5\.yaml\n {2}- relays\/relay-0-2-6\.yaml/,
    );

    const before = state();
    const again = run(dir, "0.2.6", "2026-12-03T22:00:00Z");
    assert.equal(again.unchanged, true);
    assert.deepEqual(state(), before);
    assert.match(summarize(again, "0.2.6"), /already has a relay/);
  });

  test("re-running an older release is refused and changes nothing, unless allowed", (t) => {
    const { dir, production } = homelab(t);
    run(dir, "0.2.4", "2026-12-03T20:00:00Z");
    run(dir, "0.2.5", "2026-12-03T20:20:00Z");
    const snapshot = () => ({
      live: readFileSync(path.join(production, "relay-live.yaml"), "utf8"),
      kustomization: readFileSync(path.join(production, "kustomization.yaml"), "utf8"),
      relays: readdirSync(path.join(production, "relays")).sort(),
    });
    const before = snapshot();
    assert.throws(() => run(dir, "0.2.4", "2026-12-03T20:30:00Z"), /newer than 0\.2\.4/);
    assert.deepEqual(snapshot(), before);
    deploy({
      homelab: dir,
      version: "0.2.4",
      games: "boxed-in,ohno",
      now: at("2026-12-03T20:30:00Z"),
      template,
      allowDowngrade: true,
    });
    assert.deepEqual(parseLiveFile(snapshot().live), {
      live: "0.2.4",
      draining: { "0.2.5": "2026-12-03T21:30:00Z" },
    });
  });

  test("a changed games list rewrites the live version's file only", (t) => {
    const { dir, production } = homelab(t);
    run(dir, "0.2.4", T0);
    const result = deploy({ homelab: dir, version: "0.2.4", games: "ohno", now: at(T0), template });
    assert.equal(result.rewritten, true);
    assert.match(
      readFileSync(path.join(production, "relays", "relay-0-2-4.yaml"), "utf8"),
      /value: "ohno"/,
    );
  });

  test("refuses a kustomization that retags the relays", (t) => {
    const { dir, production } = homelab(t);
    writeFileSync(
      path.join(production, "kustomization.yaml"),
      `${kustomization}  - name: ghcr.io/ianwijma/games-relay\n    newTag: 0.2.3\n`,
    );
    assert.throws(() => run(dir, "0.2.4", T0), /games-relay/);
  });

  test("refuses a relay-live.yaml in the wrong sync wave", (t) => {
    const { dir, production } = homelab(t);
    const file = path.join(production, "relay-live.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace('"1"', '"-2"'));
    assert.throws(() => run(dir, "0.2.4", T0), /sync-wave: "1"/);
  });

  test("refuses the old layout", (t) => {
    const { dir, production } = homelab(t);
    rmSync(path.join(production, "relay-live.yaml"));
    assert.throws(() => run(dir, "0.2.4", T0), /per-version/);
  });
});
