# Mine or Die: plan

Status: slices 1A to 4 are built (sound and music, in PR 48; demo D8 waits for the owner; the owner leads, a world can be saved, continued, exported and imported, the world streams to up to 20 players on maps up to 65,536 tiles a side, smelters and crafters make the whole recipe tree, tools speed up hand work and planted trees grow). The public release is called "Mine or Die" (decision 131).

Mine or Die is a co-op factory game for up to 20 friends, on phone and desktop. Its real job is to force one core feature: **save and resume beyond the life of a room, client-side only** (see [save-and-resume.md](save-and-resume.md)). The world rules are in [world.md](world.md).

It has its own identity. It does not copy the name, art or content of any commercial game.

Every point below is marked **GAME** (only this game cares) or **CORE** (the shared libraries must do it).

## How this folder works

| File                                     | What it is for                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| [README.md](README.md)                   | Overview: loop, plan, why the game exists                                          |
| [world.md](world.md)                     | World rules and ideas for later                                                    |
| [save-and-resume.md](save-and-resume.md) | The core feature: findings and risks                                               |
| [decisions.md](decisions.md)             | Every confirmed decision, numbered. The source of truth.                           |
| [open-questions.md](open-questions.md)   | Every open point, numbered.                                                        |
| [specs/](specs/README.md)                | One build spec per slice of the build order below                                  |
| [recipes.md](recipes.md)                 | Items, recipes, pit values, building costs (decision 52)                           |
| [runtime-study.md](runtime-study.md)     | The study behind owner leads. Backs decisions 56 to 61, 67 to 72, 79 to 83 and 87. |
| [mockups/](mockups/README.md)            | The accepted Furnace Night look: pages, drawing code and WebP images               |

Nothing is decided until it is in [decisions.md](decisions.md). Other files carry its number, like "(decision 14)". Only the lead edits the two numbered files.

## Why it exists

| Fact                 | Detail                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Core feature         | Save and resume, kept on the owner's device. No server copy.                                                    |
| Catalog              | Row 6 (long board game) and row 9 (space trading sim) already list it as `designed`. Nothing has proved it yet. |
| Rule of this repo    | A core feature needs a row in [game-catalog.md](../game-catalog.md) first.                                      |
| Before any core work | Add a catalog row for this game. Done: row 12 in [game-catalog.md](../game-catalog.md).                         |

## The game loop

1. Mine ore with miners placed on ore patches.
2. Move it on conveyor belts.
3. Smelt it, craft it in factories.
4. Dump items in the pit for money. More processed means more money.
5. Meet the daily money quota. It rises slowly.
6. Miss a day: game over. Start again.

## Confirmed decisions in short

Full list and dates: [decisions.md](decisions.md).

