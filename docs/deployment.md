# Deployment and sizing

Status as of 2026-12-03:

- **Built and checked locally:** both container images, the workflow that
  publishes them, the relay's client IP settings (unit tests, and both
  images run with a read-only root filesystem under Docker), and rooms
  surviving a relay restart (tests, and the relay image restarted under Docker
  with a game open; see "Relay state file").
- **Observed on the real path:** the headers the relay sees behind the tunnel
  (see "Client IP behind the tunnel").
- **Running, from the homelab repo:** the Kubernetes manifests, DNS and the
  Argo CD app. The site and the relay are live. The relay there does not set
  `STATE_FILE`, so a relay restart ends every room. Production has `boxed-in`
  in `ALLOWED_GAMES` without it.
- **Releases:** the Release workflow versions, publishes and, for a stable
  release, deploys both images. See [releasing.md](releasing.md).
- **Replacing the relay at a release:** built here, **not running in
  production**. Production still runs the single relay, and every stable
  release restarts it. It switches over once the homelab is migrated by hand
  ([deploy/README.md](../deploy/README.md)) and the repository variable
  `RELAY_PER_VERSION` is `true`. The per-version relay template sets no
  `STATE_FILE` either. See "Replacing the relay at a release".
- **Ships with the first release after the merge, migrated or not:** the
  service worker, the room mark and the 75-minute hold. While production still
  runs one shared relay on plain `/ws` (`RELAY_PER_VERSION` unset), a held
  browser talks to the same relay as everyone else, exactly as a tab left open
  does today. Only the Deploy job and the relay address wait for the migration.

The sizing numbers are measured, on one development machine, and need
repeating on the real server (see "Validating").

## What gets deployed

| Piece     | Image                          | Container                                  | State it holds                                       |
| --------- | ------------------------------ | ------------------------------------------ | ---------------------------------------------------- |
| **Site**  | `ghcr.io/ianwijma/games-web`   | nginx serving `apps/web/out` on port 8080  | None                                                 |
| **Relay** | `ghcr.io/ianwijma/games-relay` | One Node process (`apps/relay`), port 6767 | Rooms, in memory, plus one snapshot file on a volume |

There is no database. Everything below that concerns capacity is about the
relay.

The relay row describes one relay. Production runs one relay Deployment, or,
once the homelab is migrated, one per site version: each release adds one and
the old ones are removed after they drain ("Replacing the relay at a release").
The snapshot file belongs to a relay that sets `STATE_FILE`; production sets
none.

## Setup

Both run in the homelab k3s cluster, reached through the existing Cloudflare
Tunnel. No ports are open at home.

```
players ── HTTPS ──> games.wijma.cloud ────────┐
                                               ├─> Cloudflare ─> tunnel ─> cloudflared pod ─> Traefik ─┬─> games-web pod :8080
players ── WSS ───> games-relay.wijma.cloud/ws ┘                                                       └─> games-relay pod :6767
```

- **Separate hostname for the relay**, so it can move to a VPS later by
  changing one DNS record and nothing in the site. It is
  `games-relay.wijma.cloud`, one level under `wijma.cloud`, because
  Cloudflare's free Universal SSL certificate covers only one level of
  subdomain; `relay.games.wijma.cloud` would need a paid certificate.
- **The site is in the cluster too, behind Cloudflare.** It is under a
  megabyte of static files: the `/_next/static/` files are cached for a year, so
  Cloudflare serves most requests from its cache. If page loads ever compete
  with the relay for the home uplink, move the site to a CDN; the image is
  just the static export.
- Traefik must forward WebSocket upgrades on `/ws` and must not buffer.
- **With one relay per version** the route on `games-relay.wijma.cloud` splits by
  path. Each relay has its own Ingress for the path `/<version>` (`Prefix`) and
  its own Service. Traefik does not strip the prefix: the relay itself serves
  `/<version>/ws` and `/<version>/healthz`. The diagram above then has one
  relay pod per version behind the same host. The old single relay keeps the
  plain `/` route until it is removed by hand
  ([deploy/README.md](../deploy/README.md), migration step 6).

### Images

`.github/workflows/images.yml` builds both images after CI passes on a push to
`develop`, and pushes them to GHCR. The site image of every build also gets a
`SITE_VERSION` build arg (`sha-<short sha>` here, the version in a release,
`pr-<n>-<head sha>` in a preview):

| Tag               | Meaning                                                             |
| ----------------- | ------------------------------------------------------------------- |
| `sha-<short sha>` | Immutable, one per commit. For pinning a commit by hand.            |
| `develop`         | Moves to the newest build. For humans; never deploy it.             |
| `X.Y.Z`           | A release, pushed by `release.yml`. Production runs the newest one. |

There is no `latest`. Images are `linux/amd64` only, which is what the cluster
runs. The site image of a push to `develop` is built with
`NEXT_PUBLIC_RELAY_URL=wss://games-relay.wijma.cloud/ws`. A release builds it
with `wss://games-relay.wijma.cloud/<version>/ws` once the repository variable
`RELAY_PER_VERSION` is `true` ([releasing.md](releasing.md)). It can also be run by
hand from the Actions tab (`workflow_dispatch`, `develop` only). The build
itself (Dockerfiles, build args, labels, cache) is the composite action
`.github/actions/build-image`, which `preview.yml` and `release.yml` use too.

Build them locally from the repo root:

```sh
docker build -f apps/relay/Dockerfile -t games-relay .
docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_RELAY_URL=wss://games-relay.wijma.cloud/ws -t games-web .
```

Both run as a numeric non-root user (relay 1000, site 101), so
`runAsNonRoot: true` works, and both work with `readOnlyRootFilesystem: true`.
The site's nginx needs `/tmp` writable (mount an `emptyDir` there); the relay
writes only into the directory of `STATE_FILE` (mount a volume there). Probes: `GET /healthz` on each container's port. The Docker
`HEALTHCHECK` in the relay image is ignored by Kubernetes.

