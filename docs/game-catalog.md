# Game catalog: what the core must support

The core is only as good as the games it makes easy. This file lists games we
expect to host (two real, the rest imagined on purpose to cover different
shapes) and what each one demands from the shared libraries. Add a row before
adding a core feature: if no game needs it, we do not build it.

Status key: **v1** = built now. **designed** = the protocol and package
boundaries already allow it, nothing is built. **later** = needs new design.

## The games

| #   | Game                                                                             | Shape                                                                        | What it stresses                                                                                                                   |
| --- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Ohno!** (`games/ohno`, built)                                                  | Turn-based cards, 2-12 players                                               | Hidden hands, turn timer, house-rule settings, lobby with colours and ready flags, rejoin after reload                             |
| 2   | **Soap Tank arena**                                                              | Real-time, 2-8 friends, canvas                                               | 20-60 Hz simulation, input streaming, snapshots, host migration mid-fight, sprite and audio assets                                 |
| 3   | **Soap Tank battle royale**                                                      | Real-time, 30-100 strangers                                                  | No invite code (matchmaking), no player can be trusted as host, interest management                                                |
| 4   | Sketch and guess (party drawing game)                                            | Rounds with timers, 3-12 players                                             | High-rate stroke stream that is not game state, a secret word only the drawer sees, late joiners, spectators, chat                 |
| 5   | Big-screen quiz (TV shows the board, phones are buzzers)                         | Simultaneous hidden answers, 2-30 players                                    | Unequal roles (a display that is not a player), devices that must never host, phones that sleep and reconnect, fair timing         |
| 6   | Long board game (tile-and-trade strategy, 3-6 players)                           | Turn-based, sessions of hours, sometimes resumed next day                    | Everyone leaves and comes back, large state, save and resume, trades between two players                                           |
| 7   | Social deduction (hidden roles, day and night phases)                            | Phase-based, 5-15 players                                                    | Per-player and per-team secrets, votes, a host who must not peek                                                                   |
| 8   | Co-op arcade or racing (2-4 players)                                             | Real-time                                                                    | Low latency, client prediction, clock sync                                                                                         |
| 9   | Space trading sim                                                                | Single-player first, long-running simulation                                 | Runs with no server at all, save games, a simulation tick that outlives the page                                                   |
| 10  | Classic two-player abstract (tic-tac-toe, connect-four style)                    | Turn-based, 2 players                                                        | The smallest possible game. It is the template agents copy.                                                                        |
| 11  | **Boxed In** (`games/boxed-in`, built, see [boxed-in-plan.md](boxed-in-plan.md)) | Real-time, 2-20 friends, canvas, phone and desktop                           | Shared snapshots under the relay's rate limit, bounded replay from periodic saves, recovery from a silent host                     |
| 12  | **Mine or Die** (built, see [mine-or-die/README.md](mine-or-die/README.md))      | Real-time, co-op, 1-20 friends, isometric canvas, sessions resumed over days | Save and resume on the owner's device, a host pinned to the owner, a world streamed chunk by chunk, updates only for nearby chunks |
| 13  | **Crime or Die** (beta, see [crime-or-die/README.md](crime-or-die/README.md))    | Real-time, co-op, 1-8 friends, top-down pixel city, runs resumed at night    | Many fast vehicles and people in sync, a host pinned to the owner, save only at night (decisions 17, 19)                           |
| 14  | **Coin pusher** (beta, see [chip-pusher/README.md](chip-pusher/README.md))       | Solo for good, on the player's own device, no room and no relay              | Hundreds of chips with real physics on a phone (Rust, WebAssembly), one pusher shared with Crime or Die                            |
| 15  | **Blackjack** (beta, see [blackjack/README.md](blackjack/README.md))             | Turn-based without turns: 1-5 friends against a dealer                       | A turn-based board that fills the whole screen, a hidden card, deadlines that only run when somebody waits                         |
| 16  | **Claw machine** (beta, see [claw-machine/README.md](claw-machine/README.md))    | Solo, on the player's own device, no room and no relay                       | A claw with hinges on a rope, and a pile of soft toys (Rust, WebAssembly), one machine shared with Crime or Die                    |
| 17  | **Fast poker** (beta, see [fast-poker/README.md](fast-poker/README.md))          | Turn-based without turns: 2-8 friends, everybody chooses at once             | Secret choices of everybody at the same time, computer players in empty seats, statistics of an evening                            |
| 18  | **Roulette** (beta, see [roulette/README.md](roulette/README.md))                | Turn-based without turns: 1-20 friends around one wheel                      | A real ball that is the same on every page to the last bit, on the clock of the server, and a table of twenty that bets at once    |
| 19  | **No Brakes** (beta, see [no-brakes/README.md](no-brakes/README.md))             | Solo for good, on the player's own device, no room and no relay              | A road that is proven fair before anybody drives it, the same one for everybody on a day, one road shared with Crime or Die        |
| 20  | **Slot machine** (beta, see [slot-machine/README.md](slot-machine/README.md))    | Solo, on the player's own device, no room and no relay                       | Advice that is worked out from every way the drums can stop, drums and a lever shared with Crime or Die                            |
| 21  | **Bonk a Cop** (beta, see [bonk-a-cop/README.md](bonk-a-cop/README.md))          | Solo, on the player's own device, no room and no relay                       | A hit that is heard and seen within a blink of a tap, one machine shared with Crime or Die, and the parts of a solo game shared    |
| 22  | **Tin Crooks** (beta, see [tin-crooks/README.md](tin-crooks/README.md))          | Turn-based, but it runs: 1-20 friends around one race                        | Luck that is drawn a second before it is seen, a race that every page replays from it, exact prices that change all the time       |
| 23  | **Two Dice** (beta, see [two-dice/README.md](two-dice/README.md))                | Turn-based, 1-20 friends: one throws, all win or lose with it                | Real dice from your own hand with a drawn number, the same on every page to the last bit, that fly before the host has answered    |
| 24  | **Uncanny** (beta, see [uncanny/README.md](uncanny/README.md))                   | Solo for good, on the player's own device, no room and no relay              | Tin cans that stack, fly and dent with real physics (Rust, WebAssembly), one engine for dice and cans, and a proof for every shelf |
| 25  | **Three Dice** (beta, see [three-dice/README.md](three-dice/README.md))          | Turn-based, 1-20 friends around one dome                                     | A result that lies there before anybody chooses: nobody may find it, one player may know it, and it comes to light in three parts  |
| 26  | **The Money Wheel** (beta, see [money-wheel/README.md](money-wheel/README.md))   | Turn-based, 1-20 friends on one wheel, or everybody with their own           | A heavy wheel under a thumb that ends where it was drawn, the same on every page, with the last ticks of a real one                |
| 27  | **Baccarat** (beta, see [baccarat/README.md](baccarat/README.md))                | Turn-based without turns: 1-20 friends around one card                       | A card that one of them bends open and all of them see bend, sent in parts so no page knows more than it shows                     |