| Decision                | Topic                    | In short                                                                                                                                                                                                                                                                                                               | Type |
| ----------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 3                       | Loop                     | Mine, belts, smelt, craft, dump in the pit for money. More processed pays more.                                                                                                                                                                                                                                        | GAME |
| 4                       | Quota                    | A daily money quota that rises slowly. Missing a day is game over.                                                                                                                                                                                                                                                     | GAME |
| 4                       | Co-op                    | Players work as a team.                                                                                                                                                                                                                                                                                                | GAME |
| 5                       | Time                     | Time is paused while nobody is playing.                                                                                                                                                                                                                                                                                | GAME |
| 6                       | Inventory                | Each player has a personal inventory. An absent player's items are unreachable.                                                                                                                                                                                                                                        | GAME |
| 7, 33, 107              | Day length               | A setting: 10, 20, 30, 45 or 60 minutes, default 30. The owner may change it in game; it applies from the next day.                                                                                                                                                                                                    | GAME |
| 8                       | Manual work              | Manual mining and crafting exist. Slower, not viable long term. Short days stay playable.                                                                                                                                                                                                                              | GAME |
| 9                       | Devices                  | Phone and desktop are equal.                                                                                                                                                                                                                                                                                           | GAME |
| 10, 101                 | Players                  | Alone or up to 20. Step 1 supports 1 to 4.                                                                                                                                                                                                                                                                             | GAME |
| 11, 102, 103            | Difficulty               | A locked setting: the quota grows 10%, 20% or 30% a day. It does not scale with player count.                                                                                                                                                                                                                          | GAME |
| 21                      | Settings                 | Some change after the game starts. Others lock at creation (examples: difficulty scaling, seed).                                                                                                                                                                                                                       | CORE |
| 33, 130                 | Locked settings          | Locked at creation: seed, map size, ore plenty, difficulty, price mode. Day length can change in game.                                                                                                                                                                                                                 | GAME |
| 12                      | World                    | Generated from a seed. The seed locks at creation. Details in [world.md](world.md).                                                                                                                                                                                                                                    | GAME |
| 24, 131                 | Name                     | "Mine or Die" is the name of the public release.                                                                                                                                                                                                                                                                       | GAME |
| 29                      | Belts                    | Items on belts are stored as a count per belt tile. On screen items still move.                                                                                                                                                                                                                                        | GAME |
| 31                      | Game over                | The save is marked as ended and cannot be resumed. The team starts a new run.                                                                                                                                                                                                                                          | GAME |
| 40, 50, 62, 66          | Art style                | Picked from theme mockups. Settled: "Furnace Night" (mockup 2a). See "Art style" below.                                                                                                                                                                                                                                | GAME |
| 41, 52                  | Recipe tree              | The proposed tree is accepted as a start. Values are tuned by playing. See [recipes.md](recipes.md).                                                                                                                                                                                                                   | GAME |
| 42                      | Runtime (replaced by 56) | Was: every device runs the factory itself. No longer applies.                                                                                                                                                                                                                                                          | CORE |
| 56                      | Runtime                  | Owner leads. The owner's device runs the factory and is always the host. Other devices do not run it.                                                                                                                                                                                                                  | CORE |
| 57                      | What is synced           | Build and destroy events, belt throughput (not single items), and an inventory only when it is opened. The owner's device keeps the real counts.                                                                                                                                                                       | CORE |
| 58                      | Chunk updates            | A device gets updates only for map chunks near its player. Devices animate belt items themselves from the throughput.                                                                                                                                                                                                  | CORE |
| 60                      | Building limit           | There is no building limit. If the owner's device cannot keep up, the game slows down for everyone.                                                                                                                                                                                                                    | GAME |
| 67, 113                 | Runtime build            | Owner leads is built on `@games/realtime`. Guests join as devices that never host. Nearby-chunk updates ride in the message the host already sends. Relay and contract changes are allowed when backward compatible and tested.                                                                                        | CORE |
| 65, 68                  | Owner drop wait          | How long the game waits for a dropped owner is a lobby setting. Default two minutes.                                                                                                                                                                                                                                   | CORE |
| 69                      | Background save          | A save is also made when the owner's app or tab goes to the background.                                                                                                                                                                                                                                                | CORE |
| 70                      | Own inventory            | A player's whole own inventory is synced all the time. Other inventories load only when opened (decision 57).                                                                                                                                                                                                          | GAME |
| 44                      | Joining                  | A player can join at any time, also in the middle of a day.                                                                                                                                                                                                                                                            | GAME |
| 59, 64                  | (replaced by 79)         | Were: everyone downloads the save in the lobby, and a mid-day joiner sees a progress bar. No longer apply.                                                                                                                                                                                                             | CORE |
| 71                      | Lobby download (void)    | Decision 86 changes this: the lobby shows the save size to everyone. No download progress (decision 79).                                                                                                                                                                                                               | GAME |
| 79                      | Streaming                | The world is streamed, not downloaded. Guests get only chunks near them, plus a small whole-map overview. Only the owner has the whole world and keeps the save (73, 75).                                                                                                                                              | CORE |
| 80                      | Streamed chunks          | A chunk carries the terrain as it is now. The radius follows the device's view. A margin is fetched ahead. A received chunk stays and shows the last seen state (decision 87).                                                                                                                                         | CORE |
| 87                      | Far chunks               | A far chunk keeps showing what the device last saw and refreshes when the player is back in range. The farthest chunks are dropped when a device holds too many.                                                                                                                                                       | CORE |
| 81                      | Not yet arrived          | An area that has not arrived yet is covered in dark smog.                                                                                                                                                                                                                                                              | GAME |
| 82                      | Overview                 | The whole-map overview (minimap) shows terrain, buildings as dots, and players.                                                                                                                                                                                                                                        | GAME |
| 83                      | Relay record             | The relay holds only a small record of the room, never the world. The 48,000 byte save cap stays as a guard and is never reached.                                                                                                                                                                                      | CORE |
| 74, 76, 344             | Tools and costs          | Everyone starts with a poor axe and pickaxe; a crafted one is an upgrade that takes no slot (decisions 344 to 349). It speeds up chopping and mining, never wears out. Building costs are in [recipes.md](recipes.md).                                                                                                 | GAME |
| 77, 100                 | Money                    | Money is the team's quota score. It cannot buy anything in steps 1 to 4. Step 5 adds upgrades bought at day end (decision 139).                                                                                                                                                                                        | GAME |
| 78                      | Build order              | Game slice first. See "Build order" below.                                                                                                                                                                                                                                                                             | BOTH |
| 112, 133                | How the build runs       | Workers build from the specs without asking in between. The lead merges build PRs after a clean review and green CI. Demos only when a whole system is done.                                                                                                                                                           | BOTH |
| 111                     | Releases                 | Every finished step is released on the public site. The owner releases.                                                                                                                                                                                                                                                | GAME |
| 88                      | Power                    | No power in the first version. Mines, belts and crafters just run. Smelters burn coal as part of the recipe.                                                                                                                                                                                                           | GAME |
| 89                      | Start                    | A player starts with nothing: bare hands.                                                                                                                                                                                                                                                                              | GAME |
| 104, 105                | Inventory                | 15 slots of 20: a hotbar of 5 plus a sheet of 2 rows of 5, with a crafting toggle. Tap an item, then tap where it goes. Replaces the 8 slots of 91.                                                                                                                                                                    | GAME |
| 92                      | Shared buildings         | Everything built is shared. Any player can remove or change anything.                                                                                                                                                                                                                                                  | GAME |
| 90, 102, 103            | Quota numbers            | Day 1 needs 10000 money (whole money, x100 scale, 148). Each day needs 10%, 20% or 30% more (difficulty easy, normal, hard). No player-count factor (103 replaces it). Tuned by playing.                                                                                                                               | GAME |
| 99                      | Money                    | One running total for the run. It never resets. The quota counts only what was earned today.                                                                                                                                                                                                                           | GAME |
| 97, 98                  | Machines                 | Hand mining and crafting from step 1. Arms load and unload smelters and crafters (step 3). A mine drops onto a belt, a belt runs into the pit. No splitters or underground belts.                                                                                                                                      | GAME |
| 128, 129                | Machine slots and prices | Machines have slots, tiers and a "pick recipe" button. Price mode is fixed, random or demand; a price list shows each day.                                                                                                                                                                                             | GAME |
| 324 to 327              | Chests and mines         | A tap opens them in the machine panel: a chest's 3 stacks both ways, the ore a mine holds take only.                                                                                                                                                                                                                   | GAME |
| 340 to 343              | Desktop inventory        | On a desktop one wide panel without tabs. Your own slots are always 2 rows of 5, below a line when a building is open.                                                                                                                                                                                                 | GAME |
| 107, 132, 135           | Day end and chat         | At day end the game pauses on a sequence: a quota hit or failed splash, three line graphs (money against quota, actions per player, distance walked), then the graphs with the chat. Text chat in play too.                                                                                                            | GAME |
| 134                     | Inventory layout         | Mockup approved: the hotbar replaces the build bar (buildings are carried items), the inventory button floats over the world, the chat is an icon bottom right (d166).                                                                                                                                                 | GAME |
| 108, 109, 110           | Tuning, art, sound       | Factorio's numbers as the starting point (numbers only). Art mockups first, every building in four rotations. Effects plus three chiptune tunes per day, in step 4 (decision 139).                                                                                                                                     | GAME |
| 114 to 123              | Saves and players        | IndexedDB store, many worlds per device, start on the entry screen, reload and release saves, iPhone backup hints, a device id that only suggests a character.                                                                                                                                                         | CORE |
| 116, 117, 125, 140, 162 | Owner and joiners        | Fixed owner as a per-game opt-in. Background pauses with the countdown. Anyone with the code joins mid-day. A joiner waits for the owner only when there is a real choice of saved character; otherwise they get a new character automatically. An "owner approves joiners" setting, off by default, adds a yes or no. | CORE |
| 130                     | World settings           | Locked: seed, map size, ore plenty, difficulty, price mode. In game: day length, owner wait, joiner approval.                                                                                                                                                                                                          | GAME |
| 72                      | Desktop hint             | For huge factories the lobby hints that a desktop owner runs better than a phone. A hint only, nothing is blocked.                                                                                                                                                                                                     | GAME |
| 45, 49                  | Camera                   | Isometric: a diamond grid, objects show two sides and a top. A player may be partly hidden behind a machine.                                                                                                                                                                                                           | GAME |
| 25, 53, 149             | Map size                 | Presets: small 128 x 128, medium 192 x 192, large 256 x 256. Custom size: multiples of 16 up to 65,536 a side (149).                                                                                                                                                                                                   | GAME |
| 18                      | Save owner               | Only the room owner keeps the save.                                                                                                                                                                                                                                                                                    | CORE |
| 19                      | Resume                   | A save resumes with new people and without earlier ones.                                                                                                                                                                                                                                                               | CORE |
| 20                      | Returning players        | Device ID first. The owner decides who is who. A player can set their own name.                                                                                                                                                                                                                                        | CORE |
| 22                      | Old saves                | Compatible by design. On a format change, migrate. If that fails: "incompatible with this game version".                                                                                                                                                                                                               | CORE |
| 23                      | Older game versions      | Loading a save in an older game version is not supported now. Maybe later.                                                                                                                                                                                                                                             | CORE |

