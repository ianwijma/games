# Architecture

## The idea in one paragraph

Players meet in a **room** through a six-character **invite code**. One player's
browser is the **host**: it runs the game rules and is the only authority. All
traffic goes through a small **relay** server, which knows nothing about any
game. The relay decides who the host is. When the host disconnects, the relay
picks another player, hands over the last state the old host committed, and the
game continues. No WebRTC, no peer-to-peer connections, no consensus protocol.

```
 player A (host) ──┐
 player B ─────────┼── WebSocket ── relay ── rooms { code, peers, hostId, epoch, checkpoint, alarms }
 player C ─────────┘                          │
                                              └── snapshot file (optional), so a restart keeps the rooms
```

## Why this replaces what `uno-web` does

`uno-web` uses a WebRTC full mesh (Trystero) and a Raft-style election among the
players. That costs a lot: 66 connections for 12 players, a majority of players
must stay online or the game pauses (a two-player game pauses when either
leaves), and every player holds the full state, including everyone's cards.

With a relay there is one arbiter, so the hard parts go away:

| Problem                                 | `uno-web` today                       | Here                                                                       |
| --------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------- |
| Who is the leader?                      | Election with terms and votes         | The relay says so                                                          |
| Two leaders at once                     | Prevented by majority quorum          | Impossible: the relay rejects anything not from the current host and epoch |
| State for the new leader                | Every player keeps a full copy        | The relay keeps the last checkpoint                                        |
| Hidden cards                            | Hidden in the UI only                 | Only the host and the relay hold full state                                |
| Game continues with 1 of 2 players left | No (no majority)                      | Yes                                                                        |
| Connection setup                        | NAT traversal, TURN, Nostr signalling | One WebSocket                                                              |

The cost: the relay must be running, and the host can still read all state in
its own browser memory. See [limitations.md](limitations.md).

## Layout

```
apps/
  relay/        Node process: WebSocket + health endpoint around relay-core
  web/          The site (games.wijma.cloud). Next.js, static export. Mounts games.
packages/
  protocol/     Wire types, limits, validation, encode/decode. No dependencies.
  relay-core/   Rooms, host election, checkpoints, alarms. Pure logic, no I/O.
  net/          Client: transports, RoomClient (connect, resume, reconnect, clock).
  game/         defineGame + the session core (lobby, host, replica, driver slot) + the turn-based driver + test harness.
  realtime/     defineRealtimeGame + the real-time driver: tick loop in a worker, snapshots, batches, test table.
  react/        Hooks and the default lobby/shell UI, for both kinds of game.
games/
  tic-tac-toe/  The template game. Copy it to start a new one.
  boxed-in/     The real-time game. The worked example for `@games/realtime`.
docs/
```

Dependency direction is one way: `protocol` ← `relay-core` ← `net` ← `game` ←
`realtime` ← `react` ← games ← `apps/web`. A game never imports `relay-core` or
`protocol`. A real-time game may also import `@games/realtime`.

Packages are consumed as TypeScript source (their `exports` point at `src/`).
There is no build step for packages, so there is nothing to rebuild or get stale
between an edit and a test run. Only the two apps build.

## The relay

`relay-core` is a state machine with no I/O: `hub.connect(connection)` returns a
session with `receive(message)` and `disconnected()`. Time comes from an
injected clock. That makes every behaviour testable in milliseconds with a fake
clock, and lets the browser run the same code in-process (see "Local play").

`apps/relay` is the thin Node shell: one HTTP server, WebSocket on `/ws`,
`/healthz`, origin allowlist, per-IP connection cap, heartbeat pings, and the
snapshot file (see "Surviving a relay restart").

Rules the relay enforces (the full list is the doc comments in
`packages/protocol/src/index.ts`):

- **Star topology.** A non-host may only send to the host. The host may send to
  anyone. Players cannot message each other directly, so they cannot spoof.
- **Election.** The earliest-joined connected peer with `canHost` becomes host.
  A connected host is never displaced. Every change increments `epoch`.
- **Epoch fencing.** Host-only messages carry the epoch. A former host with a
  half-dead socket is rejected, so it can never overwrite newer state.
- **Atomic commit.** `commit { seq, state, out }` stores the checkpoint and then
  delivers the outgoing messages, in one step. No player ever sees a state newer
  than the checkpoint the next host would resume from. The relay answers the
  host with `committed`; the host shows its own move only then, so a host that
  was replaced without knowing it never believes a move went through.
- **Seats outlive sockets.** A dropped peer keeps its seat. It returns with its
  resume token, including after a page reload. `leave` and `kick` free the seat.
