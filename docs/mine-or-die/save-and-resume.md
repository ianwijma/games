# Mine or Die: save and resume

Part of [README.md](README.md). "Mine or Die" is a running title. This is the feature the game exists to force: **save and resume beyond the life of a room, client-side only.**

Two kinds of content below. Do not mix them up.

| Kind      | Meaning                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| Decisions | Confirmed. Listed in [decisions.md](decisions.md). Marked "decision N" here. |
| Findings  | Claude's technical study. Not decided.                                       |

The runtime is decided: the owner leads (decision 56, replaces decision 42), built on `@games/realtime` (decision 67). See [runtime-study.md](runtime-study.md).

## Confirmed decisions in short

Full list and dates: [decisions.md](decisions.md).

| Decision | Topic                    | In short                                                                                                                                                                         | Type |
| -------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 17       | Where the save lives     | Client-side only: no server storage, no accounts.                                                                                                                                | CORE |
| 18       | Who keeps the save       | Only the room owner. It lives on the owner's device.                                                                                                                             | CORE |
| 19       | Resume with other people | A save can resume with new people and without earlier ones.                                                                                                                      | CORE |
| 20       | Recognising players      | Device ID is the first way to match a joiner to a saved player.                                                                                                                  | CORE |
| 20       | Fixing a match           | The owner decides who is who.                                                                                                                                                    | CORE |
| 20       | Names                    | A player can set their own name.                                                                                                                                                 | CORE |
| 21       | Settings that lock       | Some lock at creation (examples: difficulty scaling, world seed). Others can change after the start.                                                                             | CORE |
| 33       | Which settings lock      | Locked at creation: seed, map size, ore plenty, difficulty scaling. The owner may change day length between days.                                                                | GAME |
| 32       | Who changes settings     | Only the owner may change settings while a game is running.                                                                                                                      | CORE |
| 46       | When a save is made      | A full save at the end of each day only. No five-minute save. Replaces decision 34.                                                                                              | CORE |
| 34       | (replaced by 46)         | Was: a full save each day plus a small save every five minutes. No longer applies.                                                                                               | CORE |
| 42       | (replaced by 56)         | Was: every device runs the factory itself. No longer applies.                                                                                                                    | CORE |
| 56       | Runtime                  | Owner leads. The owner's device runs the factory and is always the host. Other devices do not run it.                                                                            | CORE |
| 57       | What is synced           | Build and destroy events, belt throughput (not single items), and an inventory only when it is opened. The owner's device keeps the real counts.                                 | CORE |
| 58       | Chunk updates            | A device only gets updates for map chunks near its player. Devices animate belt items themselves from the throughput.                                                            | CORE |
| 67       | Runtime build            | Owner leads is built on `@games/realtime`. Guests join as devices that never host. Nearby-chunk updates ride in the message the host already sends. No protocol or relay change. | CORE |
| 70       | Own inventory            | A player's whole own inventory is synced all the time. Other inventories load only when opened (decision 57).                                                                    | GAME |
| 43       | Save size                | No cap on save size. Large, complex factories must be possible.                                                                                                                  | CORE |
| 47       | (retired, decision 73)   | Was: losing about two seconds of play when the host changes is accepted. Decision 56 retires it: the host never changes, so nothing is lost on a host change.                    | CORE |
| 73, 75   | Guests and the world     | Only the owner has the whole world and keeps the save (decisions 18, 73, 75). Guests hold only nearby chunks and a small overview (decision 79).                                 | CORE |
| 48       | Owner leaves             | When the owner leaves, the whole lobby disconnects.                                                                                                                              | CORE |
| 54       | Resume                   | A resumed save loads on the owner's device, which opens a normal room. No protocol change.                                                                                       | CORE |
| 55       | Leaving and crashing     | Leaving on purpose makes a full save first. A crash of the owner's device loses everything since the last day end. That is accepted.                                             | CORE |
| 59       | (replaced by 79)         | Was: everyone downloads the save in the lobby and the game waits for every player. No longer applies.                                                                            | CORE |
| 79       | Streaming                | The world is streamed, not downloaded. Guests get only chunks near them, plus a small whole-map overview. Replaces decisions 59 and 64.                                          | CORE |
| 80       | Streamed chunks          | A chunk carries the terrain as it is now. The radius follows the device's view. A margin is fetched ahead. A received chunk stays and shows the last seen state (decision 87).   | CORE |
| 87       | Far chunks               | A far chunk keeps what the device last saw and refreshes in range. The farthest chunks are dropped when a device holds too many.                                                 | CORE |
| 81       | Not yet arrived          | An area that has not arrived yet is covered in dark smog.                                                                                                                        | GAME |
| 83       | Relay record             | The relay holds only a small record of the room, never the world. The 48,000 byte save cap stays as a guard and is never reached.                                                | CORE |
| 61       | Owner drops by accident  | The game pauses for everyone and waits a short while. If the owner does not return, the lobby closes and progress since the last day end is lost.                                | CORE |
| 65, 68   | Owner drop wait          | How long the game waits for a dropped owner is a lobby setting. Default two minutes.                                                                                             | CORE |
| 69       | Background save          | A save is also made when the owner's app or tab goes to the background.                                                                                                          | CORE |
| 35       | How many saves           | Only the latest full save is kept. No history.                                                                                                                                   | CORE |
| 27       | Backup                   | The owner can export the save as a file and import it on another device. Still no server.                                                                                        | CORE |
| 28       | Taking over a save       | Another player can take over only through the save file. Whoever imports it becomes the owner.                                                                                   | CORE |
| 36       | Unmatched players        | Items of a saved player nobody is matched to stay in the save, out of reach, until the owner matches someone.                                                                    | CORE |
| 29       | Belts in the save        | Items on belts are stored as a count per belt tile. On screen items still move.                                                                                                  | GAME |
| 31       | Game over                | The save is marked as ended and cannot be resumed. The team starts a new run.                                                                                                    | GAME |
| 22       | Old saves                | Designed to be compatible. On a format change, try to migrate. If that fails, say "save is incompatible with this game version".                                                 | CORE |
| 23       | Older game versions      | Loading a save in an older game version is not supported for now. Maybe later.                                                                                                   | CORE |
| 5        | Time                     | Time is paused while nobody is playing, so a saved game does not age.                                                                                                            | GAME |
| 6        | Personal inventories     | Each player has one. An absent player's items are unreachable.                                                                                                                   | GAME |