### Relay configuration

| Variable               | Production value            | Why                                                                                          |
| ---------------------- | --------------------------- | -------------------------------------------------------------------------------------------- |
| `PORT`                 | `6767` (the default)        |                                                                                              |
| `ALLOWED_ORIGINS`      | `https://games.wijma.cloud` | Stops other sites using the relay from browsers                                              |
| `ALLOWED_GAMES`        | the game ids we ship        | Stops the relay being used for anything else                                                 |
| `CLIENT_IP_HEADER`     | `cf-connecting-ip`          | Where the per-IP cap finds the player's address. See below.                                  |
| `TRUST_PROXY`          | unset                       | Number of proxies appending to `X-Forwarded-For`. Not needed when `CLIENT_IP_HEADER` is set  |
| `MAX_CONN_PER_IP`      | `32` (the default)          | Raise if many players share one address (a school, an office)                                |
| `MAX_ROOMS`            | `10000` (the default)       | New rooms are refused with "server full" beyond this                                         |
| `STATE_FILE`           | unset                       | Rooms kept across a restart, e.g. `/data/relay-state.json`. Unset: a restart ends every room |
| `SNAPSHOT_INTERVAL_MS` | `5000` (the default)        | How often the file is rewritten when something changed. Bounds what a crash loses            |
| `RELAY_VERSION`        | the version (per-version)   | Also serves `/<version>/ws` and `/<version>/healthz`. Format `0.2.4`, else the relay exits   |
| `LIVE_FILE`            | `/live/live.json`           | Says which version is live (see below). Needs `RELAY_VERSION`. Unset: never drains           |
| `LIVE_POLL_MS`         | `5000` (the default)        | How often the relay reads `LIVE_FILE`                                                        |

`STATE_FILE` is not set in production, so a restart ends every room. The last
three are set only on the per-version relays (`deploy/relay.template.yaml`);
the old single relay and the preview relays set none of them.

Also: open-file limit at least twice the expected socket count (one file per
connection), and a container memory limit of about twice the expected peak
from the tables below.

### Relay state file

With `STATE_FILE` set, a relay restart does not end rooms. Players see
"reconnecting" while the relay is away and then carry on in the same room, seat
and game, with turn timers intact. How it works is in
[architecture.md](architecture.md), "Surviving a relay restart".

- **On start** the relay reads the file before it listens. It logs
  `restored N rooms (M expired during downtime), snapshot Ns old`, or that
  there was no file, or why it ignored one.
- **While running** it rewrites the file every `SNAPSHOT_INTERVAL_MS` if
  anything changed since the last write. An idle relay writes nothing.
- **On SIGTERM or SIGINT** it stops reading from sockets, writes a final
  snapshot and exits 0. Nothing is lost on a normal stop. If that write fails
  it exits 1.
- **Writes are atomic**: `<file>.tmp` in the same directory, fsync, rename.
  The file is mode 0600, because it holds the seat tokens.
- **A file it cannot use** (another `PROTOCOL_VERSION` or format, damaged) is
  moved to `<file>.rejected` and the relay starts empty. It never refuses to
  start because of the file. One unusable room in an otherwise good file is
  left out and logged.
- **A write that fails** (volume full or read-only) is logged and retried at
  the next interval. The relay keeps serving; only the protection is gone.

What the container needs:

| Need                  | Value                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Writable directory    | The directory of `STATE_FILE`, `/data`. Nothing else is written; keep the root filesystem read-only         |
| Volume                | ReadWriteOnce, 1 GiB is ample: the file is about 9 KB per room, and twice that during a write               |
| Ownership             | The relay runs as uid and gid 1000. Set `fsGroup: 1000` so the volume is writable                           |
| Replicas and strategy | One replica, `Recreate`. Two relays must never share the file                                               |
| Shutdown time         | The final write takes about 0.1 s at 1,000 rooms. The default `terminationGracePeriodSeconds: 30` is plenty |
| Probes                | Unchanged: `GET /healthz`. The file is loaded before the port opens, so "ready" means rooms are back        |

`/healthz` gains a `snapshot` field with the last write: `savedAt`, `bytes`,
`rooms`, `serializeMs`, `maxBlockMs` and `writeMs`. It is `null` until the first
write.

**Measured** on 2026-11-20 with the load test above (1,000 rooms, 4,000
players, 8 KB of state per room, a move per room every 5 s), same machine:

|                                               | Without `STATE_FILE` |          With, every 5 s |
| --------------------------------------------- | -------------------: | -----------------------: |
| Snapshot size                                 |                    — | 9.3 MB (9,255,059 bytes) |
| Time to serialise, total                      |                    — |                    32 ms |
| Longest single pause of the relay             |                    — |                     6 ms |
| Time to write and fsync (off the main thread) |                    — |                    51 ms |
| Latency p50 / p99                             |         0.5 / 1.1 ms |             0.5 / 3.0 ms |
| Relay CPU (one core)                          |                   9% |                      10% |
| Relay memory, peak                            |               155 MB |                   176 MB |

Serialising is done a few rooms at a time, so the relay never stops for the
whole 32 ms. Size and time grow in step with rooms and state size; at the
homelab's 50 rooms the file is under half a megabyte. The disk was a local
NVMe drive; fsync on a Longhorn volume will be slower, which lengthens only
the write, not the pause.

**What is lost**, and when:

| Event                                  | Lost                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Restart (deploy, rollout), node drain  | With `STATE_FILE`: nothing, a pause for as long as the relay is away. Without it: every room   |
| Crash, OOM kill, node failure          | Moves, joins and new rooms since the last write: at most `SNAPSHOT_INTERVAL_MS` plus one write |
| Deploy that changes `PROTOCOL_VERSION` | Every room. The site must be deployed with it anyway                                           |
| Relay down for more than 30 minutes    | Rooms nobody was in; then every room, since expiry counts the downtime                         |
| Volume lost or file deleted            | Every room                                                                                     |

Two notes on that table:

- A `PROTOCOL_VERSION` change ends every room only in the one-relay layout. With
  one relay per version the old site keeps talking to the old relay, which has
  the old protocol and its own rooms.
- A drain is not saved in the file. A relay that restarts while draining reads
  `LIVE_FILE` again and drains again.

**One file per relay.** "Two relays must never share the file" matters for real
with one relay per version, because several relays run at once. Each would
need its own `STATE_FILE` on its own volume. `deploy/relay.template.yaml` sets no
`STATE_FILE` and mounts no volume: its only mount is the read-only `relay-live`
ConfigMap, and the root filesystem is read-only. So today's per-version relays
keep rooms in memory only. A pod restart or a node failure ends every room on
that relay, and a draining relay does not survive one either. Adding state
files there means a per-version volume, and removing it with the relay.

### Client IP behind the tunnel

The relay caps connections per client IP (`MAX_CONN_PER_IP`), so it has to know
the player's real address. Without settings it uses the TCP peer, which behind
the tunnel is always Traefik.

Observed on 2026-11-20 on this exact path (Cloudflare, cloudflared, Traefik,
pod), the pod receives:

```
X-Forwarded-For:  <real client>, 10.42.0.40     # last entry: the cloudflared pod
Cf-Connecting-Ip: <real client>
```

So the last `X-Forwarded-For` entry, which is what `TRUST_PROXY=1` takes, is a
cloudflared pod. Every player would count as one of the two cloudflared pods,
and the cap of 32 would hold the whole site to about 64 connections.

The relay reads the client IP in this order:

1. `CLIENT_IP_HEADER=<name>`: that request header, verbatim. Production uses
   `cf-connecting-ip`, which Cloudflare sets on every request and overwrites if
   the client sent one.
2. `TRUST_PROXY=<n>`: the `n`-th `X-Forwarded-For` entry from the right, for
   `n` proxies you control. `TRUST_PROXY=2` also gives the real client on this
   path, but it breaks silently if a hop is added or removed. If the header has
   fewer than `n` entries, none are trusted. `TRUST_PROXY=1` keeps its old
   meaning: exactly one proxy, the last entry.
3. Otherwise, or when the chosen header is missing: the TCP peer address.

**`CLIENT_IP_HEADER` is only safe because the relay can be reached only through
Cloudflare.** Any client can send a `Cf-Connecting-Ip` header; only Cloudflare
replaces it. Anyone who reaches Traefik or the relay without passing through
Cloudflare picks their own IP for the cap, and so escapes it. With no ports
open at home, that should mean only clients inside the home network or the
cluster; the homelab repo should keep it that way. If the relay ever gets
another way in (a LAN route in Traefik, a NodePort, a VPS with port 443 open to
the internet), restrict that path to Cloudflare's addresses or switch to
`TRUST_PROXY` with the right hop count.

### Site configuration

Two values are baked into the build, so changing either means rebuilding the
site:

- `NEXT_PUBLIC_RELAY_URL` (build arg): `wss://games-relay.wijma.cloud/ws`, or
  `wss://games-relay.wijma.cloud/<version>/ws` for a release once
  `RELAY_PER_VERSION` is `true`.
- `SITE_VERSION` (build arg, becomes `NEXT_PUBLIC_SITE_VERSION`): the release
  version, `sha-<short>` or `pr-<n>-<sha>`. `dev` when unset.

From that and the version in the root `package.json` the build makes the name
of the release for Crime or Die, such as `0.9.0` or `0.8.0-pr-123`:
`apps/web/src/release.ts`. There is nothing to set for it.

The versioned address is what pairs a site version with its relay: that site
only ever connects to the relay of its own version.

The site image's nginx (`apps/web/nginx.conf`) serves directory URLs
(`/tic-tac-toe/`, and redirects `/tic-tac-toe` to it with a relative
`Location`), caches `/_next/static/*` for a year as immutable, sends
`Cache-Control: no-cache` for everything else so a deploy is seen on reload,
answers unknown paths with the export's `404.html`, and serves `/healthz`.

#### The service worker

`next build` is followed by `apps/web/scripts/make-sw.mjs`. It writes two files
into the export:

- `version.json`: `{ "version": ..., "builtAt": ... }` of this build.
- `sw.js`: `apps/web/sw.template.js` with the version and the list of every
  file of the export (except `sw.js`, `version.json` and source maps) filled in.

**`sw.js` and `version.json` must stay `Cache-Control: no-cache`.** They do today
(the `location /` rule). The browser checks `sw.js` for a new worker, and the
page reads `version.json` to learn the newest version. A long cache on either
would hide a release.

What the worker does:

- It fills a cache `site-<version>` with the whole precache list when it installs.
  It caches nothing else at runtime.
- It then checks that the `/` it cached carries its own version (the
  `<meta name="site-version">` tag). During a rolling update a new worker can
  come from a new pod while `/` comes from an old one. If the version differs,
  the cache is deleted and the install fails.
- An install that fails (a file is missing, or the version check) leaves the old
  worker in place and the browser retries later.
- A new worker waits until a page asks it to take over. It does not
  take over a tab that is in a game.
- Any error in its fetch handler falls back to a plain network request, so a
  broken handler does not break the site.

How it answers a same-origin GET (`apps/web/sw/route.js`):

| Request                       | Answered from                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `/sw.js`, `/version.json`     | Not intercepted: always from the network                                                  |
| `/_next/static/*` (hashed)    | Any cached version that has the file, else the network                                    |
| Everything else (pages, data) | The cache of the pinned version if the browser has a room, else this worker's own version |
| Not GET, or another origin    | Not intercepted                                                                           |

Offline, a page load that is not cached gets the cached home page.

**The room mark.** While the browser is in a live room, the shell
(`packages/react/src/room-mark.ts`) writes `games:active:<gameId>` in
`localStorage` about once a minute. The value is the time. It removes the key
when the room is left or closed. The page counts a key only if it is under 75
minutes old. That is "the browser has a room".

