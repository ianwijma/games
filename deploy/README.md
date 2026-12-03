# Per-version relays in production

A stable release **adds** a relay for the new version next to the running ones
instead of replacing the one relay. Each site version talks to its own relay
(`wss://games-relay.wijma.cloud/<version>/ws`), so a tab opened before a release
keeps playing on the relay it started on until that relay drains.

| File                                      | What                                                            |
| ----------------------------------------- | --------------------------------------------------------------- |
| `deploy/relay.template.yaml`              | Deployment, Service and Ingress of one relay, with placeholders |
| `scripts/release/deploy-homelab.mjs`      | Renders it, moves `live`, prunes old relays (tested)            |
| `.github/workflows/release.yml`, `deploy` | Runs the script on the homelab checkout, commits and pushes     |

Placeholders: `__VERSION__` (`0.2.4`), `__SLUG__` (`0-2-4`), `__GAMES__` (the
release's `ALLOWED_GAMES`).

## Layout in the homelab (`kubernetes/apps/games/production/`)

| Path                       | Written by                   | Content                                                                    |
| -------------------------- | ---------------------------- | -------------------------------------------------------------------------- |
| `relays/relay-<slug>.yaml` | Deploy job, one per version  | `Deployment`, `Service`, `Ingress` named `relay-<slug>`                    |
| `relay-live.yaml`          | Owner once, Deploy job after | ConfigMap `relay-live`, key `live.json`, mounted at `/live` in every relay |
| `kustomization.yaml`       | Deploy job                   | `resources` gains/loses the `relays/` entries; `games-web` `newTag` bumped |
| `relay-games.yaml`         | Not touched                  | Patch on the **legacy** relay only (until it is removed)                   |

`live.json`:

```json
{ "live": "0.2.5", "draining": { "0.2.4": "2026-12-03T21:40:00Z" } }
```

Each release: the new version becomes `live`; the previous `live` drains for 60
minutes (the relay closes its rooms itself); draining entries that are in the
past are dropped and their `relays/` file and `resources` entry deleted. Running
the job again for the live version changes nothing (deadlines do not move).
`live` never moves backwards: see [Rolling back](#rolling-back).

A relay that `live.json` does not mention (not `live`, not in `draining`)
serves normally. That is what makes the order below safe.

Per relay: image written out in full (`ghcr.io/ianwijma/games-relay:<version>`),
labels `app: games-relay-<slug>` and `games.wijma.cloud/component: relay`, env as
the base relay plus `RELAY_VERSION`, `LIVE_FILE=/live/live.json`,
`ALLOWED_GAMES`; one replica, `Recreate`; `relay-live` mounted read-only as a
directory (no `subPath`, so a new `live.json` reaches the pod without a restart);
Ingress for `games-relay.wijma.cloud`, path `/<version>` (`Prefix`), same
annotations as `games-public`.

Argo CD sync waves, in the order they run:

| Wave | What                                             |
| ---- | ------------------------------------------------ |
| `-1` | New relay: Deployment, Service, Ingress          |
| `0`  | The site (default wave, no annotation needed)    |
| `1`  | `relay-live` ConfigMap: the `live` pointer moves |

Argo waits for each wave to be healthy before it starts the next one. So the new
relay is ready (and, not being mentioned in `live.json`, already serving) before
the site that points at it is rolled out, and the old relay only starts draining
after the new site is up. If the new relay never gets ready, Argo CD stops
before the site and the pointer: production stays on the old version, untouched.
The new relay's pod mounts `relay-live`, which exists since the migration, so
it does not wait on wave `1`.

**Do not fix a long-stuck rollout in place.** The drain deadline is written
when the Deploy job runs (now + 60 minutes). The old relay only sees it when
Argo CD reaches the last wave. If the relay is fixed late, the old relay gets
less than an hour. After more than 60 minutes it closes every running game at
once. When a rollout is stuck for long, revert the deploy commit and release
again. A short stall can be fixed and synced.

## Two layouts, one detected by a file

| Homelab has `production/relay-live.yaml`? | Deploy job does                                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| No (today)                                | Unchanged: both `newTag`s and the relay's `ALLOWED_GAMES`                                                        |
| Yes                                       | The script above, plus `games-web` `newTag`. `games-relay` `images` entry and `relay-games.yaml` are not touched |

The script fails if `kustomization.yaml` still has an `images` entry for
`ghcr.io/ianwijma/games-relay`: kustomize would retag every relay to one version.

## Repository variable `RELAY_PER_VERSION`

| Value              | Site is built with                           | Use                           |
| ------------------ | -------------------------------------------- | ----------------------------- |
| unset / not `true` | `wss://games-relay.wijma.cloud/ws`           | Until the homelab is migrated |
| `true`             | `wss://games-relay.wijma.cloud/<version>/ws` | After the migration           |

The dry run, the image build and the deploy use the same value (worked out once
in the `plan` job). `site-version` (`SITE_VERSION`) is always passed. The Deploy
job **fails** when the variable and the homelab disagree, in both directions:

| Variable   | Homelab `relay-live.yaml` | Deploy job                                                                    |
| ---------- | ------------------------- | ----------------------------------------------------------------------------- |
| `true`     | missing                   | error: no relay would serve `/<version>/ws`                                   |
| not `true` | present                   | error: the site would talk plain `/ws` to the legacy relay, nobody updates it |
| matches    | either                    | continues                                                                     |

`ianwijma/homelab` is **private**, so the `plan` job (no deploy key) cannot read
`relay-live.yaml` and the check can only run in the Deploy job, **after** the
images are pushed and the GitHub Release exists. A re-run of failed jobs reuses
the plan's relay URL, so it fails the same way. To fix it, make the variable
match the homelab and release again (a new version: the images of the failed
one were built for the wrong address); nothing was committed to the homelab.

## One-time migration (by hand, in `ianwijma/homelab`)

Order: **1. migrate the homelab, 2. set the variable, 3. release.** Run no release
between 1 and 3. Check that the relay image you release serves `/<version>/ws`
(`RELAY_VERSION`) and reads `LIVE_FILE`.

1. **Add `production/relay-live.yaml`** with no live version yet:

   ```yaml
   apiVersion: v1
   kind: ConfigMap
   metadata:
     name: relay-live
     namespace: games
     annotations:
       argocd.argoproj.io/sync-wave: "1" # after the site, so the pointer moves last
   data:
     live.json: |
       {
         "draining": {}
       }
   ```

   Why this is safe: a relay that `live.json` does not mention serves normally,
   and a file without a string `live` is unusable, so every relay changes nothing
   and keeps serving. The legacy relay does not mount it. The first release
   writes `live`. (Only a `draining` entry with the relay's own version makes a
   relay close its rooms.) The Deploy job refuses a `relay-live.yaml` without
   the wave `"1"` annotation. Do not use a `configMapGenerator`: its name
   hash would restart every relay.

2. **Pin the legacy relay's image by hand and drop the `games-relay` `images`
   entry.** In `production/relay-games.yaml` add the tag it runs now to the
   container (`image: ghcr.io/ianwijma/games-relay:0.2.3`, the current `newTag`).
   Then in `production/kustomization.yaml` delete the `ghcr.io/ianwijma/games-relay`
   entry from `images`; keep the `games-web` one. Add `relay-live.yaml` to
   `resources` (the job would add it too). Leave `relays/` out: the job creates
   it.

3. **Keep the legacy relay** (base Deployment `relay`, Service `relay`, and the
   `/` route to it on `games-relay.wijma.cloud`). It cannot be deleted from the
   base: PR previews use the base ([Previews](#previews)).

4. **Set the variable:** repository **Settings → Secrets and variables → Actions →
   Variables**: `RELAY_PER_VERSION` = `true`.

5. **Release** (stable). The Deploy job commits `relays/relay-<slug>.yaml`,
   `live.json` with `live` set, the site tag and the `resources` entry.

6. **Remove the legacy relay at least one hour after that release.** Tabs opened
   before the release still use plain `/ws` on it. Check
   `https://games-relay.wijma.cloud/healthz` (it is the legacy one) shows no
   rooms. Then, in `production/kustomization.yaml`:
   - delete `relay-games.yaml` from `patches` and delete the file;
   - add these patches:

   ```yaml
   patches:
     - target: {kind: Deployment, name: relay}
       patch: |-
         $patch: delete
         apiVersion: apps/v1
         kind: Deployment
         metadata: {name: relay}
     - target: {kind: Service, name: relay}
       patch: |-
         $patch: delete
         apiVersion: v1
         kind: Service
         metadata: {name: relay}
     - target: {kind: Ingress, name: games-public}
       patch: |-
         - {op: remove, path: /spec/rules/1}
   ```

   `rules/1` is the `games-relay.wijma.cloud` rule of `games-public`; check the
   index in `base/games.yaml` first. Argo CD prunes the legacy objects. From then
   on only `/<version>` routes exist on that host.

## Rolling back

Revert the `Games: deploy vX.Y.Z` commit on the homelab's `develop`. Argo CD then:

- removes the relay of `X.Y.Z` (its rooms end) and puts the site back on the
  previous tag;
- sets `live.json` back: the previous version is `live`, and the relay it ran on
  is brought back if the release had pruned it. A relay that was draining
  logs "live again" and takes new rooms again (rooms it already closed stay
  closed; the ConfigMap takes up to about a minute to reach the pod);
- the next release deploys over the revert as usual (it starts draining the
  reverted version's predecessor again).

The script never moves `live` to a **lower** version: re-running the Deploy job
of an old release (for example 0.2.4 after 0.2.5 is live) stops with

```
Production already has 0.2.5 live, which is newer than 0.2.4. Deploying 0.2.4 would make it live again and start draining 0.2.5. Pass --allow-downgrade only to go back on purpose (deploy/README.md, "Rolling back").
```

and changes nothing. Going back to an older release on purpose, by hand, is
`node scripts/release/deploy-homelab.mjs --homelab <checkout> --version 0.2.4
--games <ids> --allow-downgrade`, then commit and push yourself: `0.2.4` becomes
`live` and `0.2.5` drains for 60 minutes. The normal rollback stays "revert the
deploy commit". An equal version is a no-op as before.

## Previews

Not affected. `kubernetes/apps/games/preview/` renders `../base` (one `relay`
Deployment, `games-public`, no `relays/`, no `relay-live`), and the preview
images are built with `wss://games-relay-pr-<n>.wijma.cloud/ws` and without
`RELAY_VERSION`, so the relay serves plain `/ws`. Verified in
`preview/kustomization.yaml`, `preview.yaml` and the `games-previews`
ApplicationSet (they patch the replica count, the PDB, `ALLOWED_GAMES`, the quota,
the image tags and the hosts of `games-public` rules `0` and `1` by index). That
is also why the legacy relay objects must stay in the base, and why `games-public`
rule order must not change there.