Chunk limit (decisions 80, 87): a received chunk is kept until the device holds too many, then the farthest are dropped.

## How it would work

| Step                    | What                                                                                                                                                                                                                                                                  | Status                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Save                    | The owner's device writes the game state to IndexedDB, with the game id and game version. A full save at the end of each day, one when the owner leaves on purpose, and one when the owner's app or tab goes to the background.                                       | decisions 46 (replaces 34), 55 and 69                                        |
| Backup                  | The owner exports the save as a file and imports it on another device.                                                                                                                                                                                                | decision 27                                                                  |
| Resume                  | The save loads on the owner's device, which opens a normal room. The owner's device is the host.                                                                                                                                                                      | decisions 54 and 56                                                          |
| Protocol                | No protocol change.                                                                                                                                                                                                                                                   | decision 54                                                                  |
| Streaming               | No lobby download. A guest gets the chunks near it from the owner's device, plus a small overview. Chunks carry the current terrain. A margin is fetched ahead. Received chunks stay and show the last seen state (decision 87). Areas not yet arrived are dark smog. | decisions 79, 80 and 81 (replace 59 and 64; the progress in 71 is void)      |
| Mid-day joiner          | A player can join at any time. It gets nearby chunks the same way as at the start.                                                                                                                                                                                    | decisions 44 and 79                                                          |
| Owner leaves            | The whole lobby disconnects.                                                                                                                                                                                                                                          | decision 48                                                                  |
| Owner drops by accident | The game pauses for everyone and waits a short while. If the owner does not return, the lobby closes and progress since the last day end is lost.                                                                                                                     | decisions 61, 65 and 68. The wait is a lobby setting, two minutes by default |
| Joiners                 | Joiners arrive as new seats. The owner maps them to saved players (decision 20). Items of unmatched saved players stay out of reach.                                                                                                                                  | decision 36                                                                  |
| Migrate                 | A hook runs when the save's version is older than the game's version (follows from decision 22).                                                                                                                                                                      | decision 22                                                                  |