## What that demands from the core

| Requirement                                                                          | Needed by       | Status         | Where it lives                                                                           |
| ------------------------------------------------------------------------------------ | --------------- | -------------- | ---------------------------------------------------------------------------------------- |
| Room by invite code, join, leave, kick, lock                                         | all multiplayer | v1             | `relay-core`, `net`                                                                      |
| One authoritative host, picked and replaced by the relay                             | 1, 2, 4-8, 10   | v1             | `relay-core`                                                                             |
| Lossless host migration for turn-based (atomic commit = checkpoint + fan-out)        | 1, 4-7, 10      | v1             | `relay-core`, `game`                                                                     |
| Seat survives a reload or dropped connection (resume token)                          | all multiplayer | v1             | `relay-core`, `net`                                                                      |
| Per-player views of state (hidden information)                                       | 1, 4, 5, 7      | v1             | `game` (`view(state, viewer)`)                                                           |
| Lobby as a platform feature: players, ready, settings, owner, start, rematch         | 1, 4-7, 10      | v1             | `game`                                                                                   |
| Owner (who may start or change settings) is separate from network host               | 1, 5, 6         | v1             | `game`                                                                                   |
| Per-device options in the lobby ("On this device"), stored by the game, never sent   | 1               | v1             | `react`                                                                                  |
| Seeded randomness and injected time, so logic is deterministic and testable          | all             | v1             | `game`                                                                                   |
| Deadlines that fire even if the host tab is asleep, and survive migration            | 1, 4, 5, 7      | v1             | relay alarms                                                                             |
| Same game code runs with no server (single-player, tests, local dev)                 | 9, all tests    | v1             | `net` local transport runs the relay in-process                                          |
| Test harness: N simulated players, kill the host at any step                         | all             | v1             | `@games/game/testing`                                                                    |
| React bindings and a default lobby UI                                                | all             | v1             | `react`                                                                                  |
| Devices that never host (`canHost: false`)                                           | 5, 12           | v1 (relay)     | `relay-core`                                                                             |
| Spectators and late joiners                                                          | 4, 5, 7         | designed       | a peer that is in the room but not seated in the game                                    |
| Bots that fill seats                                                                 | 1, 6            | designed       | run on the host, state is in the checkpoint, so they migrate for free                    |
| Ephemeral streams that bypass state (strokes, cursors, emotes)                       | 4               | designed       | host `send` without commit; a direct peer broadcast needs a new room option              |
| Room chat in every phase, with unread count per device                               | 4, 11, all      | v1             | `game` (`session.chat`, host passes messages on), `react` (`Chat`)                       |
| Volatile channel, dropped when a socket is backed up                                 | 2, 8, 11        | v1             | `relay-core`, used by `@games/realtime`                                                  |
| Real-time runtime: fixed tick, inputs, snapshots, interpolation, periodic checkpoint | 2, 8, 11        | v1             | `@games/realtime` (worker simulation, `createRealtimeTable` test table)                  |
| Host that is silent but connected is replaced (watchdog on the round phase)          | 2, 8, 11        | v1             | `relay-core`, optional `realtimePhase` on `commit`                                       |
| Voluntary host handoff when the host tab is hidden                                   | 2, 8, 11        | v1             | `handoff` message, used by `@games/realtime`                                             |
| Canvas game: board fills the screen, frames pulled per animation frame               | 2, 8, 11        | v1             | `RealtimeGameModule` in `react`, `handle.frame()`                                        |
| A turn-based board that fills the screen (`fullScreen` on the module)                | 15, 17          | v1             | `react` (`Room`, `GameProps.leave`)                                                      |
| Per-device sound option, on by default, shown in the lobby                           | 2, 8, 11, 12    | v1             | `react` (`useSound`, `soundStore`)                                                       |
| A board reads the room's chat lines (`RealtimeBoardProps.chat.messages`)             | 12              | v1             | `react` (`RealtimeBoardProps`), `game` (`session.chat`)                                  |
| Rooms of up to 20 seats                                                              | 11              | v1             | `maxPlayers` 20 (`MAX_SEATS` in `@games/realtime`)                                       |
| Per-player stats on the result (knock-outs, damage, time), shown on the results list | 11              | v1             | optional `stats` on `RealtimeResult`, at most 8 numbers per player                       |
| Clock sync (relay time, round-trip estimate)                                         | 5, 8            | v1 (ping/pong) | `net`                                                                                    |
| Lobby minimum and open-seat label set from the game's config (bots fill seats)       | 11              | v1             | optional `lobby` hook on the game module (`@games/react`)                                |
| Save and resume beyond the life of a room                                            | 6, 9, 12        | v1             | `game` (`saves` opt-in), `realtime`, `react` (save store); IndexedDB, new room from it   |
| Host pinned to the owner, pause and wait when the owner drops                        | 12              | v1             | `@games/game` (fixed owner, opt-in), `@games/realtime`, `react`; guests `canHost: false` |
| Streaming a large state to a joiner (nearby chunks plus a small overview)            | 12              | v1             | `@games/realtime` (`world` opt-in, area transport), `react`; the game owns the items     |
| Per-player interest areas (updates only for nearby chunks)                           | 12              | v1             | `area` hook per seat in the owner's worker; the game derives the view from the head      |
| A volatile message of its own for every seat with each snapshot                      | 13              | v1             | `near` hook per seat in the owner's worker (`world` opt-in of `@games/realtime`)         |
| A game draws on the lobby's seat cards and players panel (who plays which character) | 12              | v1             | optional `lobby.seatSlot` and `lobby.panelExtra` on the game module (`@games/react`)     |
| Settings that lock at creation                                                       | 12              | designed       | owner-only lobby settings                                                                |
| A seat added after the round has started                                             | 12              | v1             | `@games/realtime`: seats added mid-round (decision 44)                                   |
| Cheat and debug panel in dev and preview builds only, cheats registered per game     | 12              | v1             | `react` (panel), `realtime` (host tool calls), `game` (chat notes)                       |
| Simultaneous secret submissions                                                      | 5, 7            | works today    | plain actions plus `view` hiding until reveal                                            |
| Private messages between two players                                                 | 6, 7            | works today    | state plus `view`                                                                        |
| Authority that runs on the server instead of a player                                | 3, 7            | later          | run the same game definition inside the relay as a virtual host                          |
| Matchmaking without a code                                                           | 3               | later          | a queue in front of rooms. A code is one way into a room, not the only one               |
| Binary snapshots, interest management, WebTransport                                  | 3               | later          | behind `encode`/`decode` and the transport interface                                     |
| Voice or video                                                                       | maybe 7         | out of scope   | would need WebRTC or an SFU                                                              |
| Accounts, friends, persistent stats                                                  | none yet        | out of scope   |                                                                                          |

