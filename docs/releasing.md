# Releasing

The [Release workflow](../.github/workflows/release.yml) checks the code, bumps
the version, tags it, builds both container images and pushes them, creates a
GitHub Release and, for a stable release, deploys it to production
([Deployment](#deployment)). Nothing is published to npm (the packages are
`private`).

Each release is:

| What                                                                                   | Where                                                                                               |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The images `ghcr.io/ianwijma/games-web:X.Y.Z` and `ghcr.io/ianwijma/games-relay:X.Y.Z` | GitHub Container Registry, linux/amd64. The tag is the version without the `v`.                     |
| The git tag `vX.Y.Z`                                                                   | On the release commit on `develop`, which sets `"version"` in the root `package.json` and the lock. |
| The GitHub Release `vX.Y.Z`                                                            | Its notes start with both image references and their digests, followed by GitHub's generated notes. |
| Production on `X.Y.Z` (stable releases only)                                           | A `Games: deploy vX.Y.Z` commit on the homelab repository's `develop` branch, which Argo CD syncs.  |

What a stable release does to the running relay depends on the homelab's layout
([Deployment](#deployment)). In the per-version layout it **adds** a relay for the
new version and the old ones drain for one hour. In the old layout it replaces
the one relay.

The site and the relay always get the same version, even when only one of them
changed. A release does not move the `develop` or `sha-…` image tags and there
is no `latest` tag: those are the Images workflow's
([deployment.md](deployment.md), "Images"). The release commit is pushed with
the workflow's own token, so it starts neither CI nor the Images workflow; the
release images are the only images of that commit.

The version lives in the root `package.json` (and `package-lock.json`, which
repeats it). The workspace packages stay at `0.0.0`. It is the version of the
deployment, not of a game: a game's own `version` in `defineGame` still decides
which tabs may share a room.

## Run a release

1. Open **Actions → Release → Run workflow**.
2. Leave the branch on `develop`.
3. Pick a **Version bump** (default `patch`):
   - `patch`: `1.2.3` → `1.2.4`, for bug fixes.
   - `minor`: `1.2.3` → `1.3.0`, for a new game or feature.
   - `major`: `1.2.3` → `2.0.0`, for breaking changes.
4. Pick a **Release type** (default `prerelease`, so you never deploy by
   accident):
   - `prerelease`: a release candidate, marked as a prerelease on GitHub and
     **not deployed**. `1.2.3` + `minor` → `1.3.0-rc.0`.
   - `release`: a stable version, marked as the latest release and **deployed
     to production**. `1.2.3` + `minor` → `1.3.0`.
5. **Dry run** is ticked by default: it checks and builds everything without
   pushing, releasing or deploying. Untick it to release for real. There is no
   approval step after this: an unticked run releases, and a stable one
   deploys, as soon as its checks are green.
6. **Prerelease identifier** (default `rc`) is only used for prereleases;
   `beta` gives `1.3.0-beta.0`.
7. Click **Run workflow**.
8. Open the run's summary. The plan is there within a minute: the current and
   new version, the latest GitHub Release and git tag, the images that will be
   pushed, whether production will change, any blockers, and the changes since
   the last release. Then the CI checks and the two image builds run side by
   side.
9. When all of those are green the run continues by itself. To stop it, click
   **Cancel run** while the checks are still running (about two minutes).
10. Wait for **Build images** and **Release** to go green and check the new
    GitHub Release. For a stable release, wait for **Deploy** too: its summary
    links the homelab commit. Argo CD rolls it out within a few minutes.

One release runs at a time. A second run waits for the first; starting a third
replaces the waiting one.

Release candidates, step by step (keep the same **Version bump** each time):

- `minor` + `prerelease`: `1.2.3` → `1.3.0-rc.0`.
- `minor` + `prerelease` again: `1.3.0-rc.0` → `1.3.0-rc.1`, `1.3.0-rc.2`, ...
- `minor` + `release`: `1.3.0-rc.2` → `1.3.0`.
- A bigger bump on a candidate starts a new one: `major` + `prerelease` on
  `1.3.0-rc.2` → `2.0.0-rc.0`.

`package.json` starts at `0.0.0`, so the first release is for example `minor` +
`release` → `0.1.0`.

### Before a stable release

A stable release replaces the site and the relay's version, so check what the
change needs ([deployment.md](deployment.md), "Rolling out a change"):

- **A new game:** nothing to do by hand. The Deploy job sets the relay's
  `ALLOWED_GAMES` to the games in the catalog (`apps/web/src/catalog.ts`), so
  the release that ships a game also allows it. A game that must not be
  playable in production yet stays out of the catalog. Games for one player need
  no relay: they are in `apps/web/src/solo.ts`, and the same goes for them.
- **Open rooms:** every stable release replaces the relay, also when only the
  site changed. What that does to rooms depends on the layout:
  - **One relay per version** (the homelab has `relay-live.yaml`): the release
    adds a relay and restarts nothing. The previous relay drains for 60 minutes.
    It takes no new rooms and closes lobbies at once. Games in progress keep
    running and the players get a notice. Whatever is left closes when the hour
    ends. Several releases within the hour leave several relays draining side by
    side, each on its own time. Details:
    [deployment.md](deployment.md), "Replacing the relay at a release".
    A `PROTOCOL_VERSION` change does not end games in progress by itself: the
    old site keeps talking to the old relay.
  - **One relay** (until the homelab is migrated): every release restarts it.
    Production does not set `STATE_FILE`, so every open room ends. With
    `STATE_FILE` set the games would pause for a few seconds and continue. A
    `PROTOCOL_VERSION` change ends every room either way.
  - `GET https://games-relay.wijma.cloud/healthz` shows how many rooms the old
    single relay has. In the per-version layout use
    `https://games-relay.wijma.cloud/<version>/healthz` for each relay.
- **Save and resume (2B):** the wire changed only by an optional `game` and `gameVersion` on
  `resume`; `PROTOCOL_VERSION` stays 2 and `SNAPSHOT_FORMAT` stays 1, so `STATE_FILE` files
  stay valid. Release the relay first, then the site: an old relay ignores the tag, so the order
  only makes the version check work. Mine or Die goes to game `version` 15, so a cached older page
  gets `game-mismatch` on join.
- **To try a change first,** use a preview deployment (the `preview` label on
  the PR), not a prerelease: prerelease images are pushed but run nowhere.

### What the workflow does

- **Plan:** works out the new version (`scripts/next-version.mjs`) and the
  games the release ships (`scripts/game-ids.mjs`), and writes the summary. It
  stops when a catalog entry has no game with that id, and on a blocker: the tag or GitHub Release already exists,
  or a stable version isn't newer than the latest stable GitHub Release.
- **Checks:** once the plan is green, the CI workflow (lint, checks, typecheck,
  tests, build) and a build of each image without push run at the same time.
- **Version:** once every check is green, commits the new version to `develop` (`chore(release): vX.Y.Z`) and pushes a
  `vX.Y.Z` tag. If `develop` got new commits after the run started, it stops
  instead.
- **Build images:** checks out the tag, builds the three images and pushes them as
  `X.Y.Z`, with the version, the commit and the commit time as
  `org.opencontainers.image.*` labels. The site gets two build args:
  - `NEXT_PUBLIC_RELAY_URL`: `wss://games-relay.wijma.cloud/ws`, or
    `wss://games-relay.wijma.cloud/<version>/ws` when the repository variable
    `RELAY_PER_VERSION` is `true`. The Plan job works this out once. The dry run,
    the build and the Deploy job all use that value.
  - `SITE_VERSION`: the release version. It ends up in `version.json` and in the
    site's service worker.
- **Release:** creates the GitHub Release with the image references, their
  digests and the generated notes (`scripts/release/publish.sh`).
- **Deploy:** for a stable release only, changes the homelab repository and
  pushes it ([Deployment](#deployment)). It looks for
  `production/relay-live.yaml` there:
  - **Not found** (old layout): sets both production image tags and the relay's
    allowed games.
  - **Found** (per-version layout): runs `scripts/release/deploy-homelab.mjs`. It
    adds a relay for the new version, marks the previous live one as draining
    until now plus 60 minutes, removes relays whose time is over, and sets the
    site's image tag. It refuses a version older than the live one.
  - **In both,** the image tag of the [feedback server](feedback.md) in
    `kubernetes/apps/games-feedback`. When the homelab does not have that
    folder, or its tag cannot be set, the release goes on without it.

The longer steps live in `scripts/release/` (`plan.sh`, `publish.sh`); each
documents the environment variables it reads at the top.

A dry run stops after **Version**, which commits and tags on the runner only.
Nothing is pushed, released or deployed; the images were built, unpushed, by
the checks.

### If it fails

- **Deploy failed:** click **Re-run failed jobs**. If production already has
  the version, it commits nothing and succeeds. A push that keeps being
  rejected (someone else pushing to the homelab's `develop`) is retried 3 times
  after a `git pull --rebase`; a rebase conflict on the same lines needs a look
  at the homelab repository first.
- **Deploy failed: "RELAY_PER_VERSION is 'true', so this site talks to
  /<version>/ws, but the homelab has no `relay-live.yaml`":** no relay would
  serve the site, so the job stops before it changes anything. Migrate the
  homelab ([deploy/README.md](../deploy/README.md)), then **Re-run failed
  jobs**. Unsetting the variable now does not help: the images are already built
  with the versioned address.
- **Deploy failed: "RELAY_PER_VERSION is not 'true', so this site was built for
  plain /ws ... but the homelab already has `relay-live.yaml`":** the site would
  talk to the old single relay and nobody updates it any more. The homelab is
  private, so only the Deploy job can see this: it is found after the images and
  the GitHub Release exist. Set the repository variable to `true` and release a
  **new version**. A re-run fails the same way: the images are built for plain
  `/ws`. Nothing was committed to the homelab.
- **Deploy failed: "Production already has X live, which is newer than Y":**
  the job was run for an older release. It refuses, so an old release cannot
  make itself live again, and it changes nothing. To go back on purpose, run
  `node scripts/release/deploy-homelab.mjs ... --allow-downgrade` by hand
  (see "Roll back"). Normally revert the deploy commit instead.
- **Deploy failed: "`relay-live.yaml` needs the annotation
  `argocd.argoproj.io/sync-wave: "1"`":** the pointer must move after the new
  relay and the site. Add the annotation in the homelab
  ([deploy/README.md](../deploy/README.md)), then **Re-run failed jobs**.
- **Deploy failed: the script refuses because `kustomization.yaml` still has an
  `images` entry for `ghcr.io/ianwijma/games-relay`:** it would retag every
  per-version relay. Delete that entry in the homelab (keep the `games-web`
  one; migration step 2 in [deploy/README.md](../deploy/README.md)), then
  **Re-run failed jobs**.
- **Build images or Release failed:** click **Re-run failed jobs**. It builds
  the tag that was already pushed, without bumping again. A release that was
  already created is kept; if the images were built again, the digests in its
  notes are corrected.
- **Plan failed with "Could not look up" or "Could not check":** GitHub or the
  remote couldn't be queried, so the blockers weren't checked. Run it again
  later.
- **Checks failed:** the same checks as CI; fix `develop` and start a new run.
- **Version failed at the push:** `develop` got new commits after the run
  started. Start a new run; nothing was pushed.
- **"may not run releases":** only the repository owner can release, unless
  the `RELEASE_ACTORS` repository variable lists your GitHub login.

## Deployment

Production runs from the homelab repository (`ianwijma/homelab`, default
branch `develop`). Argo CD syncs `kubernetes/apps/games/production` from
`develop` automatically. The workflow's last job, **Deploy**, commits to it as
`github-actions[bot]` with the message `Games: deploy vX.Y.Z` and a link to the
release run, and pushes to `develop`. The run summary links the homelab commit.

The homelab has one of two layouts. The Deploy job tells them apart by one file:

| `production/relay-live.yaml` | Layout                                                           |
| ---------------------------- | ---------------------------------------------------------------- |
| Present                      | [One relay per version](#one-relay-per-version)                  |
| Absent                       | [One relay](#one-relay-the-layout-until-the-homelab-is-migrated) |

The homelab has to be migrated by hand once, and until then production is the
second layout. The steps are in [deploy/README.md](../deploy/README.md); the
YAML is not copied here.

### One relay per version

A release **adds** a relay for the new version next to the running ones. Each
site version is built with its own relay address,
`wss://games-relay.wijma.cloud/<version>/ws`, so a tab opened before the release
keeps its game on the relay it started on. How the old relays drain is in
[deployment.md](deployment.md), "Replacing the relay at a release".

Files in `kubernetes/apps/games/production/`:

| Path                       | Written by                    | Content                                                                     |
| -------------------------- | ----------------------------- | --------------------------------------------------------------------------- |
| `relays/relay-<slug>.yaml` | Deploy job, one per version   | Deployment, Service and Ingress `relay-<slug>` (`0.2.4` gives slug `0-2-4`) |
| `relay-live.yaml`          | You once, then the Deploy job | ConfigMap `relay-live`, key `live.json`, mounted at `/live` in every relay  |
| `kustomization.yaml`       | Deploy job                    | `resources` gains and loses the `relays/` entries; the `games-web` `newTag` |
| `relay-games.yaml`         | Not touched                   | Patch on the old single relay only                                          |

`live.json` after `0.2.5` followed `0.2.4`:

```json
{ "live": "0.2.5", "draining": { "0.2.4": "2026-12-03T21:40:00Z" } }
```

What the Deploy job does (`scripts/release/deploy-homelab.mjs`, with tests):

- Writes `relays/relay-<slug>.yaml` from `deploy/relay.template.yaml`. The
  release's games, the catalog's ids sorted, become that relay's `ALLOWED_GAMES`.
- Sets `live` to the new version. The previous live version goes under
  `draining`, with a time 60 minutes from now.
- Keeps `draining` entries whose time is still ahead. Releases within the hour
  leave several relays draining, each on its own time.
- Deletes the file and the `resources` entry of every relay whose time has
  passed. This happens at a release: a relay whose hour is over keeps running,
  empty, until the next release removes it.
- Sets the `games-web` `newTag`.
- Never writes a `games-relay` entry in `images`. It stops with an error when
  the kustomization has one: kustomize would give every relay the same version.

Argo CD sync waves keep the order:

| Wave | What                                         |
| ---- | -------------------------------------------- |
| `-1` | The new relay (Deployment, Service, Ingress) |
| `0`  | The site                                     |
| `1`  | `relay-live`: the `live` pointer moves last  |

Argo waits for each wave to be healthy. The old relay keeps serving until the
new relay and the new site are up. A relay that `live.json` does not mention
serves normally. If the new relay never gets ready, Argo stops there and
production stays on the old version. `relay-live.yaml` must carry
`argocd.argoproj.io/sync-wave: "1"`; the script refuses it otherwise.

**A re-run changes nothing** once production has the version: deadlines do not
move, and the job commits nothing.

### One relay (the layout until the homelab is migrated)

Both image tags are pinned in `production/kustomization.yaml`:

```yaml
images:
  - name: ghcr.io/ianwijma/games-web
    newTag: 1.3.0
  - name: ghcr.io/ianwijma/games-relay
    newTag: 1.3.0
```

The games the relay accepts are next to it, in
`production/relay-games.yaml`, a patch on the relay Deployment:

```yaml
env:
  - name: ALLOWED_GAMES
    value: "boxed-in,ohno,tic-tac-toe"
```

**Deploy** changes both `newTag` values to the new version (without the `v`)
and `ALLOWED_GAMES` to the catalog's game ids, sorted (`node scripts/game-ids.mjs`
prints them), with `yq`, and commits both files.

The list is replaced, not added to: a game taken out of the catalog is refused
by the relay from that release on, and a game added by hand in the homelab is
dropped by the next release unless the catalog has it.

### Which runs deploy

| Run                                                        | Deploys?                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Stable release (`release`, dry run unticked), e.g. `1.3.0` | Yes, once the GitHub Release is created. No approval step          |
| Prerelease, e.g. `1.3.0-rc.0`                              | No                                                                 |
| Dry run                                                    | No                                                                 |
| Push to `develop` (the `sha-…` and `develop` image tags)   | No. Those images reach production only if someone pins one by hand |
| PR with the `preview` label                                | No. It gets its own preview deployment                             |

In the old layout the job fails if it can't find or change a `newTag` or the
`ALLOWED_GAMES` value. If both files already hold the version and the games, it
commits nothing and succeeds, so a re-run is safe. In the per-version layout it
fails if there is no `newTag` for `games-web`.

**Access:** the job checks out and pushes to `ianwijma/homelab` with the secret
`HOMELAB_DEPLOY_KEY`, an ed25519 private key whose public half is a **write**
deploy key on `ianwijma/homelab` ("games-release (write, games release
workflow)"). That key can push anything to the homelab repository, so the
secret is kept in the `production` environment, which only jobs running on
`develop` can use: a workflow on a pull request branch cannot read it. A
workflow that runs as `develop` can (anything pushed to `develop`, and
`pull_request_target`, `workflow_run` or scheduled workflows), so never use
this environment in one that runs code from a pull request. The job itself has
no permissions on this repository. The private key is kept on the
devbox at `~/.config/k3s/games-release-deploy-key` and belongs in the secret
manager as `homelab/github/games-release-deploy-key`. To rotate it, generate a
new key, replace the deploy key on `ianwijma/homelab` and the
`HOMELAB_DEPLOY_KEY` secret of the `production` environment, and update both
stored copies.

**Roll back:** revert the `Games: deploy vX.Y.Z` commit on the homelab
repository's `develop` branch (`git revert <sha>` and push, or revert it on
GitHub). The release itself (tag, images, GitHub Release) stays; the next stable
release deploys over the revert as usual.

- **One relay:** Argo CD syncs production back to the previous tags and the
  previous list of games. To run any other version, set both `newTag` values by
  hand: a released `X.Y.Z` or a `sha-…` tag from `develop`.
- **One relay per version:** Argo CD removes the relay of `X.Y.Z`, so rooms on
  it end, and puts the site back on the previous tag. `live.json` goes back
  too: the previous version is live again, and its relay is back if the release
  had pruned it. A relay that was draining logs "live again" and takes new rooms
  again. Rooms it already closed stay closed. The ConfigMap takes up to about a
  minute to reach the pod.
- **Going back to an older release on purpose** (per-version layout): the
  Deploy job refuses a version older than the live one. By hand, in a homelab
  checkout: `node scripts/release/deploy-homelab.mjs --homelab <checkout>
  --version X.Y.Z --games <ids> --allow-downgrade`, then commit and push. The
  older version becomes `live` and the newer one drains for 60 minutes.

## Setup

This is in place; the list is for checking it or redoing it.

1. **The workflow is on `develop`.** GitHub only shows a manually started
   workflow once its file is on the default branch.
2. **The `release` environment**, under **Settings → Environments**: no
   reviewers, and **Deployment branches and tags** limited to `develop`. To
   get an approval step before the version is committed, tick **Required
   reviewers** there and add yourself (leave **Prevent self-review** unticked).
3. **The `production` environment:** no reviewers, **Deployment branches and
   tags** limited to `develop`, and the environment secret
   `HOMELAB_DEPLOY_KEY`.
4. **The deploy key** on `ianwijma/homelab` (**Settings → Deploy keys**), with
   write access.
5. **The homelab's production kustomization** (one-relay layout) has an `images`
   entry with a `newTag` for both images, and `relay-games.yaml` next to it has
   the relay's `ALLOWED_GAMES`; the Deploy job changes them and fails if one is
   missing. In the per-version layout only `games-web` has an `images` entry.
6. **Per-version relays, not done yet.** Migrate the homelab by hand once, then
   set the repository variable `RELAY_PER_VERSION` to `true` (**Settings →
   Secrets and variables → Actions → Variables**). Do it in this order: migrate
   the homelab, set the variable, release. Run no release between the first
   two. Until then a release behaves as in the one-relay layout. The steps are in
   [deploy/README.md](../deploy/README.md), "One-time migration".
7. **Optional, allow other people to release:** a repository variable
   `RELEASE_ACTORS` with a list of GitHub logins (`ianwijma otheruser`). They
   also need write access to the repository.

If you later protect `develop` with a rule that blocks direct pushes, add
**GitHub Actions** to its bypass list. Otherwise the workflow can't push the
release commit.
