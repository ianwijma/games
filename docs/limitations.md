# Limitations and risks

Researched 2026-11-17. Numbers marked **(checked)** were read from the linked
page that day. Numbers marked **(recalled)** are from memory; verify them before
a decision depends on one.

## Ranked: what will actually hurt

| #   | Risk                                              | When it bites                                     | What to do                                                                |
| --- | ------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Binary assets bloat git, permanently              | First game with real sprites or audio (Soap Tank) | Size budget now, object storage with a manifest for heavy games           |
| 2   | Proxies drop idle or long-lived WebSockets        | First deploy behind nginx or Cloudflare           | Heartbeat and resumable reconnect (built)                                 |
| 3   | The host model's built-in limits                  | Hidden-information games, mobile hosts, real-time | Know them (below). Server-side authority later.                           |
| 4   | One web app couples every game's build and deploy | Around 10+ games, or the first heavy one          | Games are plain packages. Split a game into its own app when it earns it. |
| 5   | Old cached clients meet a new relay               | Every relay or game deploy                        | Version checks (built). Bump `gameVersion` on state changes.              |
| 6   | Names and artwork of existing games               | Before anything is public                         | See "Names and artwork"                                                   |

## 1. GitHub limits

| Limit                             | Number                                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Repository size                   | 10 GB recommended ceiling **(checked)**                                                                     |
| One file                          | Warning from 1 MB recommended, **blocked at 100 MB** **(checked)**                                          |
| One push                          | 2 GB **(checked)**                                                                                          |
| Pull request diff                 | 300 files, 20,000 lines; 25 images rendered **(checked)**                                                   |
| Git LFS, free plan                | 10 GiB storage and 10 GiB download per month. Every clone and CI checkout counts as download. **(checked)** |
| Actions, private repo, free plan  | About 2,000 minutes a month on 2-core Linux. Public repos and self-hosted runners are free. **(checked)**   |
| Actions cache                     | 10 GB per repo, entries unused for 7 days are evicted **(checked)**                                         |
| Artifacts and Packages, free plan | 500 MB shared **(checked)**                                                                                 |