## What the imagined games changed in the design

1. **The lobby moved out of game state.** In `uno-web` joining, ready flags and
   the owner are inside the rules reducer. Games 4, 5, 6 and 7 all need the same
   lobby, so the runtime owns it and a game only receives `setup({ players, config })`.
2. **Owner is not host.** The network host is an implementation detail that can
   move at any moment. The owner is the person who may press Start. Game 5 makes
   this obvious: the TV is the display, a phone is the owner, and either could
   be the host.
3. **Timers belong to the relay.** Games 1, 4, 5 and 7 have deadlines. Browser
   timers in a hidden tab are throttled, and a migrating host would lose them.
   The host asks the relay for an alarm and the relay delivers it to whoever is
   host at that time.
4. **The relay stores the checkpoint, not the players.** `uno-web` gives every
   player the full state so anyone can take over, which also lets anyone read
   every hand. Games 1, 4, 5 and 7 need secrets, so only the host and the relay
   hold full state and each player gets a view.
5. **Authority is a role, not a place.** Games 3 and 7 cannot trust a player's
   browser. A game definition is pure (`setup`, `apply`, `view`), so the same
   code can later run inside the relay. Nothing in a game may assume it runs in
   a browser.
6. **A room is not tied to a code.** Game 3 enters rooms through matchmaking.
   The relay keeps "how you got in" separate from "what a room is".
7. **Local play is the same code path.** Game 9 and every test run the relay
   logic in-process. There is no separate single-player API to keep in sync.