- **Alarms.** The host asks for a wake-up at a relay-clock time. The relay
  delivers it to whoever is host then. Turn timers survive migration and do not
  depend on browser timers.
- **Watchdog (real-time rooms only).** While a round is "playing", a host that
  commits nothing for 3 s (`WATCHDOG_MS`) is removed from the candidates and the
  next one is elected. It catches a host whose socket is alive but whose page is
  frozen. See "Real-time games".
- **Rooms expire** 30 minutes after the last peer disconnects. Time the relay
  spent not running counts.

## Surviving a relay restart

Rooms live in the relay's memory. With `STATE_FILE` set, the relay also writes
them to one file and reads it back on start, so a deploy, a crash or a node
failure looks to players like a network drop of a few seconds: "reconnecting",
then the same room, seat and game.

- **`hub.snapshot()` and `hub.restore()`** in `relay-core` are pure: the
  snapshot is plain JSON holding every room's code, settings, seats and resume
  tokens, host and epoch, last checkpoint, alarms and expiry time. `apps/relay`
  does the file I/O: every few seconds when something changed, and once more on
  SIGTERM after it stops reading from sockets. Writes are atomic (temporary
  file, fsync, rename).
- **A restore is a mass disconnect.** Every seat comes back disconnected and
  every room without a host, under a new epoch. Clients were already retrying
  with their resume tokens; the first host-capable one to return becomes host
  and is handed the checkpoint. Nothing new for a game: it is the same path as
  "everyone reloads at once".
- **Moves are neither doubled nor lost.** An action the relay had not stored
  when it stopped was never acknowledged, so its sender resends it. An action
  it had stored is recognised by its number in the checkpoint and not applied
  again. A host that was in the middle of a commit comes back with no role;
  its old epoch is refused, and it must take the checkpoint to become host.
- **Times are absolute.** Alarms are stored with their wall-clock time. One
  that fell due while the relay was down goes to the first host, once. Room
  expiry counts from the real last disconnect.
- **After a crash, the file can be a few seconds old.** Moves made since the
  last write are gone and everyone converges on the older state. Two things
  make clients accept that older state: a restore raises each checkpoint's
  `seq` by `RESTORE_SEQ_GAP`, and a client takes the first view after a
  reconnect or host change whatever its `seq`. A
  room created or a player who joined after the last write is not in the file;
  that client is told its seat is gone.
- **The file has a format number and the `PROTOCOL_VERSION`.** A file with
  another value of either, or a damaged one, is ignored: the relay logs why,
  moves it to `<file>.rejected` and starts empty. So rooms do not survive a
  protocol change. A single room the relay cannot use (damaged, or a game no
  longer in `ALLOWED_GAMES`) is left out and logged; the others are restored.

## Two modes, one concept

The room model is the same for both. What differs is how state moves.

|                   | `turn`                                            | `realtime`                                                                                    |
| ----------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| State change      | One `commit` per accepted action                  | Host simulates 30 ticks a second, in a worker                                                 |
| Sent to players   | Their view, reliable                              | One shared snapshot 15 a second (volatile); events and answers in numbered batches (reliable) |
| Sent to host      | Actions, reliable, retried until acknowledged     | Controls 30 a second (volatile); one-off actions reliable, retried, at most 10 a second       |
| Checkpoint        | Every commit                                      | The whole round every 7 ticks (233 ms, about 4.3 a second)                                    |
| Lost on migration | Nothing                                           | At most 0.5 s of play is replayed, normally about 0.25 s                                      |
| Host tab hidden   | Fine: the host only reacts to messages and alarms | Host hands the role to a player whose tab is in front (`handoff`), else stops simulating      |
| Silent host       | Alarms still fire                                 | Relay watchdog: 3 s without a commit, the next player becomes host                            |

The relay implements both channels: `reliable` is ordered and never dropped,
`volatile` is skipped for a recipient whose socket is backed up. Both runtimes
are built. The turn-based one is `@games/game`; the real-time one is
`@games/realtime`.

Real-time needed one protocol change: an optional field on `commit`,
`realtimePhase` (`"lobby"`, `"playing"` or `"ended"`). The relay uses it to lock
the room and to switch the watchdog on. No field means no change. It is
backwards compatible, so `PROTOCOL_VERSION` stays 1. The contract between the
pieces is in [realtime-contract.md](realtime-contract.md).

## Real-time games

How a real-time round runs on the relay. The host's game is the truth; everyone
shows it as it arrives.