**The pin.** The page (`apps/web/src/updater.ts`) keeps a pin in the `site-meta`
cache while the browser has a room. The pin names the site version the page
runs. With a pin the worker serves pages from that version's cache, also after
a newer worker took over. Without a room there is no pin, and a page that finds
a newer version in `version.json` reloads into it.

**A page in use never goes away by itself.** Fetching a new version takes
seconds, and by then somebody can be busy with the page they opened. As soon as
there was a touch, a key or a scroll wheel, the page keeps the files it has and
shows a slip: "A new version is out", with **Reload** and **Later**
(`SiteUpdater.tsx`). The new worker waits meanwhile. The next page load takes the
new version at once. This also goes for a PR preview, where a room does not hold
the version.

**The 75-minute hold.** A browser with a room stays on its version until 75
minutes after **this browser first saw** the newer version. It keeps that time
in `localStorage` (`games:update-seen`). The 75 minutes are the hour the old
relay drains plus 15 minutes. `builtAt` in `version.json` is for people to read
and does not count. A browser first sees a new version on its next check, so
its 75 minutes start then, not at the release. The worker also bounds a pin: it
does not serve a cache for more than 75 minutes after it first saw the cache
superseded. After that nobody is held back, and caches that old are deleted by
the next worker that activates. A tab that is open inside a game is never
reloaded by the updater; the next page load after the hold moves it.

**A bad worker or a bad build.** The page checks `version.json` on load, when the
tab comes back to the front after more than a minute, and every 5 minutes.
Shipping a new build is the way out:

- A browser without a room moves to the new build on its next check. A tab that
  is showing and was not touched reloads itself; one in use shows the slip. A
  hidden tab does that when it comes back to the front.
- A browser with a room moves on the first page load more than 75 minutes after
  it first saw the new version.
- The **Reload** button on the "New version" screen forgets the remembered room
  (`games:last:<gameId>`) and reloads. It leaves `games:active:<gameId>` alone,
  so a live room in another tab of the same browser is not broken. In that
  case the tab stays on the old site until that room ends or 75 minutes pass.
- If an update is due and no new worker shows up, or the new worker fails to
  install or does not take over within 4 seconds, the page unregisters the
  worker and reloads from the network. That page registers a fresh worker.
- By hand, in one browser: unregister the worker and clear the site's storage
  in the browser's developer tools.

A site that has never loaded before gets the network version with no worker.

## Preview deployments

Any open PR from a branch in this repo can get its own copy of the site and
relay, like Vercel's previews. The homelab's Argo CD ApplicationSet (pull
request generator) deploys them; this repo builds the images.

**To get one, add the `preview` label to the PR.** Once the images are
built, a comment on the PR gives the addresses:

| Piece | Address                                   |
| ----- | ----------------------------------------- |
| Site  | `https://games-pr-<n>.wijma.cloud`        |
| Relay | `wss://games-relay-pr-<n>.wijma.cloud/ws` |

A preview builds the same games as a release: everything in
`apps/web/src/catalog.ts`. There is no separate list of unreleased games. To
try a game before it ships, keep it out of the catalog on its branch.

`<n>` is the PR number. Each preview has its own relay with its own empty
rooms, so it can't break games on the real site. A preview is not affected by
per-version relays: it is one relay, started without `RELAY_VERSION`, serving
plain `/ws`.