Streaming limit (decisions 80, 87): a received chunk is kept until the device holds too many, then the farthest are dropped.

## Findings (not decided)

| Finding               | Detail                                                                                                                                  | Source                                   | Question     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------ |
| Runtime               | Decided: the owner leads. The owner's device runs the factory and is always the host.                                                   | Decision 56                              | decided      |
| Belts hold counts     | Decided: store counts per tile, not single items. This keeps the save small.                                                            | Decision 29                              | decided      |
| Relay message size    | One relay message is at most 256 KiB. Saves have no size cap (decision 43), so the world is streamed in chunks (decision 79).           | `packages/protocol/src/index.ts:211`     | decided (79) |
| Real-time cap         | Real-time runtime caps a save at 48,000 bytes (`:50`) and a full game at 48,000 (`:52`). Never reached, stays as a guard (decision 83). | `packages/realtime/src/types.ts:50`      | decided (83) |
| No protocol change    | The save loads on the owner's device, which opens a normal room.                                                                        | Decision 54                              | decided      |
| Terrain is not stored | With a locked seed, store only what players changed: chopped trees, emptied ore, buildings.                                             | Claude's study, see [world.md](world.md) | none         |

Both path:line references were checked on 2026-12-09 and point at the lines named.

## Two gaps the earlier study did not cover

| Gap                      | Why it matters                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personal inventories     | They put players into the save (decision 6). The save then needs the "who is who" remap screen (decision 20) to hand items to the right joiner.                                                                                       |
| 20 players and big saves | 20 players (decision 10) were sized against the 256 KiB relay message. Their inventories are only about 9 KB. A big factory can pass 256 KiB. Saves have no cap (decision 43), so the world is streamed in many chunks (decision 79). |

## Risks

| Risk                         | What can go wrong                                                                                                         | Idea to check                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Save above one relay message | A big factory passes 256 KiB. The save cannot travel in one message. There is no cap on save size (decision 43).          | Guests get only nearby chunks (decision 79). Pack tiles as counts.                                                              |
| Slow owner device            | The owner's device runs the whole factory. If it cannot keep up, the game slows for everyone (decision 60).               | See [runtime-study.md](runtime-study.md), "Owner leads" (decision 67).                                                          |
| Owner drops by accident      | The game pauses and waits. If the owner does not return, progress since the last day end is lost (decision 61).           | The wait is a lobby setting, two minutes by default (decisions 65 and 68).                                                      |
| Crash                        | A crash of the owner's device loses everything since the last day end, up to a whole day. Accepted (decisions 46 and 55). | A full save is made when the owner leaves on purpose (decision 55).                                                             |
| Old saves                    | A rule change makes an old save wrong. A generator change makes the same seed give a different map.                       | Save a game version. Write a migration for each change. Keep a test save per version.                                           |
| Seed and generator           | The map is made again from the seed, so the generator is part of the save format.                                         | Treat a generator change as a format change.                                                                                    |
| One device                   | The save lives on the owner's device only. Clearing site data loses the game.                                             | The owner can export the save as a file and import it elsewhere (decision 27). Only the latest full save is kept (decision 35). |
| Remap mistakes               | Device ID matches the wrong person (shared phone, new browser).                                                           | The owner decides who is who, so can correct a match (decision 20).                                                             |

## Open points

One proposal waits for a yes: question 41. There are no other open questions. See [open-questions.md](open-questions.md).