Chunk limit (decisions 80, 87): a received chunk is kept until the device holds too many, then the farthest are dropped.

## Technical approach

Short list here. Detail and risks are in [save-and-resume.md](save-and-resume.md).

- Owner leads (decision 56, replaces decision 42). The owner's device runs the factory and is always the host. Other devices do not run it.
- Owner leads is built on `@games/realtime`. Guests join as devices that never host. Updates for nearby chunks ride in the message the host already sends (decision 67, see [runtime-study.md](runtime-study.md)). Relay-core and real-time contract changes are allowed when backward compatible and tested (decision 113).
- Synced: build and destroy events, belt throughput and an inventory only when it is opened (decision 57). A device only gets updates for chunks near its player (decision 58). A player's own inventory is always synced in full (decision 70).
- If the owner drops by accident, the game pauses and waits. The wait is a setting, two minutes by default (decisions 61, 65, 68, 130). When the owner's app or tab goes to the background the game saves, pauses and runs the same countdown (decisions 69, 117). An owner who reloads within the wait gets the newest save back into the same room (decision 118).
- The world is streamed, not downloaded (decision 79, replaces 59 and 64). A guest gets only chunks near it and a small overview. A chunk carries the terrain as it is now, the radius follows the device's view, a margin is fetched ahead, and a received chunk stays and shows the last seen state until the device holds too many, then the farthest are dropped. It refreshes when the player is back in range (decisions 80 and 87). Areas not yet arrived are dark smog (decision 81). The overview shows terrain, buildings as dots and players (decision 82). Only the owner has the whole world and keeps the save (decisions 73, 75).
- The relay holds only a small record of the room, never the world (decision 83).
- Belts store counts per tile, not single items (decision 29).
- There is no cap on the size of the world save on the owner's device (decision 43, see [save-and-resume.md](save-and-resume.md)). The relay's room checkpoint keeps its 48,000-byte guard (decision 83).
- A resumed save loads on the owner's device, which opens a normal room. No protocol change (decision 54).
- If the owner leaves, the whole lobby disconnects (decision 48). The fixed owner is a per-game opt-in (decision 116). A player can join at any time (decisions 44, 125).
- There is no building limit from step 2 on. A slow owner device slows the game for everyone (decision 60). Step 1 has a temporary world-full limit, because its whole world rides in the relay's 48,000-byte messages (decision 143, [specs/1b-factory.md](specs/1b-factory.md)). Step 1 also has no durable save (decision 96): a step 1 world lives only as long as its room and cannot move into step 2.

