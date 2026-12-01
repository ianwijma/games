# Boxed In: plan

Status: plan, reviewed in three rounds on 2026-12-01. No code yet.

Boxed In is a top-down battle royale on a game board, for 2 to 20 friends, on
phone and desktop. Its real job is to prove that real-time games work on the
relay with one player's browser as host (see "Two modes, one concept" in
[architecture.md](architecture.md)). Friends cheating on friends is accepted.

## Decisions

| Topic      | Decision                                                                          |
| ---------- | --------------------------------------------------------------------------------- |
| Name       | Boxed In (`games/boxed-in`)                                                       |
| Art style  | "Punchboard": flat cardboard tokens, thick cream die-cut edge, hard offset shadow |
| Devices    | Phone and desktop are equal targets                                               |
| Sound      | Synthesised in the browser, no audio files                                        |
| Protocol   | One new optional field on `commit` (watchdog). No `PROTOCOL_VERSION` bump         |
| Fog of war | Drawn on the client. Everyone receives every position                             |
| Spectating | After a knock-out you follow a living player, with that player's view             |

Theme: the island is an oddly shaped game board on the felt. Players are round
tokens. You drop in gliding on a face-down card. Loot lies on the board as
face-down cards with the site's `CardBack` and flips when picked up. The
backpack is a dice bag. The shrinking zone is the box lid closing.

## Goals

| #   | Goal                              | Done when                                                                                                                                                                                                                                                                                             |
| --- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Real-time works on the relay      | In a 20-player room, each of the 19 guests gets 15 snapshots a second in the relay load test, and the host keeps its 30 ticks a second                                                                                                                                                                |
| G2  | The host can vanish at any moment | Host tab closed: play resumes within 1 s. Host frozen: within 4 s. Both if the next player responds. Positions rewind under 0.2 s, at worst 1 s. No lasting result a player saw (pickup, swap, knock-out, winner) is undone. A relay crash can lose more: back to its last save, every 5 s by default |
| G3  | Guns and melee feel good          | With shooter and host both at 150 ms ping to the relay, hits land where the shooter saw them                                                                                                                                                                                                          |
| G4  | A full round plays                | Drop in, loot, box lid closes, one winner, the rest spectate                                                                                                                                                                                                                                          |
| G5  | Phone and desktop are equal       | A phone player can win against desktop players, inventory included                                                                                                                                                                                                                                    |
| G6  | It belongs on the site            | Punchboard art, the shared card back as loot, the table lobby around it                                                                                                                                                                                                                               |

## Network design

| Flow                                                 | Rate                 | Channel           |
| ---------------------------------------------------- | -------------------- | ----------------- |
| Player to host: current controls, sequenced          | 30 / s               | volatile          |
| Player to host: swap, pick up, use (with an id)      | when it happens      | reliable, retried |
| Host to all: one shared snapshot, shots included     | 15 / s, about 1.5 KB | volatile          |
| Host: lasting results together with their checkpoint | 1 to 4 / s           | `commit`          |

- The relay allows 60 messages a second per connection. The host stays under
  30, also when all 20 players fire, because shots ride inside snapshots.
- A full room costs the relay about 3.4 Mbit/s of snapshot fan-out. The host
  receives about 570 inputs a second and uploads up to about 1 Mbit/s of
  checkpoints in a busy fight (commit target: under 32 KB).
- **Lasting results** (pickup, swap, knock-out, lid stage, winner) are sent as
  `commit.out` of the commit that stores them. Guests see them with the commit,
  the host on `committed`, and snapshots hold them back until then. Recoil,
  tracers, hit flashes and non-lethal damage show at once. The final blow and
  everything a knock-out causes go out in one batch with all other pending
  results, sent within 250 ms of the host deciding it; each player shows it on
  arrival. The result message carries its commit number, and each snapshot
  names the newest commit the host knows is stored and has included, so a
  snapshot that is behind cannot undo a result on screen.
- **Controls** carry a sequence number and expire after 250 ms, so a lost "stop
  firing" ends by itself. One-off actions keep one id across retries and host
  changes; the last id and its outcome per player are part of the checkpoint.
  Every payload names its round and host epoch.
- **Host handover.** The new host loads the checkpoint. If it holds a newer
  snapshot from the same round and the previous host, it takes player positions
  from it. Loot, knock-outs and the random state always come from the
  checkpoint. A host whose tab is hidden hands off by itself.