Sources: [repository limits](https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits),
[LFS billing](https://docs.github.com/en/billing/concepts/product-billing/git-lfs),
[Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions),
[dependency caching](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching).

**Code will never be the problem.** `uno-web` is 724 KB. `open-bubble-tank`, at
91,000 lines of TypeScript, is 20 MB, most of it test fixtures. Thirty games of
code stay far below 1 GB. Only binary files can break the repo.

## 2. Assets

What goes wrong:

- Every version of every binary stays in every clone forever. Removing one
  means rewriting history and force-pushing, which breaks every open worktree.
- Each agent worktree checks the files out again. Ten worktrees of a repo with
  1 GB of assets is 10 GB of disk.
- Two PNGs in `open-bubble-tank/assets/branding` are already 1.1 MB and 1.5 MB.
  Uncompressed exports like these are how it starts.

Policy:

1. **In git, with a budget.** SVG, WebP, Opus, WOFF2 only. No file over 500 KB.
   No game over 20 MB of assets. `scripts/check-assets.mjs` enforces this in CI.
   Three compiled files are allowed as well, by their full names: the engines of
   `packages/chip-pusher` (200 KB), `packages/claw` (137 KB) and `packages/tumble`
   (66 KB). CI builds them again from the Rust source beside them and fails when
   the bytes differ, so nobody has to trust a file they cannot read. Another one
   needs a place in that job first.
2. **Outside git, with a manifest**, once a game outgrows the budget. Files go
   to object storage under a content hash; the repo commits a small manifest of
   path to hash. Cloudflare R2's free tier is 10 GB with free egress
   **(checked, [pricing](https://developers.cloudflare.com/r2/pricing/))**.
   Self-hosted storage in the homelab works but then your home uplink serves
   every download.
3. **Source art never goes in this repo** (PSD, Aseprite, WAV). Separate storage.
4. **Git LFS is the weakest option.** The download quota is spent by CI and by
   every fresh worktree.
5. **Test fixtures count too.** `open-bubble-tank` has 6.5 MB of JSON fixtures
   in five files. Generate large fixtures in the test, or compress them.

## 3. Build and bundle

- **One Next.js app, one route per game.** Next splits code per route, so a
  game's heavy library stays in that game's chunk, unless something shared
  imports it: a layout, the UI package, or an `index.ts` that re-exports
  everything. Rules: games are loaded with a dynamic import, shared packages
  set `"sideEffects": false`, and a shared package never imports from a game.
- **Coupling.** One type error in one game fails `next build` for the whole
  site, and build time grows with every game. CI on every PR catches the first.
  For the second, and for canvas games that gain nothing from Next, the way out
  is a separate app per game served under its own path. Games are plain React
  packages so that this move is cheap.
- **Static export** means no server features: no rewrites, redirects, headers,
  server actions or default image optimisation
  **(checked, [static exports](https://nextjs.org/docs/app/guides/static-exports))**.
  That is fine while games are client-only and the relay is separate.
- **Packages as source.** Type errors in a shared package surface in whatever
  consumes it, and type-checking is not cached per package the way a build
  would be **(checked, [internal packages](https://turborepo.dev/docs/core-concepts/internal-packages))**.
  Acceptable at this size.
- **npm workspaces.** Chosen because npm ships with Node. Two costs. Every
  dependency is hoisted to the root `node_modules`, so a package can import
  something it never declared and it works until that package is built alone
  (the relay's Docker image, a split-out game). And each worktree gets a full
  copy of `node_modules`, about 830 MB, where pnpm would share one store.
  Also: npm 9 and 10 crash when resolving this dependency tree from scratch
  ("Cannot read properties of null (reading 'edgesOut')", seen 2026-11-18).
  Installing from the committed `package-lock.json` works on all of them. If
  the lockfile ever has to be regenerated, use `npx npm@11 install`.
- **Shallow CI checkouts** make `turbo --affected` treat everything as changed.
  Use full history with `filter: blob:none`
  **(checked, [turbo run](https://turborepo.dev/docs/reference/run))**.

## 4. Size and speed for players

- A reasonable budget is 150-200 KB of gzipped JavaScript before assets
  **(recalled)**. React and the Next runtime take roughly 100 KB of that
  **(recalled; read the real figure from `next build` output)**.
- The netcode packages have no dependencies, so they add only their own code.
- Effect in a client bundle: its own published figures are about 7 KB minimal
  to about 20 KB with Stream and Schema, gzipped, for v4
  **(checked, vendor figures: [v4 beta post](https://effect.website/blog/releases/effect/40-beta))**.
  Affordable, but it is paid by every game page that imports it.
- Turn-based sync sends each player their full view on every change. Fine for
  card games (a few KB). A game with large state (game 6 in the catalog) will
  want patches instead; that is a runtime change, not a protocol change.
- One message is capped at 256 KB, checkpoint included.

## 5. Limits of the host model

These come with "one player's browser is the authority" and no library removes
them.

- **The host can cheat.** Full state, including other players' hidden cards, is
  in the host's memory. This is better than `uno-web` today, where every player
  has it, but it is a friends-only trust model. Public or competitive play needs
  the rules to run on the server (catalog games 3 and 7).
- **Two hops.** A player's action goes player → relay → host → relay → player.
  Fine for turn-based. For real-time, every non-host player sees roughly double
  the latency of a dedicated server, and the host has an advantage. What
  `@games/realtime` does about it:
  - Your own movement is shown at once (`predict`) and corrected quietly.
  - Other players are drawn 100 ms behind the newest snapshot, smoothed.
  - Your shot shows at once; the host rewinds targets to what you were shown,
    up to 0.5 s (`HISTORY_MS`).
  - It does not remove the delay, and the host still sees everything first.
- **Hidden tabs and phones.** Browsers throttle timers in background tabs and
  phones suspend pages entirely. The turn-based host is driven only by incoming
  messages and relay alarms, so throttling does not stall it, and a suspended
  phone simply drops and the relay migrates. A real-time host whose tab is
  hidden hands the role to a player whose tab is in front, or stops simulating
  if there is none. A host that freezes with its socket alive is replaced by
  the relay's watchdog after 3 s; each further frozen successor costs 3 s more.
  The handoff is tested on a fake clock only. **Verify it on real phones before
  you rely on it** (plan task P3, not done yet).
- **Migration is not free in real-time.** The new host replays at most 0.5 s of
  play, normally about 0.25 s, and a pickup or knock-out inside that window can
  be undone. Everyone sees "Waiting..." and then "Switching host..." until the
  full-game message arrives (up to 48,000 bytes). If nobody can host, the game
  pauses until someone returns.
- **An action can be lost with its host.** If the host dies after receiving an
  action but before committing it, the player's client resends it to the new
  host. This is built and tested, but it is why actions carry sequence numbers.
- **The relay is a single point of failure.** While it is down nobody can
  play. With `STATE_FILE` set it writes its rooms to a file and a restart is a
  pause of a few seconds (see "Surviving a relay restart" in
  [architecture.md](architecture.md)). What is still lost:
  - After a **crash** (not a normal stop), the moves, joins and new rooms since
    the last write, at most `SNAPSHOT_INTERVAL_MS` (5 s) plus one write. A
    player who joined in that window is told the seat is gone.
  - Every room, when the relay is deployed with a new `PROTOCOL_VERSION` or
    snapshot format, or when the file is lost or damaged.
  - Rooms whose 30 minutes without players ran out while the relay was down.
  - Messages in flight. Actions are resent, so in turn-based games nothing is
    missed; a real-time game drops back to its last checkpoint (after a crash,
    to the last file save, which can be several seconds old).
    The file is one JSON document rewritten whole, about 9 KB per room at 8 KB
    of game state. That suits thousands of rooms on one relay, not more, and
    one file means one relay process.

## 6. Hosting the relay at home

- **Idle timeouts.** nginx closes a proxied WebSocket after 60 s without data
  **(checked, [nginx](https://nginx.org/en/docs/http/websocket.html))**.
  Cloudflare's proxy closes after about 100 s idle and also whenever it restarts
  its own servers **(checked for restarts, [Cloudflare](https://developers.cloudflare.com/network/websockets/))**.
  Caddy closes WebSockets on every config reload unless `stream_close_delay` is
  set **(checked, [Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy))**.
  The relay pings every 25 s and clients reconnect and resume their seat.
- **Capacity.** One Node process holds tens of thousands of idle sockets
  **(recalled)**. Turn-based traffic is negligible. Raise the open-file limit
  before worrying about anything else.
- **Abuse.** The relay has an origin allowlist, a per-IP connection cap, a
  per-connection rate limit and a message size cap. It has no accounts. Anyone
  who can load the site can create rooms. Invite codes have about 730 million
  combinations; guessing one is impractical only as long as join attempts are
  rate-limited per IP, which the per-IP cap only partly does.
- **Home network.** CG-NAT or a changing IP blocks inbound connections; a
  tunnel or a small VPS in front solves it. A home outage takes every
  multiplayer game down. Do not serve assets from the home uplink.
- **Real-time and TCP.** WebSocket runs over TCP, so one lost packet stalls
  everything behind it. WebTransport avoids this and now ships in Safari too
  **(checked, [WebKit 26.4](https://webkit.org/blog/17862/webkit-features-for-safari-26-4/))**,
  but Node server support is immature **(recalled)**. The transport interface
  leaves room for it. Not needed for turn-based games.

## 7. Working with many agents

- **Shared library changes ripple.** A change in `game` or `react` can break
  every game. Each game needs at least one test that plays a full round through
  the test harness, and CI must run tests for everything affected.
- **Dependency drift.** Every package must name the same exact version of a
  shared dependency. `scripts/check-versions.mjs` fails CI otherwise, so a game
  cannot quietly bring its own React.
- **Root config edits** (`tsconfig.base.json`, `turbo.json`, the lockfile)
  invalidate every cached task. Expect a full rebuild after them.
- **`uno-web` warns that Next 16.4 differs from what models remember.** Agents
  should read the installed Next docs, not rely on memory. The same goes for
  Effect 4 if it is adopted.

## 8. Names and artwork

- **Ohno!** (`games/ohno`, rebuilt from `uno-web`). A new name is necessary but
  not sufficient: the card faces, the colours-and-symbols look and the exact
  card set of the commercial game are also protected. So the card faces are our
  own (`design.md`, "Ohno! card faces": the genre's usual four colours and
  generic symbols, in our own layout, lettering and back), the deck is our own
  112-card list, not the original's 108, and the call on your last card is
  "Oh no!". The rules are the genre's and came across from `uno-web`. Still
  open: a wordmark for the box and title screen, which must look nothing like
  the original's.
- **Soap Tank.** `open-bubble-tank` describes itself as a reconstruction of a
  specific commercial game, with tooling that imports the original game file.
  A new name does not change what it is. To live on this platform it needs to
  become its own game: its own art, enemies, progression and tuning, keeping
  only the genre (a tank that grows by collecting pickups, arena to arena).
  The real-time netcode it would need is generic and unaffected by this.
- **Third-party assets** (fonts, sounds, icons) need their licence recorded
  next to the file or in the asset manifest.

## Late joiners (games with `lateJoin`)

Mine or Die is the first. A game without the opt-in is unchanged (see "Boxed In" below).

- **The owner decides.** A joiner is pending until the owner taps "Let in". There is no timeout
  and no automatic let-in. A join while the owner is away waits for it to return.
- **Pending has no data.** A pending device is on the roster only: no game, snapshots or input.
  It sees "Waiting for the owner to let you in." and the game's reason if `admit` said no.
- **The game may refuse.** `admit` can keep a joiner out: Mine or Die refuses at its world-full
  limit and once the run is over. The owner and the joiner see why.
- **Room size.** The roster, pending seats included, stays within `maxPlayers` (Mine or Die: 20).
- **A leaver's record.** A seat that leaves is removed from `seats`; what the game keeps of the
  player is its own choice (Mine or Die keeps the record, out of reach, counted in `bound`). A
  socket drop is not a leave.
- **Version fence.** A cached page of another game `version` is refused with `game-mismatch`. The
  relay is deployed before the site.
- **Fixed owner.** With `owner: "fixed"` the room has no other host: when the owner stays away
  past its wait (1 to 10 minutes in Mine or Die) the room closes for everyone.

## Boxed In: known limits

Boxed In (`games/boxed-in`) is the first real-time game. Limits that come from
its design, not bugs:

| Limit             | What it means                                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Friends can cheat | The host and every client hold every position. A modified client can read the whole board and send false controls within what the rules allow. |
| Fog of war        | Drawn on the client only. Everyone receives every position.                                                                                    |
| 20 seats          | `maxPlayers` is 20 (`MAX_SEATS`). The relay refuses seat 21. Start needs 2 to 20 connected players (1 in a room with bots on).                 |
| Late joiners      | A seat that is not on the list at Start waits for the next lobby: no view, no spectating.                                                      |
| Relay rate limit  | 60 messages a second per connection, burst 120. Controls are 30 a second and one-off actions at most 10 a second, so a guest stays under it.   |
| Save size         | A save and a full-game message are each at most 48,000 bytes as sent (`MAX_SAVE_BYTES`). Over that, the host logs an error and sends nothing.  |
| Message size      | The relay caps one message at 256 KB (262,144 bytes).                                                                                          |
| Round limits      | At most 200 bullets in flight and 400 loot items on the board.                                                                                 |
| Real devices      | Handover on real phones is not tested yet (plan task P3).                                                                                      |
| Dev cheats        | The "Dev cheats" setting (dev builds only, dropped in production) adds buttons to knock yourself out, heal, thin the bots and end the round.   |

## Boxed In: measured

Measured 2026-12-02 by `npm run loadtest:boxed-in -w @games/relay` (plan P2) and
`npm run handover:boxed-in -w @games/relay` (the automatable part of P3). **These come from
one development machine, on loopback (about 0 ms ping), with a headless Chromium as the host
and Node guests, while other work ran on the same machine.** They show the design holds; they
are not what a phone on wifi will see. Real-device and real-network runs (a locked hosting
phone, pulled wifi, the real upload) are still to be done by the owner (plan P3).

**Load test**: 20 players on the real board, the host a real browser tab, 19 guests joining
through the real relay (state file every 2 s), a 30 s window of 900 ticks after an 8 s warm-up.

| What                                                               | Measured                                                                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Host up (normal play)                                              | 62.4 kB/s (about 52 kB/s of that is the 4.3 saves a second at about 12 kB each)                                  |
| Host down (19 guests' controls)                                    | 127.4 kB/s                                                                                                       |
| Each guest down                                                    | 12.3 kB/s                                                                                                        |
| Host change, other guests down (first 5 s)                         | 73.9 kB each (14.8 kB/s); the new host received 621 kB (the controls of 18 guests) and sent 326 kB               |
| Snapshots at each guest                                            | all 450 of 450 at all 19 guests; gap p50 67 ms, p99 71 ms, max 72 ms                                             |
| Host tick spacing (per snapshot, 2 ticks)                          | p50 66.7 ms, p99 70.7 ms, max 70.8 ms; 900 ticks took 30,000 ms                                                  |
| Catch-up bursts, stalls over 200 ms, pauses                        | 0, 0, 0                                                                                                          |
| Save confirmation (130 saves)                                      | p50 0.4 ms, p99 0.7 ms, max 0.7 ms                                                                               |
| Relay event loop (window)                                          | worst second 6.6 ms (idle reads about 5 ms)                                                                      |
| Relay state file write                                             | serialise 0.34 ms, longest block 0.26 ms, write 1.6 ms; file 15.4 kB; 16 saves in 30 s                           |
| Largest commit during play / full game                             | 12.1 kB / 9.6 kB                                                                                                 |
| Largest commit of the run (the Start commit)                       | 12,310 B with 8-character names, 13,206 B with 32-character names                                                |
| Largest allowed game (20 names of 32 chars, 200 bullets, 400 loot) | commit 23,956 B, event batch 12,625 B (200 events), full-game message 23,944 B, snapshot 871 B: all under 32,000 |

**All gates pass, including "every commit under 32,000 bytes" (lobby and Start included), with
8- and 32-character names** (`--name-length 32`: 0 commits over). Before, a commit made by the
session itself (a join, a ready, Start) carried one view message per other player, each with
the whole player list, so it grew with the square of the player count: the Start commit with 19
guests was 33,329 to 34,106 B with short names and 43,220 B with 32-character names. Now
`commit` in `packages/game/src/session.ts` sends one `Outgoing` per group of peers whose view
message is identical (`to` is an id list, or `"all"` when it is everyone), so a live room's
lobby commits are a few kB larger than the state. Turn games with hidden hands still get
separate messages, because their views differ.

**Handover** (3 browser contexts: desktop host, phone-sized guest with touch, desktop guest;
test map; each case in a fresh room). Times are from the relay seeing the close, or from the
last save it accepted, to the first restored frame that accepts input on each guest:

| Case                                                  | Guests playable after         | Gate | Phone touch afterwards | Old host                           |
| ----------------------------------------------------- | ----------------------------- | ---- | ---------------------- | ---------------------------------- |
| Host tab closed                                       | 10 ms (34 ms after the close) | 1 s  | token moved            | gone                               |
| Host frozen, socket open (`Debugger.pause`)           | 3.04 s (the 3 s watchdog)     | 4 s  | token moved            | got the game 18 ms after resuming  |
| Network pulled (`setOffline`; the socket stayed open) | 3.1 to 3.14 s                 | 4 s  | token moved            | got the game 20 ms after returning |

The full-game message at the relay was 1.4 kB on the test map. The old host's messages after it
returns (sent before it learns it was replaced) are rejected by the relay as `not-host`, 7 to 8
errors per return; harmless, but they would show in a relay error count.
`Page.setWebLifecycleState` "frozen" did not freeze headless Chromium, so the script pauses
the debugger instead. Locking a hosting phone and real wifi loss cannot be automated.

## Replacing the relay: known limits

A release adds a relay and the old one drains for an hour
([deployment.md](deployment.md), "Replacing the relay at a release"). It is built
and tested, and **not running in production yet**: the homelab still has to be
migrated by hand. Limits that come from its design:

| Limit                           | What it means                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One hour                        | A game still running when the hour ends is closed. The players see "New version" and **Reload**.                                                                                                                                                                                                                                                                                                                                                                                      |
| No service worker               | A browser without service worker support, or with storage blocked, cannot pin the site version. If it reloads inside a game during a drain, it lands on the new site and loses that game.                                                                                                                                                                                                                                                                                             |
| The pin is per browser          | The pin and the room marks (`games:active:<gameId>:<CODE>`) are kept in the browser's storage, which its tabs share. A room in one tab keeps every tab of that browser on the old site, also one with no game. The pin of another tab's room blocks a move: "Continue in new version" stays on this version.                                                                                                                                                                          |
| Stale room marks                | Only a `games:active:<gameId>:<CODE>` key under 75 minutes old holds a browser. A mark left behind by a crash or a closed browser stops counting by itself. `games:last:*` keys (the remembered room) hold nothing.                                                                                                                                                                                                                                                                   |
| 75 minutes from first sight     | A browser first sees a new version on its next check: a page load, the tab coming to the front, or every 5 minutes. Its 75 minutes count from then (`games:update-seen`), not from the release. A browser that was shut at the release can be held later than `T` + 75 min.                                                                                                                                                                                                           |
| Only headless Chromium tested   | The service worker was exercised in headless Chromium only. Firefox and Safari were not.                                                                                                                                                                                                                                                                                                                                                                                              |
| Fallback not tested             | When an update is due and no new worker shows up (or it fails to install or take over), the page unregisters the worker and reloads from the network. That path has no automated test.                                                                                                                                                                                                                                                                                                |
| Swipe not tested                | The pointer handling of the swipe up on the notice has no automated test. Only the rule for when a drag counts as a dismiss (`swipeOutcome`) does. **Dismiss** is a plain button.                                                                                                                                                                                                                                                                                                     |
| No state file per version       | `deploy/relay.template.yaml` sets no `STATE_FILE` and mounts no volume. A pod restart or a node failure ends every room on that relay, a draining one too.                                                                                                                                                                                                                                                                                                                            |
| Old relays stay until a release | A relay whose hour is over keeps running, empty, until the next release removes it.                                                                                                                                                                                                                                                                                                                                                                                                   |
| Pointer lag                     | The ConfigMap takes up to about a minute to reach the old pod. Until then it serves normally. A lobby opened in that minute is closed when the drain starts.                                                                                                                                                                                                                                                                                                                          |
| A stuck new relay               | If the new relay never gets ready, Argo CD stops before the site and the pointer. Production stays on the old version. The drain deadline is written when the Deploy job runs (now + 60 min), but the old relay sees it only when Argo CD reaches the last wave. Fixed late, it gets less than an hour. Fixed after more than 60 minutes, it closes every running game at once. When a rollout is stuck for long, revert the deploy commit and release again. Do not fix it in place. |

## Save and resume: known limits

Built for Mine or Die (2B): the owner's device keeps the worlds in IndexedDB
([mine-or-die/save-and-resume.md](mine-or-die/save-and-resume.md)). Nothing is stored on a
server, so the browser decides how long a save lives.

| Limit                            | What it means                                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Another tab's room blocks a move | "Continue in new version" removes the site pin. A live room mark of another tab keeps the pin, so the move stops with "Still the old version".                                              |
| iPhone eviction                  | Safari deletes the storage of a site not used for 7 days unless it runs from the Home Screen. The game asks for persistent storage and shows "Export backup".                               |
| Home Screen on an iPhone         | As far as known a game there has storage of its own, so worlds made in the browser do not come along: export them there and import them here. Not tried on a real iPhone yet.               |
| Private windows                  | IndexedDB lasts only until the window closes. This cannot be detected; Export backup is the only help.                                                                                      |
| Crash loses a stretch            | A crash of the owner's device loses play since the last save (world start, day end, background, drain, link loss, leave). See "What a save loses" below.                                    |
| One writer per world             | A second tab that opens the same world fences the first: it stops saving and offers Export backup.                                                                                          |
| World size                       | The world-full limit of 1B still applies (40,000 bytes before compression). Streaming and head-only saves are 2C.                                                                           |
| Damaged save on reload           | A save row that fails validation stops the reload with Retry and Leave. There is no "start from the room's copy" choice yet; the row is never overwritten.                                  |
| Missing save on reload           | A world game reads the row five times, a second apart, then shows "This world's save is missing or damaged on this device." (Retry, Leave). The room stays open until the owner taps Leave. |

## Mine or Die: 20 players, measured (2C)

Measured 2026-12-23 on head 88cccea (the second of two runs) by
`npm run loadtest:mine-or-die -w @games/relay` (slice 2C, d127; the script's header lists the
flags). **These come from one development machine, on loopback (about 0 ms ping), with the
real relay as a child process and the owner plus 19 guests as real real-time sessions in one
Node process on real WebSockets.** The owner's simulation runs in that process too (the
in-process worker), so the process is the busiest part (67 to 81% of a core, event loop delay
p99 97 to 121 ms); the relay's worst event-loop second was 9 ms. They are not what a phone on
wifi will see.

The world is 2,048 tiles a side with 6,084 belts in 39 closed rings, two iron ore on every
tile, so the belts move all the time. The 20 seats start spread over the rings, then walk
(random headings, `ghost` set so terrain never holds one) for a 60 s window after every seat has
its first full view and 5 s of warm-up. A seat holds 800 to 4,000 of the belts in its area
cache. "Worst roster" is 20 names of 32 three-byte characters with chat (100 characters, one a
player every 4 s) and actions (open and close an inventory, one refused action every sixth)
running. "Mixed" is the owner and 10 guests at a desktop view (96 x 96, radius 4) and 9 guests
at a phone view (32 x 32, radius 2); "all radius 4" puts all 19 guests at the desktop view.

| What                                           | Mixed, short names    | Mixed, worst roster   | All radius 4, short names | All radius 4, worst roster |
| ---------------------------------------------- | --------------------- | --------------------- | ------------------------- | -------------------------- |
| Owner upload, mean (limit 250 kB/s = 2 Mbit/s) | 48.2 kB/s (0.39)      | 58.6 kB/s (0.47)      | 53.3 kB/s (0.43)          | 60.1 kB/s (0.48)           |
| Owner upload, worst 5 s / worst 1 s            | 63.3 / 77.4 kB/s      | 73.4 / 92.0 kB/s      | 72.0 / 95.9 kB/s          | 69.5 / 89.9 kB/s           |
| Area in the owner's commits                    | 22.6 kB/s             | 25.3 kB/s             | 27.4 kB/s                 | 27.4 kB/s                  |
| Each guest down (min / mean / max)             | 13.6 / 14.4 / 15.7    | 17.2 / 18.4 / 19.5    | 13.5 / 14.6 / 15.5        | 17.5 / 18.3 / 19.0         |
| Area at a guest (mean / max)                   | 1.1 / 2.3 kB/s        | 1.2 / 2.0 kB/s        | 1.3 / 2.0 kB/s            | 1.3 / 2.0 kB/s             |
| Relay messages a second (in / out)             | 453 / 799             | 495 / 1,112           | 392 / 759                 | 422 / 1,031                |
| Busiest connection (limit 60, owner 120)       | guest 25, owner 22    | guest 29, owner 39    | guest 25, owner 22        | guest 27, owner 40         |
| Largest commit in the run (limit 64,000)       | 25,707 B              | 24,413 B              | 24,888 B                  | 28,330 B                   |
| Checkpoint part (limit 48,000)                 | 2,113 B               | 2,425 B               | 2,117 B                   | 2,429 B                    |
| Largest commit in the window                   | 20,323 B              | 20,295 B              | 24,888 B                  | 24,801 B                   |
| Snapshots at every guest (need 14.70)          | 15.02 a second        | 15.02 a second        | 15.03 a second            | 14.98 a second             |
| Process CPU (owner + 19 guests)                | 67% of a core         | 70% of a core         | 77% of a core             | 81% of a core              |
| Rate-limit refusals                            | 0                     | 0                     | 0                         | 0                          |
| First full view, radius 2 (p50 / max)          | 5.7 / 6.9 s           | 5.2 / 8.1 s           | none in this run          | none in this run           |
| First full view, radius 4 (p50 / max)          | 9.9 / 10.4 s          | 9.0 / 10.6 s          | 10.6 / 14.4 s             | 12.2 / 15.4 s              |
| 21st client                                    | refused, 20 unchanged | refused, 20 unchanged | refused, 20 unchanged     | refused, 20 unchanged      |

**All criteria pass in all four runs**: owner upload under 2 Mbit/s (at most 0.48 mean, 0.77 in
the worst second), no commit over 64,000 bytes, 15 snapshots a second at every guest, no relay
rate-limit refusals, the 21st client refused with `room is full` and the roster, the relay's
peer count and every socket unchanged. Notes:

- The snapshot gate allows 98% of 15 a second (14.7). Baseline comparison: the same four runs
  were made twice on the 2C baseline (dc80a00) and twice on this head, alternating baseline,
  head, baseline, head, from separate worktrees, with other agents on the machine (load average
  at the start of each run: 3.0, 5.6, 1.7, 3.3; 5.2 at the end). Snapshots a second at the
  slowest guest, in the order mixed-short, mixed-worst, all-r4-short, all-r4-worst:
  baseline 13.92, 14.43, 14.47, 14.40 (5 gates missed) and 15.02, 15.02, 13.03, 15.02 (2
  missed); head 15.02, 15.03, 14.73, 15.02 and 15.02, 15.02, 15.03, 14.98 (none missed). Process
  CPU was 70 to 82% on the baseline and 67 to 81% on the head. The misses come from stalls in
  the test process (its event loop holds 20 sessions and the simulation; baseline max stalls of
  520 to 1,081 ms, head 125 to 182 ms in the second run) and from what else the machine is
  doing, not from the head: it is never slower than the baseline. The head sends more (owner
  upload 0.39 to 0.48 Mbit/s against 0.28 to 0.38) because belts, arms and splitters are now
  streamed. A run in a separate process for the guests would remove the stalls; it is not built.
- The largest commit of a run (24 to 31 kB) can come before the measured window (Start and the
  20 first views). In the window the largest is 20 to 25 kB, and the checkpoint part (what the
  48,000 limit counts) is 2.1 kB with short names and 2.4 kB at the worst roster.
- The first full view is measured from Start for all 20 seats at once: the whole square of the
  seat's radius held in its cache. 20 seats share one upload, so it is the slowest moment of a
  run; the time was not measured for a single seat that joins alone.

## Mine or Die: the owner's CPU, measured (2C)

The owner's device runs the rules and builds every seat's area. Measured on one development
machine, one thread, in ms of CPU per simulated second (30 ticks a second, an area every 7 ticks,
phone view of 5 x 5 chunks, seats 24 tiles apart). "Dense" is 4,700 belts all carrying items.
"Phone x4" is an estimate: this machine's number times 4 (no real phone was measured), over one
core. The belt links are kept between ticks and made again only when a building is placed,
removed or turned, or a world is made or loaded (`touchBuildings` in `factory.ts`); before, they
were made every tick and were about 105 of the 120 ms a second of rules in dense. Other agents
were loading the machine during the "after" runs (load average 9), so the small worlds vary.

| World, seats | Rules before | Rules after | Total before | Total after | Phone x4 before | Phone x4 after |
| ------------ | ------------ | ----------- | ------------ | ----------- | --------------- | -------------- |
| dense 1      | 120          | 7.6         | 147.7        | 40.3        | 57.5%           | 14.4%          |
| dense 8      | 116.5        | 7.9         | 163.0        | 60.6        | 63.5%           | 22.3%          |
| dense 20     | 121.2        | 12.7        | 181.5        | 84.5        | 71.3%           | 31.8%          |
| normal 20    | 4.4          | 1.6         | 9.4          | 7.6         | 3.8%            | 3.0%           |
| demo 20      | 1.8          | 1.9         | 6.0          | 6.9         | 2.4%            | 2.8%           |

The normal and demo rows are within noise of before (a first pass of them under heavier load
read 14 and 30 ms a second in total; the second pass is shown).

Run it alone, it takes minutes (the test is skipped unless `MEASURE_CPU=1`; see the header of
`games/mine-or-die/src/cpu.measure.test.ts`):

```sh
cd games/mine-or-die
MEASURE_CPU=1 MEASURE_OUT=/tmp/cpu.json MEASURE_SET=dense:1,dense:8,dense:20,normal:20,demo:20 \
  npx vitest run src/cpu.measure.test.ts
```

## Mine or Die: what a save loses, and what one costs (2C)

A world is saved at: its first moment (a new world's round, so a reload never finds no row), each
day end, the page going to the background, a relay drain notice, the first link loss, Leave, the
final close and game over, and (decision 281) about every 5 minutes while playing, when something
was played since the last one. Between them a **recovery copy** of the world goes to the device
every 2.5 seconds (further apart for a huge world: see the table below), next to the full save and never
over it; it is the whole capture, replaced by each write (a delta of the changed chunks saves
nothing in a busy world, and replaying the inputs takes minutes on a large one: measured in
`docs/mine-or-die/specs/2c-stream-scale.md`, "Recovery copy and autosave"). **What is lost is
what was played since the last completed copy or full save** (a few seconds: a plain reload, a
crashed or killed page and a dead battery alike; measured: 30 ticks, 1 s, after 30 s of play on a
normal world; a huge world's copies come further apart, see the table below). The numbers below
are those of one full save, and also what one copy costs (3 ms and 3.3 kB on a normal world, 189 ms
and 261 kB on 25,760 belts). (i) A plain
reload, for a game without the copy: the page hides first (the background save, which also
pauses the run, so nothing is played after it) and the page's teardown capture follows; both
need the capture, a gzip and an IndexedDB commit to finish before the page dies. Measured with
`games/mine-or-die/src/saves.cost.test.ts` on a development machine (Node 22, fake-indexeddb in
memory, so a phone and a real disk are slower, say 3 to 6 times): a normal world (507 buildings,
52 kB of JSON, 6 kB gzipped) takes 1 to 2 ms to capture in the worker, 1 ms for the envelope and 5
to 16 ms to validate, gzip and write (about 10 to 20 ms in all); 3,421 buildings (358 kB, 34 kB
gzipped) take 7 + 7 + 29 to 46 ms (about 45 to 60 ms); 31,722 buildings (3.3 MB, 297 kB gzipped,
far past a real world) take 67 to 72 + 79 to 82 + 288 to 350 ms (about 430 to 500 ms). Reading it
back and validating is about as long as the write. So on a desktop the save of any real world is
done inside a second; on a phone the largest could take a second or two. A browser does not
promise that a page that is going away finishes its IndexedDB work, and iOS may end a page with no
`pagehide` at all (swiped away, killed for memory): then the save of the hide before it is the
newest, and only the play after it is lost. (ii) A crashed or killed tab (no event): with the copy,
what was played since its last committed copy; without it (a game that does not opt in),
everything since the last completed save, up to the whole day in play (a day is 10 to 60 minutes,
30 by default). (iii) A dead battery: the same as (ii); the copy is on the device once its
transaction committed. In all three the room's checkpoint holds only the head, so the reload
reads the row, and the copy on top of it when it builds on that row; the world is the saved one,
never a mix. Restoring a save a minute old
into the room that played on is tested (`saves.minute.test.ts`): the save wins, money, quota and
every item are those of the save, and a day end that came after it is run once more, once.

**How often a copy is made, and what a reload loses (2C).** A copy should not stutter the game,
so only the time its capture **blocks the worker** counts (the worker measures it: `toSave`,
clone and post). The next copy starts `clamp(50 x median block, 2.5 s, 60 s)` after the start of
the last one, which keeps the blocking at 2% of the time. Waiting for the worker, the message
queue and the IndexedDB write do not count; they only keep two copies from overlapping (at least
0.5 s rest between them). Before this change the whole elapsed copy counted, so a busy device
stretched the interval: an owner reload lost about 5 s (2C's browser pass), 7 to 12 s (3A's) and
9 to 11 s at 5x CPU throttling. A copy's elapsed time at 5x, running factory: block 0.7 to 1 ms,
ask to answer about 175 ms, write about 350 ms, about 1.2 s in all (1.2 to 2 s at 5-6x), so a
reload loses the interval plus one copy's commit. Block times measured in Node; "x6" multiplies
them, it is not measured on a phone.

| World  | Size         | Worker block (dev/x6) | Copy interval (phone-like)  | A reload loses (phone-like)    |
| ------ | ------------ | --------------------- | --------------------------- | ------------------------------ |
| Normal | 144 bldgs    | 1 ms / 6 ms           | 2.5 s                       | about 3 to 4 s                 |
| Large  | 1,520 belts  | 5.4 ms / 32 ms        | 2.5 s                       | about 3 to 4 s                 |
| Huge   | 25,760 belts | 89 ms / 532 ms        | 26.6 s (4.4 s on a desktop) | up to about 28 s (5 s desktop) |

Measured in headless Chromium (software rendering), five owner reloads each, seconds lost: 5x
CPU, 462 buildings with belts running: 1.5, 2.1, 2.8, 1.5, 2.8; 6x CPU on one core, 2,890
buildings and 1,607 items: 0.9, 2.5, 1.8, 2.5, 2.3 (worst case there about 5 s). A last copy on
`pagehide` or `beforeunload` was tried and left out: in 20 reloads the page was gone (within about
150 ms) before the worker answered.

**A slow device.** A capture nobody waits for (a recovery copy, the 5-minute autosave, the retried
first save of a new world) may take up to 15 s (`BACKGROUND_CAPTURE_TIMEOUT_MS`), one at a time,
so on a device where every capture takes over a second (a huge world on a slow phone) saves still
land, and their blocking time still sets the interval. Day end and game over get the same 15 s
(never skipped for a copy), and an answer after that is still written. A lost world stays lost
whatever arrives first: once game over is asked for, every capture of that run asked for after it
(a teardown, a Leave, a late answer) is written ended, and no copy is made on top of the old row. A
capture asked for before the game over is written as it is, so the game-over save (with the last
seconds and the report) is never refused behind it; only when the game over's own capture is lost
does every capture of the run carry the end. When the game over's own capture is lost for good (no
late answer within another 15 s, or the run or the page ended first), the stored row is marked
ended, so Continue refuses the lost world. Only the run's own world is marked: every row and copy
a run writes carries its stamp (this page and this binding of the world; a run that continues the
world on the same page keeps it), and the store marks a row only when it, or the copy on it, carries
that stamp. A run with no world marks nothing, and a world another tab took over is left alone.
Limit: a world continued on a new page whose game over is lost before its first copy or save
(about the first 2.5 s) is not marked, and stays continuable from its last save. A failed mark is
tried again at the next chance (a new run, the page going). A Leave asked during a day end or
game-over capture waits for it; after 3 s of "Saving…" (`LEAVE_WAIT_OFFER_MS`) "Leave without
saving" is offered beside it, while the save goes on; leaving that way while a game-over capture
is still on its way counts it as lost, so the row is ended either way, and a save that lands
meanwhile never starts the leave a second time. Leave on the loading slip of a reload (no world installed yet)
leaves at once, with no save error. A capture
someone waits for (Leave, Back to lobby, the move) keeps the 1 s limit and the save error sheet;
an answer that comes later while that sheet is open is written and the step goes on, as a Retry
that worked (not once the page has gone). The page going to the background keeps 1 s too, with no
sheet: a later answer is still written, and a copy already under way finishes. The worker answers
captures in order and cannot cut into one it is working on, so a Leave asked during a slow copy
waits behind it; when that takes over 1 s, the sheet shows and the late answer completes the
Leave. Background captures do not hold off the 2 s rebind check, so a worker that died still shows
the load sheet on time. When nothing reached the device for 3 minutes of play anyway, the owner
sees a slip ("This world was not saved for a few minutes. This device may be too slow for it.");
the next write that lands takes it away. Dismissed, it stays away until a save has landed and then
none came for 3 minutes again. It never shows once the game is over, and time in the lobby does
not count (the clock starts with each run). A world at rest (nothing played) needs no write and
shows none.
**What the pages show on an owner reload.** Until the saved world is read and installed the owner's
page shows its own "Loading the world" slip and the guests keep their last picture under
"Waiting for (owner)…" or "(Owner) is back, loading the world"; then both go straight to the
saved world (the newest copy). Nothing older is ever shown (tested on the real session in
`world-reload.test.ts`). The saved world is the play of a second or two ago, so whatever happened
in those seconds happens again. In the demo world a machine kit is sold about every 8 s for
$12,000: when a sale falls in the lost seconds, money shows $12,000 less with the clock about 2 s
back, and the same sale comes again a moment later. Measured in headless Chromium (software
rendering), demo world plus a guest, five reloads: money before, first after (clock back): $80,800
to $80,400 (2 s), $120,500 to $120,100 (2 s), $160,600 to $160,400 (2 s), $200,200 to $187,800
(2 s; the lost sale came again 2.3 s later), $227,900 to $227,600 (2 s); the owner's first picture
came 0.2 to 0.3 s after the reload, and both pages showed the same values.
A copy whose IndexedDB write hangs gives up after 10 s, but its transaction stays queued: no new
copy starts until it completes or aborts (or a full save lands, which IndexedDB runs after it), so
copies never pile up behind a stuck disk and a full save does not wait behind them.

## Mine or Die: tools, trees and labels (3B)

- **A young tree stays put.** It cannot be dug up or chopped before it is full (3 minutes of play).
  A sapling in the wrong place blocks its tile until then.
- **Shut in means a small pocket.** Planting is refused only when it would close someone into fewer
  than 40 tiles. A mine or an arm can still close a gap: anyone can take it away by hand.
- **A reload takes back what is newer than the last copy.** A tree planted after it is gone and its
  sapling is back in the inventory (see the save section above).
- **The "Too much coal" label is careful.** It shows only on smelters, and only when the missing item
  is stuck on the same belt within 64 belt pieces. In every other case the old text stays. A crafter
  with a blocked belt says nothing yet.

## Mine or Die: sound (step 4)

- **An iPhone's silent switch mutes the game.** The page asks the browser for an "ambient" audio
  session where it has one, so the player's own music goes on and the switch is obeyed. The
  switch is the player's, and no setting in the game turns that off.
- **Sounds are made in code.** Every effect and machine loop is a patch the page bakes into a
  buffer once per audio context, and the music is played live from oscillators, so there are no
  sound files and the 20 MB asset budget is not used. The cost is a short bake after the first tap:
  an effect or loop that is not baked yet is skipped.
- **One switch, no separate volumes.** Music and effects share the lobby's and the menu's sound
  switch. There are no sliders for music, effects or machines.
- **Only what is near is heard.** Effects and machine loops reach 14 tiles, with at most 12 effects
  and 6 machine loops at once; a farther change in the world is silent.

## Not built yet (tracked here so it is not forgotten)

- Server-side authority and matchmaking
- Per-IP rate limit on join attempts
- Spectators