## Art style

The style is "Furnace Night", mockup 2a (decisions 62 and 66). It settles the choice left open in decision 50.

| Part          | What                                                                    |
| ------------- | ----------------------------------------------------------------------- |
| Mood          | Dark, with black outlines, riveted plates and fire glow.                |
| View          | Isometric (decision 49).                                                |
| Machines      | A bit bigger than in the first mockup (decision 62).                    |
| Sizes         | The mockup drew machines about 30% bigger and the pit 3 x 3. A start.   |
| Expanded look | The expanded look of mockup round 4 is accepted as it is (decision 66). |
| Details       | Fixed while building.                                                   |

The mockups are in [mockups/](mockups/README.md): the wide world, the phone screen and the kit sheet.

![Wide world](mockups/world-wide.webp)

![Phone screen](mockups/phone.webp)

![Kit sheet](mockups/kit-sheet.webp)

## Build order: game slice first

The order is decided (decision 78): game slice first, each core piece when the game needs it. Every step is cut into slices. Each slice has one spec in [specs/](specs/README.md), is built from it without asking the owner, and ends at a demo of a finished system (decision 133). Every finished step is released on the public site by the owner (decision 111).

| Step | Slice                      | What is built                                                                                                                                                                                                            | Demo                                                                                             | Spec                                           |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| 0    | Catalog row                | Row 12 in [game-catalog.md](../game-catalog.md). Done.                                                                                                                                                                   | none                                                                                             | none                                           |
| 0    | 0C Compressed state (core) | Game state compressed before it goes over the line, for every game; size limits count compressed bytes (decision 171). Runs alongside 1A; 1B does not wait for it and its limit never depends on a ratio (decision 172). | none: a measurements table                                                                       | [0-compression.md](specs/0-compression.md)     |
| 1    | 1A World and hands         | The package, seeded small map, isometric drawing, walking, hand mining and chopping, hand crafting (decision 97), 15-slot inventory and hotbar (decision 104).                                                           | D1: phone images, a 30 s video, the overview box and line (d157)                                 | [1a-world.md](specs/1a-world.md)               |
| 1    | 1B Factory slice           | Mines and belts, the pit and money (decision 99), quota (decisions 102, 103), the day-end sequence with per-minute graphs (decisions 107, 135), chat, game over, step 1 settings. 1 to 4 players.                        | D2: preview link to play, 60 s video. Then the owner releases step 1.                            | [1b-factory.md](specs/1b-factory.md)           |
| 1    | 1C Cheats and debug        | Test tools (core, dev and preview builds only): a cheat panel any game can plug into, Mine or Die cheats and bots (200 to 203). 1x2 splitter and arm; inventories take items only through arms (204 to 216).             | Images of the panel, overlays and bots. Not in a release.                                        | [1c-cheats.md](specs/1c-cheats.md)             |
| 2    | 2A Owner leads             | Fixed owner opt-in, owner always host, pause and countdown on a drop or background, joining mid-day with optional approval (decisions 116, 117, 125).                                                                    | D3: video of two phones side by side, preview link                                               | [2a-owner-leads.md](specs/2a-owner-leads.md)   |
| 2    | 2B Save and resume         | Device id, save store, entry screen, continue, export and import, characters, the reload, release and iPhone handling (decisions 114 to 123).                                                                            | D4: video of play, close and continue with a new friend; preview link                            | [2b-save-resume.md](specs/2b-save-resume.md)   |
| 2    | 2C Streaming, 20 players   | Head-only save, chunks streamed to guests, overview and minimap (decision 124), every map size, 20 players and the load test (decisions 121, 126, 127).                                                                  | D5: video, load-test table, one real phone session by the owner. Then the owner releases step 2. | [2c-stream-scale.md](specs/2c-stream-scale.md) |
| 3    | 3A Full chain              | Arm (decision 98), smelter, crafter tiers, machine slots and "pick recipe" (decision 128), every recipe, price modes (decision 129).                                                                                     | D6: video ore to machine kit, preview link                                                       | [3a-full-chain.md](specs/3a-full-chain.md)     |
| 3    | 3B Finish                  | Tools, planting, polish.                                                                                                                                                                                                 | D7: a full-day playtest. Then the owner releases step 3.                                         | [3b-finish.md](specs/3b-finish.md)             |
| 4    | 4 Sound                    | Effect sounds for about everything (decision 139) and the chiptune music (decision 110).                                                                                                                                 | D8: video with sound, preview link. Then the owner releases step 4.                              | [4-sound.md](specs/4-sound.md)                 |
| 5    | Upgrades (future)          | Spend money at day end on upgrades (decision 100). Not specced.                                                                                                                                                          | none yet                                                                                         | none                                           |