- **Watchdog.** The host switches it on when play starts and off when it ends,
  with one optional field on `commit`. The relay applies it in the same step as
  the commit that starts or ends the round, so a host that freezes right after
  Start is already watched.
  While on, the relay replaces a host that sends nothing for 3 s, restarts the
  countdown for every new host, and does not pick a timed-out host again until
  it sends something. The on/off state is part of the relay's snapshot file
  (off for older files), so it survives a relay restart. If nobody can host,
  the game pauses. A frozen successor costs another 3 s.
- **Lag compensation.** Own movement is predicted. Others are drawn about
  100 ms behind. Each shot says which snapshot moment the shooter saw; the host
  keeps 500 ms of positions and judges the hit there.

## Phone inventory

- Ammo, better armour and a better bag are picked up by walking over them.
- A weapon: tap the card, then tap the slot to swap. No dragging.
- Bag items: tap to use, hold to drop.

## Tasks

"Needs" lists direct prerequisites. The graph is acyclic and everything leads
to P5.

### 1. Runtime (`packages/realtime`, `packages/game`, `relay-core`)

| Id  | Task                              | Needs          | Done when                                                                                                                                                                                                                                                                                        |
| --- | --------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | Catalog row and design note       |                | Row exists and names what the game stresses. Import rule recorded in `CLAUDE.md` and `games/README.md`: a real-time game may import `@games/realtime`, which sits between `game` and `react`                                                                                                     |
| R5  | One session for both modes        | R1             | One session, connection and checkpoint sequence with a driver interface; turn-based is the first driver. Existing game tests pass unchanged, old checkpoints load, only one writer ever commits                                                                                                  |
| R2  | Runtime skeleton and tick loop    | R1, R5         | `defineRealtimeGame`; a dummy game ticks at a steady 30 Hz on a fake clock                                                                                                                                                                                                                       |
| R8  | Test table for real-time          | R2             | Simulated players; drop a chosen message for one chosen player, kill the host, restart the relay at any tick. A host-kill test takes a few lines                                                                                                                                                 |
| R3  | Controls and snapshot streams     | R2, R8         | Lost "stop firing" ends within 250 ms; doubled swap applies once; input from before a handover is ignored                                                                                                                                                                                        |
| R4  | Lasting results and checkpoints   | R2, R3         | Host under 30 messages a second with 20 players firing and no relay errors; acknowledged-then-lost swap is retried; stored-but-unanswered swap is not applied twice; several knock-outs and the winner in one 250 ms window stay within 4 commits a second                                       |
| R6  | Host handover                     | R3, R4, R8     | Fresh snapshot: rewind under 0.2 s. No snapshot or reload: at most 1 s. Both tested                                                                                                                                                                                                              |
| R7  | Relay replaces a silent host      | R1             | Relay only. Idle lobby host never replaced; frozen host replaced after 3 s; frozen successor also caught; two frozen players do not trade the role; after a relay restart mid-round a frozen first host is caught and a restored lobby is left alone; old and new clients and snapshot files mix |
| R9  | Smoothing and own-move prediction | R3             | No visible snapping at 150 ms ping with 5% loss                                                                                                                                                                                                                                                  |
| R10 | Lobby, play and results hand-offs | R2, R4, R6, R7 | `GameShell` picks the driver and opens a real-time room; create, join, ready, start, results and back to lobby work across a host change and with the watchdog                                                                                                                                   |

### 2. Rules (pure, tested, no drawing)

| Id  | Task                             | Needs              | Done when                                                                                                                                                                                                                                                                                                                 |
| --- | -------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | World, walls and movement        | R2                 | Tests for sliding along walls and corners                                                                                                                                                                                                                                                                                 |
| S2  | Guns                             | S1                 | Each gun's time to knock-out matches the weapon table                                                                                                                                                                                                                                                                     |
| S3  | Melee                            | S1                 | Swing arc, one hit per swing, knock-back as in the table                                                                                                                                                                                                                                                                  |
| S4  | Lag compensation                 | S2, S3, R9         | 150/150 ms case with smoothing and a shot between ticks; a moving target crossing cover with unequal legs                                                                                                                                                                                                                 |
| S5  | Loot and inventory               | S1                 | Two gun slots, melee slot, armour, dice bag of 4; every pickup and swap case tested                                                                                                                                                                                                                                       |
| S6  | The box lid (zone)               | S1                 | A full shrink schedule runs in a test                                                                                                                                                                                                                                                                                     |
| S7  | Drop-in on a card                | S1                 | Everyone lands on the board, nobody inside a wall                                                                                                                                                                                                                                                                         |
| S8  | Round flow and spectate          | S2, S3, S5, S6, S7 | A scripted round ends with one winner                                                                                                                                                                                                                                                                                     |
| S9  | Full-round tests with host kills | S8, S5, R8, R6     | Host killed in every phase, also before the relay stores a pickup and after storing but before the host hears back. Host loss: all agree, no lasting result shown is undone, both delivery orders (a guest showing commit 42 keeps it when a snapshot that knows 41 arrives). Relay crash: all converge on the saved file |