**Previews update at once.** A preview is one relay, restarted on every deploy,
so no old relay keeps old rooms alive. The release hold and pin (see "The
service worker") would only keep a tester on stale code, so a build whose
version starts with `pr-` has neither: when `version.json` shows a newer
version, the page moves to it on load, on coming back to the front and on the
poll, with or without a room, and the worker never serves a pinned old version.

**When it updates.** Every push to a labelled PR builds both images from the
PR's head commit and updates the comment. Argo CD polls, so the new commit goes
live about 3 to 5 minutes after the comment changes. A new push cancels a build
that is still running.

**No tests.** A preview does not run or wait for the checks, so it is live as
soon as possible, even when a test fails. The PR's own CI run has the tests: see
[testing.md](testing.md).

**When it is deleted.** Removing the label, closing the PR or merging it
deletes the preview (Argo CD stops seeing the PR), and the comment says so.
Closing or merging also deletes the PR's images from GHCR. Removing the label
keeps them, so adding it back on the same commit is quick.

**Which previews stay on.** Every preview is two pods, and the cluster has a
fixed number of places for pods. On 2026-12-26 it was full with 73 previews:
newer ones did not start, and jobs of other apps failed. So old previews are
switched off by themselves: the `preview` label is removed and the comment says
why. A preview starts with the last push, or with the last time the PR got the
label, whichever is later.

| Rule                 | What happens                                                                      |
| -------------------- | --------------------------------------------------------------------------------- |
| **Newest 10**        | When a new preview is built, the ones beyond the newest 10 go off                 |
| **7 days**           | A preview goes off 7 days after it started                                        |
| `preview-keep` label | The preview stays until the PR is merged or closed, and does not count for the 10 |

- `preview-keep` does not start a preview: the PR needs `preview` too.
- **To bring a preview back,** add `preview` again. It gets the same address, so
  what the browser saved there (worlds, settings) is found again, unless the
  browser cleared it. Export a world to a file to be sure.
- Do not put `preview-keep` on many PRs: nothing limits how many there are.

**Security.** A preview runs the PR's code in the homelab cluster under
`wijma.cloud`, and the repo is public. Two things gate it:

- Only collaborators can add labels, so nobody else can start a preview.
- PRs from forks are ignored completely, label or not. The workflows use
  `pull_request`, never `pull_request_target`, so fork code would never get a
  token that can push images or write to the repo anyway.

Review a PR's changes before you label it, and remember that every later push
deploys too.

### Images and the contract with the homelab

| Image                          | Tag                 | Built with                                                      |
| ------------------------------ | ------------------- | --------------------------------------------------------------- |
| `ghcr.io/ianwijma/games-web`   | `pr-<n>-<head sha>` | `NEXT_PUBLIC_RELAY_URL=wss://games-relay-pr-<n>.wijma.cloud/ws` |
| `ghcr.io/ianwijma/games-relay` | `pr-<n>-<head sha>` |                                                                 |

`<head sha>` is the full 40-character SHA of the PR's head commit
(`github.event.pull_request.head.sha`), not the merge commit. The
ApplicationSet builds the same tag from its `{{number}}` and `{{head_sha}}`
parameters, so changing the format, the hostnames or the label name means
changing the homelab repo at the same time.

Preview images are built without a provenance attestation, so each tag is
exactly one package version, and with a `cloud.wijma.games.preview=pr-<n>`
label, so a preview's digest never equals a `develop` image built from the
same commit. Cleanup deletes only versions whose tags are all `pr-<n>-*`;
`sha-*`, `develop`, release (`X.Y.Z`) and untagged versions are never touched. Older commits'
`pr-<n>-*` tags stay until the PR closes.

### Workflows

| File                                   | Runs on                                                                   | Does                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `.github/workflows/preview.yml`        | `pull_request`: opened, synchronize, reopened, labeled, unlabeled, closed | Builds and pushes both images, keeps the sticky comment, deletes `pr-<n>-*` versions on close      |
| `.github/workflows/preview-expiry.yml` | After every Preview run, daily at 04:17 UTC, and by hand                  | Runs `scripts/preview-cleanup.mjs`, see "Which previews stay on" (`MAX_PREVIEWS`, `MAX_AGE_DAYS`). |
| `.github/workflows/ci.yml`             | Every PR, pushes to `main` and `develop`, and `workflow_call`             | The checks and tests. Previews do not wait for them; `release.yml` does                            |
| `.github/workflows/crime-or-die.yml`   | A PR that can change that game, and `ci.yml` after a merge                | The tests of Crime or Die, on four machines. See [testing.md](testing.md)                          |
| `.github/workflows/engines.yml`        | A PR that changes a Rust engine, and `ci.yml` after a merge               | Builds the engines again and compares them with the files in git                                   |
| `.github/actions/build-image`          | Used by `images.yml`, `preview.yml` and `release.yml`                     | Builds and pushes one image                                                                        |

Run the expiry by hand from the Actions tab; the dry-run box is ticked by
default and only lists what would be switched off. A label removed by the expiry
workflow does not trigger `preview.yml` (GitHub does not start workflows from
`GITHUB_TOKEN` events), so the expiry workflow writes the comment itself.

The limit is not a job in `preview.yml`, because a PR runs that file from its own
branch: a branch from before a change does not have it. `workflow_run` always
uses the file on `develop`. It never checks out a PR's code.

**Deleting images needs no setup.** The cleanup deletes package versions with
the workflow's `GITHUB_TOKEN` (`packages: write`), which needs this repo to
have the Admin role on each package. It already has it: both packages were
first published by this repo's workflows, and a test PR's cleanup on
2026-11-20 deleted its versions with no extra setup. If a package is ever
recreated another way and the cleanup fails with 403 or 404, open the
package's settings, "Manage Actions access", and give this repo the Admin
role.

## Replacing the relay at a release

Built, and not running in production yet (see the status at the top). It runs
once the homelab is migrated and `RELAY_PER_VERSION` is `true`. Until then a
release restarts the one relay (see "Rolling out a change", the fallback).

A stable release **adds** a relay for the new version. The relay that was live
keeps its games for one hour, then closes. The pieces: the `drain` call in
`relay-core` (`Hub.drain`), the live file, the notice in the shell, and the site
that is pinned to its relay. How they fit is in
[architecture.md](architecture.md), "Replacing the relay". The homelab side is
in [deploy/README.md](../deploy/README.md).

### What each room gets

On a relay that is draining:

| Room or visitor                              | What happens                                                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Create or join                               | Refused with "a new version is out: reload the page". The page shows a Reload button                             |
| Lobby (not started)                          | Closed at once. Players see "New version" and Reload                                                             |
| Game in progress                             | Keeps running. Every player gets a notice with the time left                                                     |
| A game that goes back to the lobby           | The room is closed at that moment                                                                                |
| A player who reloads inside a game           | Gets the same seat back (`resume` still works), if the page is the old site (see below)                          |
| Every room left at the deadline              | Closed                                                                                                           |
| A player whose link drops after the deadline | No retry loop. A failed reconnect, a lost link, `room-not-found` or `bad-token` ends on the "New version" screen |

"In progress" means: a locked room for a turn-based game, any phase except
"lobby" for a real-time game.

The notice is shown when the player learns of the drain, then at 50, 40, 30,
20, 15, 10, 5, 4, 3, 2 and 1 minutes left. **Dismiss** or a swipe up hides it;
the next one still comes. A tab that was asleep shows only the next notice when
it wakes, not the ones it missed.

### Timeline

`T` is the time the Deploy job runs.

| When                           | What                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `T`                            | Deploy writes the new relay and `live.json`: new version `live`, the old one `draining` until `T` + 60 min              |
| A few minutes after            | Argo CD syncs in waves: the new relay (`-1`, it waits until it is ready), then the site (`0`), then the ConfigMap (`1`) |
| Until the ConfigMap changes    | The old relay is still `live` and serves normally. The new relay is not in the file, so it serves normally too          |
| Up to about a minute, plus 5 s | After the ConfigMap changes it reaches the old pod and its poll reads it. The old relay starts draining                 |
| Until `T` + 60 min             | New visitors get the new site and relay. Browsers with a room stay on the old site and relay                            |
| `T` + 60 min                   | The old relay closes every room it has left                                                                             |
| About `T` + 75 min             | A browser with a room is no longer held on the old site. Its 75 minutes count from when it first saw the new version    |
| The next release               | Deploy deletes the old relay's files, and Argo CD removes the pod                                                       |

The pointer moves last, so the old relay keeps serving until the new relay and
the new site are up. If the new relay never gets ready, Argo CD stops there and
production stays on the old version. After the pointer moved, the site has
already rolled, so a player who presses Reload gets the new site.

Several releases within the hour: the earlier ones keep their own time in
`draining`. Several relays drain side by side, each on its own deadline.

### The live file

Each per-version relay reads `LIVE_FILE` (a ConfigMap, `live.json`) at start and
every `LIVE_POLL_MS`. It compares the file with its own `RELAY_VERSION`:

```json
{ "live": "0.2.5", "draining": { "0.2.4": "2026-12-03T21:40:00Z" } }
```

| The file says about this relay's version | The relay is                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| It is `live`                             | **Live.** No drain. A drain it had is called off: it logs "live again"                     |
| It is under `draining`, with a time      | **Draining** until that time. A time in the past closes every room now                     |
| Not mentioned (not `live`, not listed)   | **Normal.** It serves as usual. A new relay is in this state until the pointer moves to it |

Only a `draining` entry with the relay's own version makes it drain. Deploy
deletes a relay once its time is over, so an old relay that nothing mentions
does not occur.

A file the relay cannot use is ignored: it is not readable, not JSON, has no
string `live`, has a `draining` that is not an object, or has a bad time. The
relay changes nothing and logs `relay: live file ignored, nothing changed:
<reason>` once for each reason. That is why the migration starts the file without
a `live`: every relay keeps serving normally until the first release writes it.

The file is a directory mount, so a new `live.json` reaches a running pod
without a restart.

### Watching it

`GET https://games-relay.wijma.cloud/<version>/healthz`, one per relay:

| Field                         | Meaning                                                       |
| ----------------------------- | ------------------------------------------------------------- |
| `version`                     | The relay's `RELAY_VERSION`; `null` without one               |
| `draining`                    | `null` while live; the deadline as an ISO time while draining |
| `rooms`, `peers`, `connected` | As before                                                     |

The relay logs `relay: draining until <time>` when it starts or its time changes.
The old single relay answers on plain `/healthz` and has `version: null`.

### What is lost

| Case                                                     | Lost                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------- |
| A game ends before the deadline                          | Nothing                                                        |
| A game is still running at the deadline                  | The game: its room is closed                                   |
| A lobby is open at the release                           | The lobby: closed at once. Players reload into the new version |
| A browser without a service worker reloads inside a game | That game: the reload lands on the new site, which has no seat |
| A per-version relay restarts or its node fails           | Every room on that relay. The template sets no `STATE_FILE`    |
| A release is reverted                                    | Every room on the reverted version's relay                     |

## Rolling out a change

A stable release deploys: the Release workflow changes the homelab repo, and
Argo CD rolls it out ([releasing.md](releasing.md)). Merging to `develop` only
publishes `sha-…` images. Both images get the release version, also when only
the site changed.

**With one relay per version** (once the homelab is migrated):

1. **Site** (UI, a new game): the release adds a relay and rolls the site.
   Browsers with a room keep the old site until their game ends or for at most
   75 minutes after the browser first sees the new version. Everyone else
   gets the new site on load. The new relay's
   `ALLOWED_GAMES` is the catalog's games, so a new game is allowed by the
   release that ships it. The old relays keep the list they started with.
2. **A game's state or action shape changed**: bump that game's `version`.
   Rooms refuse to mix versions. Old and new tabs meet in no room, because each
   site version talks to its own relay, but the bump still protects a rollback.
3. **Relay**: nothing restarts and no game pauses. The old relay drains for an
   hour ("Replacing the relay at a release"). Keep one replica and `Recreate`
   for each relay: the rooms live in one process.
4. **Protocol change** (`PROTOCOL_VERSION`): bump it for anything not backwards
   compatible. It no longer ends the rooms in progress. The old site keeps
   talking to the old relay, which still speaks the old protocol. A page that is
   too old for a relay gets "A new version is out. Reload to keep playing."
5. **Rollback**: revert the `Games: deploy vX.Y.Z` commit in the homelab repo
   ([releasing.md](releasing.md), "Roll back"). Rooms on the reverted version's
   relay end.

**Fallback, with one relay** (the layout until the homelab is migrated, and
today's production). Every stable release restarts the relay (3 below), also
when only the site changed.

1. **Site** (UI, a new game): players in a game keep playing on the old code
   until they reload. The release sets the relay's `ALLOWED_GAMES` in the
   homelab repo to the games in the catalog, so a new game is allowed by the
   release that ships it ([releasing.md](releasing.md), "Deployment").
2. **A game's state or action shape changed**: bump that game's `version`.
   Rooms refuse to mix versions, so old tabs get "refresh to update" on their
   next join instead of corrupting a game.
3. **Relay**: with `STATE_FILE` set, a restart pauses every game for as long
   as the pod takes to come back, and then they continue. Players see
   "reconnecting". Keep the `Recreate` strategy: a rolling update would start
   the new pod before the old one has written its final snapshot. Without
   `STATE_FILE`, which is production today, a restart ends every room.
4. **Protocol change** (`PROTOCOL_VERSION`): deploy the relay and the site
   together. Old tabs are refused with a clear error and must reload. **This
   ends every open room**: the new relay ignores the old state file. Deploy it
   when `/healthz` shows few rooms.
5. **Rollback**: revert the `Games: deploy vX.Y.Z` commit in the homelab repo,
   or pin any earlier `X.Y.Z` or `sha-…` tag by hand. Nothing to migrate. A
   relay from before the state file ignores it and starts empty.

### Enabling Boxed In

Boxed In is the first real-time game. It needs a relay that knows the optional
`realtimePhase` field on `commit` (no `PROTOCOL_VERSION` change), and it is
only safe to play with `STATE_FILE` set.

**State today:** production does not set `STATE_FILE`, and `boxed-in` is
already in its `ALLOWED_GAMES`. So a relay restart there ends every Boxed In
round. The per-version relay template sets no `STATE_FILE` either. The steps
below are the advice; they have not been followed. Do these in order:

1. **Deploy a relay that knows the new field first.** The game is not in the
   catalog yet, so the site does not show it and the release leaves `boxed-in`
   out of `ALLOWED_GAMES`.
2. **Check that it saves to a file.** `STATE_FILE` is set and the volume is
   writable. Open `/healthz`: `snapshot.savedAt` must move while a room is open.
3. **Only then** release the site with the game in the catalog: that release
   also adds `boxed-in` to `ALLOWED_GAMES`.
4. **Rollback:** switch the game off first (release without `boxed-in` in the
   catalog, or take it out of `ALLOWED_GAMES` in the homelab repo by hand),
   then go back to an older relay. An older relay does not
   know the field and would not lock or watch a real-time room.

Without `STATE_FILE`, a relay restart ends every Boxed In round. After a relay
crash a round returns to the last file save, which can be several seconds old.

## How much server does it need?

### Measured

Run with `npm run loadtest -w @games/relay` on 2026-11-18. One relay
process, real WebSocket clients, all on one machine (Ryzen 9 7945HX), over
loopback, no TLS and no proxy. Latency is from a player's move leaving the
client to the resulting view arriving back.

**Turn-based** (4 players per room, 8 KB of game state, each room makes a move
every 5 seconds on average, which is brisk):

| Rooms | Players | Relay memory | Relay CPU (one core) | Outbound traffic | Latency p50 / p99 |
| ----: | ------: | -----------: | -------------------: | ---------------: | ----------------: |
|   100 |     400 |        89 MB |                   3% |         2 Mbit/s |      1.1 / 5.8 ms |
| 1,000 |   4,000 |       151 MB |                  10% |        20 Mbit/s |      0.6 / 1.3 ms |
| 5,000 |  20,000 |       409 MB |                  41% |       101 Mbit/s |       0.6 / 88 ms |

A 10,000-room run did not finish connecting within the time limit on this
machine, so there is no figure for it.

**Real-time** (8 players per room, 20 snapshots a second of 1 KB each, inputs
at 20 a second). This is the relay carrying that traffic shape, measured before
`@games/realtime` was built; it is not a measurement of Boxed In:

| Rooms | Players | Relay memory | Relay CPU (one core) | Outbound traffic | Latency p50 / p99 |
| ----: | ------: | -----------: | -------------------: | ---------------: | ----------------: |
|    50 |     400 |       115 MB |                  22% |        68 Mbit/s |      0.3 / 1.1 ms |
|   200 |   1,600 |       129 MB |                  82% |       270 Mbit/s |      1.9 / 5.5 ms |

### Where it breaks

Run with `npm run ramp -w @games/relay` on 2026-11-18, same machine and
conditions. The ramp adds rooms in steps, each step from its own client
process, until connections fail or latency passes one second.

**Turn-based rooms being played** (4 players, 8 KB state, a move every 5 s,
1,000 rooms added per step):

|  Rooms | Players | Relay memory | Relay CPU | Outbound traffic | p99 latency | Result                                                                 |
| -----: | ------: | -----------: | --------: | ---------------: | ----------: | ---------------------------------------------------------------------- |
|  5,000 |  20,000 |       390 MB |       34% |       102 Mbit/s |        2 ms | Fine                                                                   |
| 10,000 |  40,000 |       577 MB |       78% |       204 Mbit/s |        5 ms | Fine                                                                   |
| 13,000 |  52,000 |       685 MB |      109% |       263 Mbit/s |       14 ms | Fine, but the main thread is nearly full                               |
| 16,000 |  64,000 |       801 MB |      131% |       327 Mbit/s |       36 ms | Last step that held. New players took 10 s to get in.                  |
| 17,000 |       — |       841 MB |      151% |                — |    1,760 ms | **Failed**: 229 players could not join within 20 s, median move 381 ms |

CPU above 100% is the relay's main thread at its limit plus garbage collection
and network threads. Before the failure, single steps at 3,000, 6,000, 11,000
and 15,000 rooms showed a p99 of 115 to 929 ms while the next step's clients
were connecting, so a burst of joins is felt by players already in a game.

**Idle connections** (rooms open, nobody moving, 2,500 rooms added per step):
260,000 connections in 65,000 rooms held with no failures at 1.4 GB of relay
memory, about 5 KB per connection. The step after that stalled and the test was
stopped by its time limit without reporting why, so the idle ceiling is "at
least 260,000", and the cause of the stall is not known.

What this means:

- **The limit is CPU on one thread, reached at about 16,000 active turn-based
  rooms**, long after a home uplink would have run out.
- **The default room cap of 10,000 sits below the breaking point**, at 78% CPU.
  That is a sensible place for it. Raise `MAX_ROOMS` only with these numbers
  repeated on the real server.
- **It fails softly**: joins slow down and time out; rooms already playing kept
  going and no connection was dropped.

### What the numbers say

- **Memory is not the constraint.** About 65 MB for the empty process plus
  roughly 70 KB per turn-based room. A thousand rooms fit in a quarter of a
  gigabyte.
- **CPU is not the constraint for turn-based games.** About 8% of one core per
  thousand rooms. The relay is single-threaded, so one process tops out
  somewhere near ten thousand turn-based rooms.
- **Upload bandwidth is the constraint.** Every move sends each player their
  full view. At the test's sizes that is about 20 kbit/s per room, so a home
  connection with 40 Mbit/s of upload carries about 2,000 turn-based rooms and
  nothing else.
- **Real-time is a different scale.** About 1.35 Mbit/s and 0.4% of a core per
  8-player room. One process handles about 200 rooms; a 40 Mbit/s home uplink
  handles about 30.

### Specifications

Sized with about twice the measured need. "Rooms" means rooms being played at
the same moment, not rooms created per day.

**Turn-based games**

| Concurrent rooms | Players | CPU                        | Memory limit | Upload needed | Where                                                     |
| ---------------: | ------: | -------------------------- | -----------: | ------------: | --------------------------------------------------------- |
|         up to 50 |     200 | 1 shared vCPU              |       256 MB |      2 Mbit/s | Homelab                                                   |
|        up to 500 |   2,000 | 1 vCPU                     |       512 MB |     20 Mbit/s | Homelab with a good uplink                                |
|      up to 2,000 |   8,000 | 1 dedicated vCPU           |         1 GB |     80 Mbit/s | VPS                                                       |
|      up to 5,000 |  20,000 | 2 vCPU (relay + TLS proxy) |         2 GB |    200 Mbit/s | VPS                                                       |
|             more |         |                            |              |               | Several relay processes, rooms routed by code (not built) |

**Real-time games** (in addition to the above)

| Concurrent rooms | Players | CPU              | Memory limit | Upload needed | Where                                          |
| ---------------: | ------: | ---------------- | -----------: | ------------: | ---------------------------------------------- |
|         up to 10 |      80 | 1 shared vCPU    |       256 MB |     30 Mbit/s | Homelab, friends only                          |
|         up to 50 |     400 | 1 dedicated vCPU |       512 MB |    150 Mbit/s | VPS                                            |
|        up to 100 |     800 | 2 vCPU           |       512 MB |    300 Mbit/s | VPS                                            |
|             more |         |                  |              |               | Several processes, and smaller snapshots first |

For a site played by friends and their friends, the first row of each table is
the realistic one: the smallest container the homelab can give.

### What would move these numbers

- **Real games will differ from the test.** State size and move rate are
  per-game. Ohno!'s state (112 cards, 12 players) should be near the 8 KB tested;
  a long board game could be several times larger.
- **TLS and the proxy add CPU** that was not measured here.
- **Game state is compressed by the clients** (0C, protocol 2): commit
  states, full games and views above 1,024 characters go as deflate-raw plus
  base64 inside the JSON frame. The relay does no compression work. A Boxed In
  save of 25.7 KB goes as 9.8 KB, an Ohno! state of 7.2 KB as 1.9 KB.
  Snapshots, actions and controls are not compressed. WebSocket
  `permessage-deflate` stays off.
- **Sending changes instead of full views** is the larger fix for turn-based
  bandwidth, and binary snapshots for real-time. Neither is built.

## Validating

Sizing is only trusted once it is repeated where the relay will run. All of
these use the load test (a fixed load) or the ramp (add rooms until it fails).

| Check                             | How                                                                                                                                 | Pass when                                                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Capacity on the real server**   | Run the load test on the server itself at the planned room count and at twice that                                                  | CPU under 60% of a core, memory under half the limit, p99 under 100 ms, zero errors                                            |
| **Through the real network path** | From outside the home network: `loadtest -- --url wss://games-relay.wijma.cloud/ws --rooms 200`                                     | p99 under 250 ms, zero errors. This is the test that includes the proxy, TLS and the uplink.                                   |
| **Upload limit**                  | `ramp -- --url wss://games-relay.wijma.cloud/ws --step 50` from outside                                                             | Note the room count; it is the real ceiling. Plan for half of it.                                                              |
| **Memory leak**                   | `--seconds 3600` at a moderate room count                                                                                           | Relay memory is flat after the first minutes                                                                                   |
| **Idle connections survive**      | Open a room, do nothing for 10 minutes, then move                                                                                   | The move goes through with no reconnect. Proxies drop idle sockets at 60-100 s; the relay's 25 s ping should prevent it.       |
| **Proxy reload**                  | Reload the proxy config with a game open                                                                                            | The game continues after an automatic reconnect                                                                                |
| **Relay restart**                 | Restart the pod with a game open (`kubectl rollout restart`), then again with `kubectl delete pod --force` mid-game                 | Players see "reconnecting" and are back in the same game within seconds. After the forced kill, at most 5 s of moves are gone. |
| **Real phones**                   | Play one full game on mobile data, lock the phone for a minute mid-game                                                             | You are back in your seat when it unlocks                                                                                      |
| **A real game's cost**            | Once Ohno! is ported, record its actual state size and moves per minute and rerun with `--state-bytes` and `--move-ms` set to match | The specification table is updated with those figures                                                                          |

When running the load test over the internet, the `MAX_CONN_PER_IP` cap applies
to the machine running it. Raise the cap for the test and put it back after.

The two real-time games have their own load tests, which play the real game
through the real relay with 20 players:

- `npm run loadtest:boxed-in -w @games/relay`: Boxed In, the host a headless
  browser (results in `docs/limitations.md`, "Boxed In: measured").
- `npm run loadtest:mine-or-die -w @games/relay`: Mine or Die (2C), a 2,048 tile
  world with a factory of 6,000 or more belts, four runs (10 desktop and 9 phone
  views, then all at radius 4; short names, then the worst legal roster with chat
  and actions), then a 21st client that must be refused. It exits 0 only when
  owner upload is under 2 Mbit/s, no commit is over 64 KB, every guest gets 15
  snapshots a second, the relay refuses nothing for rate and the 21st is refused.
  `--runs mixed-short --window-s 20` makes a short check; results in
  `docs/limitations.md`, "Mine or Die: 20 players, measured (2C)".

### Watching it in production

`GET /healthz` returns the number of rooms, seats and live connections, the
relay's `version` and `draining` time (see "Replacing the relay at a release"),
and, with `STATE_FILE`, the last state-file write. Alert if `snapshot.savedAt`
stops advancing while rooms are being played (only where `STATE_FILE` is set,
which production does not do today). Record
it once a minute together with the container's memory and CPU, and the uplink's
usage. Alert on: the health check failing, memory over 70% of the limit, upload
over 60% of the line. Process-level metrics from the relay itself are not built.

## Not built yet

- Rooms spread over several relay processes. Several relays now run side by
  side, one per site version, but a version has one process and a room never
  moves between relays
- Patches or binary frames. Game state is compressed on the clients (0C);
  snapshots are not
- Per-IP limits on creating rooms and guessing codes