Strict order from 1A to 2C. 3A needs 2C, because machines sync through the streamed chunks.

0C runs alongside 1A; 1B does not wait for it. If it slips, 1B ships with uncompressed envelopes and the same world-full limit, which is computed on the uncompressed bound either way (decision 172, [specs/1b-factory.md](specs/1b-factory.md), "World-full limit"). Compression only sends less; bigger worlds come with streaming in 2C.

### Slice status

| Slice | Status |
| ----- | ------ |
| 0C    | Done   |
| 1A    | Done   |
| 1B    | Done   |
| 1C    | Done   |
| 2A    | Done   |
| 2B    | Done   |
| 2C    | Done   |
| 3A    | Done   |
| 3B    | Done   |
| 4     | Done   |

Rule: slices 0C, 2A, 2B and 2C each start with a design pass against the real code in `packages/`. The pass must close the spec's "Open design findings", with `createTable` / `createRealtimeTable` reproductions first, and get an independent review before coding starts.

The step 1 release has a temporary world-full limit (decision 143) and no durable save (decision 96). Its release text says so, and that a step 1 world cannot move into step 2 ([specs/1b-factory.md](specs/1b-factory.md), "Release note").

### Owner gates before code

Pictures the owner approves before that part is built (decisions 104, 107, 109). All gates are done.

