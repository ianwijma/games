# Mine or Die: plan

Status: planned, nothing built. "Mine or Die" is a running title, not the final name. It stays until the owner decides otherwise (decisions 1 and 24).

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
| [open-questions.md](open-questions.md)   | Every open point, numbered. One proposal waits for a yes.                          |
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

| Decision       | Topic                    | In short                                                                                                                                                                         | Type |
| -------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 3              | Loop                     | Mine, belts, smelt, craft, dump in the pit for money. More processed pays more.                                                                                                  | GAME |
| 4              | Quota                    | A daily money quota that rises slowly. Missing a day is game over.                                                                                                               | GAME |
| 4              | Co-op                    | Players work as a team.                                                                                                                                                          | GAME |
| 5              | Time                     | Time is paused while nobody is playing.                                                                                                                                          | GAME |
| 6              | Inventory                | Each player has a personal inventory. An absent player's items are unreachable.                                                                                                  | GAME |
| 7, 33          | Day length               | A lobby setting. Default about 30 minutes. The owner may change it between days.                                                                                                 | GAME |
| 8              | Manual work              | Manual mining and crafting exist. Slower, not viable long term. Short days stay playable.                                                                                        | GAME |
| 9              | Devices                  | Phone and desktop are equal.                                                                                                                                                     | GAME |
| 10             | Players                  | Up to 20.                                                                                                                                                                        | GAME |
| 11             | Difficulty               | Scales with player count, but mostly set by lobby settings.                                                                                                                      | GAME |
| 21             | Settings                 | Some change after the game starts. Others lock at creation (examples: difficulty scaling, seed).                                                                                 | CORE |
| 33             | Locked settings          | Locked at creation: seed, map size, ore plenty, difficulty scaling. Day length can change between days.                                                                          | GAME |
| 12             | World                    | Generated from a seed. The seed locks at creation. Details in [world.md](world.md).                                                                                              | GAME |
| 24             | Name                     | "Mine or Die" stays until the owner decides otherwise.                                                                                                                           | GAME |
| 29             | Belts                    | Items on belts are stored as a count per belt tile. On screen items still move.                                                                                                  | GAME |
| 31             | Game over                | The save is marked as ended and cannot be resumed. The team starts a new run.                                                                                                    | GAME |
| 40, 50, 62, 66 | Art style                | Picked from theme mockups. Settled: "Furnace Night" (mockup 2a). See "Art style" below.                                                                                          | GAME |
| 41, 52         | Recipe tree              | The proposed tree is accepted as a start. Values are tuned by playing. See [recipes.md](recipes.md).                                                                             | GAME |
| 42             | Runtime (replaced by 56) | Was: every device runs the factory itself. No longer applies.                                                                                                                    | CORE |
| 56             | Runtime                  | Owner leads. The owner's device runs the factory and is always the host. Other devices do not run it.                                                                            | CORE |
| 57             | What is synced           | Build and destroy events, belt throughput (not single items), and an inventory only when it is opened. The owner's device keeps the real counts.                                 | CORE |
| 58             | Chunk updates            | A device gets updates only for map chunks near its player. Devices animate belt items themselves from the throughput.                                                            | CORE |
| 60             | Building limit           | There is no building limit. If the owner's device cannot keep up, the game slows down for everyone.                                                                              | GAME |
| 67             | Runtime build            | Owner leads is built on `@games/realtime`. Guests join as devices that never host. Nearby-chunk updates ride in the message the host already sends. No protocol or relay change. | CORE |
| 65, 68         | Owner drop wait          | How long the game waits for a dropped owner is a lobby setting. Default two minutes.                                                                                             | CORE |
| 69             | Background save          | A save is also made when the owner's app or tab goes to the background.                                                                                                          | CORE |
| 70             | Own inventory            | A player's whole own inventory is synced all the time. Other inventories load only when opened (decision 57).                                                                    | GAME |
| 44             | Joining                  | A player can join at any time, also in the middle of a day.                                                                                                                      | GAME |
| 59, 64         | (replaced by 79)         | Were: everyone downloads the save in the lobby, and a mid-day joiner sees a progress bar. No longer apply.                                                                       | CORE |
| 71             | Lobby download (void)    | Decision 86 changes this: the lobby shows the save size to everyone. No download progress (decision 79).                                                                         | GAME |
| 79             | Streaming                | The world is streamed, not downloaded. Guests get only chunks near them, plus a small whole-map overview. Only the owner has the whole world and keeps the save (73, 75).        | CORE |
| 80             | Streamed chunks          | A chunk carries the terrain as it is now. The radius follows the device's view. A margin is fetched ahead. A received chunk stays and shows the last seen state (decision 87).   | CORE |
| 87             | Far chunks               | A far chunk keeps showing what the device last saw and refreshes when the player is back in range. The farthest chunks are dropped when a device holds too many.                 | CORE |
| 81             | Not yet arrived          | An area that has not arrived yet is covered in dark smog.                                                                                                                        | GAME |
| 82             | Overview                 | The whole-map overview (minimap) shows terrain, buildings as dots, and players.                                                                                                  | GAME |
| 83             | Relay record             | The relay holds only a small record of the room, never the world. The 48,000 byte save cap stays as a guard and is never reached.                                                | CORE |
| 74, 76         | Tools and costs          | Bare hands always work. A tool speeds up chopping and mining, never wears out. Building costs are in [recipes.md](recipes.md).                                                   | GAME |
| 77             | Money                    | Money is the team's quota score. It cannot buy anything. Ways to spend it may come later.                                                                                        | GAME |
| 78             | Build order              | Game slice first. See "Build order" below.                                                                                                                                       | BOTH |
| 84,93          | Next step                | The docs PR gets a third review round. The lead merges it for the owner once the review is clean and CI is green. Then an architect writes the spec for the first build step.    | BOTH |
| 88             | Power                    | No power in the first version. Mines, belts and crafters just run. Smelters burn coal as part of the recipe.                                                                     | GAME |
| 89             | Start                    | A player starts with nothing: bare hands.                                                                                                                                        | GAME |
| 91             | Inventory size           | A small inventory, for example 8 slots. Belts are needed early.                                                                                                                  | GAME |
| 92             | Shared buildings         | Everything built is shared. Any player can remove or change anything.                                                                                                            | GAME |
| 90             | Quota numbers            | Day 1 needs 100 money, each day 20% more than the last, times the number of players at creation. Tuned by playing.                                                               | GAME |
| 72             | Desktop hint             | For huge factories the lobby hints that a desktop owner runs better than a phone. A hint only, nothing is blocked.                                                               | GAME |
| 45, 49         | Camera                   | Isometric: a diamond grid, objects show two sides and a top. A player may be partly hidden behind a machine.                                                                     | GAME |
| 25, 53         | Map size                 | Presets: small 128 x 128, medium 192 x 192, large 256 x 256. Custom size has no limit.                                                                                           | GAME |
| 18             | Save owner               | Only the room owner keeps the save.                                                                                                                                              | CORE |
| 19             | Resume                   | A save resumes with new people and without earlier ones.                                                                                                                         | CORE |
| 20             | Returning players        | Device ID first. The owner decides who is who. A player can set their own name.                                                                                                  | CORE |
| 22             | Old saves                | Compatible by design. On a format change, migrate. If that fails: "incompatible with this game version".                                                                         | CORE |
| 23             | Older game versions      | Loading a save in an older game version is not supported now. Maybe later.                                                                                                       | CORE |