- **Session core and driver slot.** One session (`createSessionCore` in
  `packages/game`) owns the connection, the one commit sequence, the lobby, Start,
  End and back to lobby. It hands "play" to a driver. The turn-based rules are
  the first driver; the real-time driver is the second. During play the session
  makes no commits of its own: lobby changes ride on the driver's next save.
- **Simulation in a worker.** The host's page starts the game's `worker.ts`,
  which runs the pure rules at a fixed 1/30 s step. After a stall it catches up
  at most 5 ticks and never simulates a hidden gap. The page checks every guest
  message (round, epoch, sender from the relay, input generation, order, action
  rate) before the worker sees it. The host's own page receives its worker's
  output through the same path as a guest.
- **Saves.** The worker hands the page the whole round every 7 ticks and the page
  commits it. The host never sends or plays more than 0.5 s of game time past
  the last save the relay confirmed: it pauses until the confirmation arrives.
  A save is at most 48,000 bytes encoded.
- **Full-game message.** "This is the game now." One shared copy goes to
  everyone at Start and after a host change; one copy goes to a device that joins,
  rejoins, finds a gap in batch numbers or asks. A device installs it whole,
  also when the tick goes backwards, and clears effects and prediction.
- **Event batches.** Changes that are not in snapshots (loot taken, knock-out,
  winner) go out as one numbered reliable batch per snapshot interval. A guest
  applies each number once, in order, with the game's `applyEvent`. A gap makes
  it ask for a full game.
- **Action verdicts.** A one-off action (pick up, swap, melee) has an id of round
  and number. A player has one outstanding at a time and keeps it across a
  reload. The host judges it once, stores the verdict in the saved round, and
  answers a repeat with the stored verdict. The batch carries the verdict to
  everyone; the board's `act()` promise ends "accepted", "refused" or "cancelled".
- **Host change.** The relay names a new host. It loads the last save, knocks out
  seats the relay no longer has (all together, once each), sends the full game
  to everyone, and only then accepts controls and actions. Guests freeze their
  last frame, show "Waiting..." or "Switching host...", and send the one
  unanswered action again under the new epoch.
- **Watchdog.** While the room phase is "playing", one relay timer per room
  restarts on every accepted commit from the host and starts fresh on every host
  change. After 3 s the host is removed from the candidates and the next one not
  yet tried is elected. A removed player is a candidate again after a rejoin or
  any game message. A device in front that waits for a host sends a small
  `here` message about once a second so the relay can pick it.

Local play and tests run the same loop in-process on a fake clock
(`createRealtimeTable` in `@games/realtime/testing`).

## Writing a game

A game is a pure definition. It never touches the network.

```ts
export const game = defineGame<State, Action, View, Config>({
  id: "tic-tac-toe",
  version: 1,
  minPlayers: 2,
  maxPlayers: 2,
  defaultConfig: {},
  setup({ players, config, random }) {
    /* return the initial State */
  },
  apply(state, action, { actor, random, now }) {
    /* mutate the draft, or throw GameError */
  },
  view(state, viewer) {
    /* what this player may see */
  },
});
```

The runtime does the rest:

- **Lobby.** Players, ready flags, settings, owner, start, back to lobby.
- **Host role.** Validates the actor, calls `apply` on a copy of the state,
  commits, and sends each player their `view`.
- **Replica role.** Holds the latest view. Sends actions with a sequence number
  and resends anything unacknowledged after a host change. The host ignores
  sequence numbers it has already applied, so nothing is applied twice.
- **Switching roles.** Every client can do both. When the relay promotes a
  client it loads the checkpoint and carries on. Game code does not notice.
- **Determinism.** `random` is a seeded generator whose state is part of the
  checkpoint. `now` is the relay clock. `apply` must not read `Math.random()`
  or `Date.now()`.

## Local play and tests

`net` has two transports behind one interface: a WebSocket to a real relay, and
a local one that runs `relay-core` in the same process. Single-player games,
unit tests and offline development use the local one. There is no second code
path to maintain.

`@games/game/testing` builds a table of simulated players on a fake clock. A
test can make moves, drop any player, kill the host mid-game, and assert the
game is still consistent. Every new game should have a "kill the host at every
step" test; it is a few lines.

## Chat

Every room has a chat, in every phase, for every game (`session.chat` in
`@games/game`, the `Chat` component in `@games/react`). A game does nothing to
get it.

- **It is not game state.** No commit, no checkpoint, no view. A message goes
  to the host, who stamps it (id, sender, name, relay time) and sends it to
  everyone. That is the star topology as it is: no relay or protocol change.
- **Every device keeps the last 100 messages.** The host hands the last 50 to a
  device that joins or comes back, so a reload does not empty the chat, and a
  new host still has the history. Ids hold the host's epoch, so two hosts never
  collide and a message is never shown twice.