| Gate                                                                                                    | Before     | State                                                                                               |
| ------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------- |
| G1 Art mockups for step 1, every building in four rotations (decision 109)                              | 1A art, D1 | Approved (decision 173): [g1-*.webp](mockups/README.md)                                             |
| G2 Inventory, hotbar and crafting sheet (decision 104)                                                  | 1A layout  | Approved (decisions 134, 136): [inventory-layout.webp](mockups/inventory-layout.webp), "After" half |
| G3 Day-end screen (decision 107)                                                                        | 1B layout  | Approved (decisions 135, 136): [day-end-sequence.webp](mockups/day-end-sequence.webp)               |
| G4 Art mockups for step 3: arm, smelter, crafter tiers, machine panel, in four rotations (decision 109) | 3A art, D6 | Approved (decisions 217, 269 to 272): [g4-*.webp](mockups/README.md)                                |
| G5 Art for tools and saplings (decision 109)                                                            | 3B art, D7 | Approved (decisions 290 to 293): [g5-*.webp](mockups/README.md)                                     |

### Step 5 (future)

Upgrades bought with money at the day reset (decision 100): tech that unlocks buildings, faster builds and the like. The day-end screen leaves room for it. Before it is specced the owner must decide, among others, whether spending money lowers the score.

## Open points

See [open-questions.md](open-questions.md).