Chunk limit (decisions 80, 87): a received chunk is kept until the device holds too many, then the farthest are dropped.

## Technical approach

Short list here. Detail and risks are in [save-and-resume.md](save-and-resume.md).

- Owner leads (decision 56, replaces decision 42). The owner's device runs the factory and is always the host. Other devices do not run it.
- Owner leads is built on `@games/realtime`. Guests join as devices that never host. Updates for nearby chunks ride in the message the host already sends. No protocol or relay change (decision 67, see [runtime-study.md](runtime-study.md)).
- Synced: build and destroy events, belt throughput and an inventory only when it is opened (decision 57). A device only gets updates for chunks near its player (decision 58). A player's own inventory is always synced in full (decision 70).
- If the owner drops by accident, the game pauses and waits. The wait is a lobby setting, two minutes by default (decisions 61, 65, 68). A save is also made when the owner's app or tab goes to the background (decision 69).
- The world is streamed, not downloaded (decision 79, replaces 59 and 64). A guest gets only chunks near it and a small overview. A chunk carries the terrain as it is now, the radius follows the device's view, a margin is fetched ahead, and a received chunk stays and shows the last seen state until the device holds too many, then the farthest are dropped. It refreshes when the player is back in range (decisions 80 and 87). Areas not yet arrived are dark smog (decision 81). The overview shows terrain, buildings as dots and players (decision 82). Only the owner has the whole world and keeps the save (decisions 73, 75).
- The relay holds only a small record of the room, never the world (decision 83).
- Belts store counts per tile, not single items (decision 29).
- There is no cap on save size (decision 43, see [save-and-resume.md](save-and-resume.md)).
- A resumed save loads on the owner's device, which opens a normal room. No protocol change (decision 54).
- If the owner leaves, the whole lobby disconnects (decision 48). A player can join at any time (decision 44).
- There is no building limit. A slow owner device slows the game for everyone (decision 60).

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

The order is decided (decision 78). The sizes are estimates (see the package sizes in [runtime-study.md](runtime-study.md)). The work leans on decisions 54 to 61, 67 and 79.

| Step | What                                                                                                                                            | Type |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 0    | Add the catalog row in [game-catalog.md](../game-catalog.md). Done.                                                                             | Docs |
| 1    | Game slice: a small playable world for 1 to 4 players. Mine, belt, pit, quota (decision 78).                                                    | GAME |
| 2    | Core pieces, each added when the game needs it: save and resume, owner as fixed host with pause-and-wait, streaming with overview, larger rooms | CORE |
| 3    | Then: smelter, crafter, prices, tools, manual mining and crafting                                                                               | GAME |

Step 1 has no smelting or crafting, yet buildings cost gears and planks. How buildings are obtained in the first slice is proposed in question 41, not decided. The proposal: free in the first slice, costs switch on with the smelter and crafter slice.

Each core change needs a test (see CLAUDE.md). Next step (decisions 84 and 93): the docs PR gets a third review round. The lead then merges it for the owner once the review is clean and CI is green. Then an architect writes the spec for the first build step on a new branch.

## Open points

One proposal waits for a yes: question 41. There are no other open questions. See [open-questions.md](open-questions.md).