- **A message survives a host change.** The sender numbers it and shows it at
  once, faded, until the host passed it on. When the host changes or the link
  comes back, what still waits is sent again; a host that already holds that
  number from that sender ignores it, so it shows once. A message the host
  refuses (too many at once) is marked "Not sent". A reload forgets what was
  waiting, and if every device leaves, the history is gone.
- **Limits:** one line of 200 characters; 5 messages at once, then one per
  1.5 s. The sender's device and the host both check.
- **Unread is counted on the device** and never sent: messages from others that
  arrived while the chat was closed.
- **Screen:** a notepad (paper slip). Beside the table and open from 1000 px
  wide; otherwise behind a round button, bottom right. In a phone's lobby the
  button is the last piece of the action bar, so it covers nothing. In a
  real-time round the button is top right unless the game moves it with
  `--chat-fab-top` and `--chat-fab-right` on `.rt-board` (Boxed In puts it under
  its minimap); on a large screen the chat opens there too, clear of the bottom
  corners. A real-time game's `seatColours` give the chat the board's colours
  during a round. No chat when playing on one device.

## Behaviour players can rely on

These came out of fixing `uno-web` by hand. Here the platform provides them, so
a game gets them without writing anything. Each is covered by a test.

- **Reload returns you to where you were**: same seat, same lobby settings and
  ready flag, same game state. True for the host, for a guest, and when
  everyone reloads at once.
- **Closing the tab and coming back works**, through the invite link or just
  the game's page. The seat is kept per browser, not per tab.
- **Leave means leave.** After pressing Leave, a reload shows the entry screen.
- **The owner keeps the role through a reload.** Ownership passes on only after
  the owner has been gone for 15 seconds, or has left.
- **A turn timer keeps running** through reloads, disconnects, host changes and
  relay restarts, and fires exactly once.
- **A relay restart is a short disconnect**, not the end of the game (when the
  relay runs with `STATE_FILE`).
- **Turn-based games: a move is never applied twice and never silently lost**,
  including when it was sent while the host was changing. This is the
  turn-based promise. Real-time games make the promises below instead.
- **Nobody can join a game in progress**; seated players can always come back.

Real-time games (`kind: "realtime"`) promise this instead:

- **A host change replays at most 0.5 s of play**, normally about 0.25 s. A pickup
  or knock-out inside that window can be undone; nothing older can.
- **A one-off action is applied at most once and always gets an answer**
  (accepted, refused or cancelled), also across a reload or host change.
- **A relay crash falls back to the last file save** of the relay, which can be
  several seconds old. A normal relay restart loses nothing beyond the 0.5 s window.
- **A silent host is replaced**: closed tab at once, frozen page after 3 s.

Not provided yet, and `uno-web` has them: animation cues that play for live
moves but not when a state is restored, a "flaky" presence state between
connected and disconnected, and toasts for connection lost and restored. Opening
the same room in two tabs of one browser moves the seat to the newest tab, where
`uno-web` treated each tab as a separate player.

## Compatibility

A deployed relay will meet old cached clients. Three numbers guard this:

- `PROTOCOL_VERSION`: relay and client must match, else `unsupported-version`.
  A relay also ignores a snapshot file written under another version, so a
  bump ends the rooms open at that deploy.
- `gameVersion` (from the game definition): everyone in a room must match, else
  `game-mismatch`. Bump it when the state or action shape changes.
- The web app serves hashed assets, so a reload always gets the current client.

## Decisions and their reasons

| Decision                                             | Reason                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm workspaces + Turborepo                           | npm ships with Node, so there is nothing extra to install. A CI check keeps one version of each dependency across all games. Turbo caches and runs only what changed.     |
| TypeScript 5.9, not 7.0                              | 7.0 is weeks old. All three existing repos and Next 16.4 are on 5.x.                                                                                                      |
| Packages as source, no package builds                | Least configuration, nothing stale. Revisit if type-checking gets slow.                                                                                                   |
| One Next.js app with a route per game, static export | Simplest for 10-30 small games. A game is a plain React package, so moving a heavy one to its own app later is cheap.                                                     |
| No Effect in `protocol`, `relay-core`, `net`, `game` | Game rules are pure functions. Effect would add bundle size and a learning step to the layer agents write against. It remains an option for the relay shell and app code. |
| JSON text frames                                     | Fine for turn-based. All encoding sits behind `encode`/`decode` for a later binary format.                                                                                |
| Biome for lint and format                            | One fast tool, one config.                                                                                                                                                |