### 3. Client

| Id  | Task                              | Needs           | Done when                                               |
| --- | --------------------------------- | --------------- | ------------------------------------------------------- |
| C1  | Canvas drawing and camera         | S1, R9          | 60 frames a second on a mid-range phone                 |
| C2  | Field of view                     | C1              | An enemy behind a wall is never drawn                   |
| C3  | Desktop controls                  | C1              | WASD, mouse, number keys, from one data table           |
| C4  | Touch controls                    | C1              | Twin sticks in portrait and landscape, targets 44 px    |
| C5  | HUD and inventory                 | S5, C1          | A swap takes two taps and under a second                |
| C6  | Sound and heard-not-seen rings    | C2, S2          | Sound is off until the player turns it on               |
| C7  | Spectate camera                   | S8, C2, R6      | Works through a host change                             |
| C8  | Host-switch loader and end screen | R6, C1, S8, R10 | The overlay never stays longer than the switch          |
| C9  | Token animation                   | C1, A2          | Walk, sway, recoil, hit, knock-out flip; reduced motion |

### 4. Art and map (SVG only)

| Id  | Task                        | Needs       | Done when                                                     |
| --- | --------------------------- | ----------- | ------------------------------------------------------------- |
| A1  | Token, weapon and item set  |             | Whole set under 500 KB                                        |
| A2  | Motion sheet                | A1          | Approved by Ian                                               |
| A3  | The board: island and towns | S1, A1      | 5 or 6 towns; crossing on foot takes about 90 s               |
| A4  | Box cover and site entry    | A1, R10, C1 | A room can be created and joined from the game page at 360 px |

### 5. Prove it

| Id  | Task                            | Needs                          | Done when                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | 20-player load test             | S9, A3, S4                     | Host is a real browser tab running the game; 19 bot guests join through the real relay with `STATE_FILE`, real rules and board, at the busy 4 commits a second. Measured: bytes both ways, gaps at each of the 19 guests, ticks the browser host completes each second against 33 ms, relay block and write times. Numbers in `limitations.md`; largest commit under 32 KB |
| P2  | Real-device handover test       | C8, P1, R7, R10, A4, C4        | Locked phone, hidden tab and pulled wifi all continue                                                                                                                                                                                                                                                                                                                      |
| P3  | Gun-feel tuning                 | C3, C4, C5, S4, S8, C9, A4     | Ian says guns and melee feel good; in a mixed round a phone player swapped weapons and can win                                                                                                                                                                                                                                                                             |
| P4  | Docs                            | P1, R10                        | A new real-time game can be started from the docs alone                                                                                                                                                                                                                                                                                                                    |
| P5  | Full suite, build, pull request | P2, P3, P4, A3, A4, C5, C6, C7 | CI passes. Release note in the pull request: the live relay must allow `boxed-in` in `ALLOWED_GAMES` and deploy before the site                                                                                                                                                                                                                                            |

## Weapons (proposal)

| Weapon     | Role                               | Damage | Fire rate | Range | Magazine |
| ---------- | ---------------------------------- | ------ | --------- | ----- | -------- |
| Pea Pistol | Reliable starter                   | 2      | 3         | 3     | 12       |
| Popper     | Sprays up close                    | 1      | 5         | 2     | 30       |
| Scatter    | One big cone of pellets            | 5      | 1         | 1     | 5        |
| Dart Rifle | All-rounder                        | 3      | 4         | 4     | 24       |
| Longshot   | Slow, hits hard, narrows your view | 5      | 1         | 5     | 4        |
| Flick      | Default melee (bare hands)         | 2      | 3         | melee |          |
| Rulebook   | Wide swing, big knock-back         | 4      | 2         | melee |          |

Scores are 1 to 5. Real numbers live in the weapon data table (S2, P3).
