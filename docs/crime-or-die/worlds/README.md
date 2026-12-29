# Crime or Die: worlds you draw, and worlds from real places

Tried from 2026-12-23 on, as a proof of concept. It works, and it is not in the game. This folder keeps what we learned, so
that somebody can go on with it later. Nothing here is being built now.

## Two tracks

| Track                                        | What it is                                             | Goal                                                |
| -------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------- |
| 1. [Custom worlds](custom-worlds.md)         | You draw roads, zones, water and hills. A town appears | Recreate the worlds of GTA, and make others         |
| 2. [Worlds from real places](real-places.md) | You frame a spot on the map of the world               | Play in any city or on any island                   |
| Under both: [what they share](shared.md)     | Zones, heights, roads, rivers, weather, landmarks      | Also has the steps to bring the old code up to date |

The owner wants to go on with track 1 first (2026-12-29).

```
 your drawing ──┐
                ├─► sketch ─► blocks ─► the normal map maker: lots, houses, yards, street things
 a real place ──┘
```

**The one idea to remember:** a city is only blocks with a zone, and whatever is not a block is road. So a drawing and a real
place only have to deliver blocks. Both fill in the same small file, the _sketch_. Every new thing we made for a sketch
worked for both tracks at once.

## Easy to read, with pictures

Private pages of the owner, made for reading with dyslexia: big letters, short lines, a button that reads aloud, and maps that
you can turn and drive on.

| Page                                                                  | About                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------- |
| [Custom worlds](https://artifact.wijma.cloud/page/1fvqi6yo)           | Track 1, with a card for every GTA world                |
| [Worlds from real places](https://artifact.wijma.cloud/page/gk6gd3ck) | Track 2, with a calculator for area and scale           |
| [Map making findings](https://artifact.wijma.cloud/page/hopi6wso)     | The first page: all 38 zones, 21 landmarks and 12 films |

The first two are made from [pages/](pages/README.md) in this folder. What they tell is also in the two documents, with the
pictures, so you never need a page to follow the story. Only the live maps, the drawing board and the sliders are just there.

## Where the code is

| What         | Where                                                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch       | [`t3/crime-or-die-custom-map-research`](https://github.com/ianwijma/games/tree/t3/crime-or-die-custom-map-research), last commit `6b38ca6`                                   |
| Pull request | [PR 53](https://github.com/ianwijma/games/pull/53), open. Without the branch: `git fetch origin pull/53/head`                                                                |
| To play with | [The preview of PR 53](https://games-pr-53.wijma.cloud/crime-or-die/draw/). "Mountain island", then "Drive", is the quickest look                                            |
| Older notes  | [map-from-sketch.md](https://github.com/ianwijma/games/blob/t3/crime-or-die-custom-map-research/docs/crime-or-die/map-from-sketch.md) on the branch. This folder replaces it |

**Mind:** the branch began on 2026-12-23. On 2026-12-29 `develop` was 336 commits further, and it had made its own hills,
weather, wild land and level files. File names in these documents are those of the branch, unless it says "now in the game".

## What the owner decided

| Date       | Decision                                                                               | Row                      |
| ---------- | -------------------------------------------------------------------------------------- | ------------------------ |
| 2026-12-23 | Drawing a map and real places are both wanted, and a map does not have to be an island | [472](../decisions-2.md) |
| 2026-12-23 | Free map servers for now, our own later                                                | [473](../decisions-2.md) |
| 2026-12-23 | Generated islands get the new zones too, when both pages become one                    | [474](../decisions-2.md) |
| 2026-12-23 | Height counts when you drive                                                           | [475](../decisions-2.md) |
| 2026-12-29 | Two tracks, custom worlds first. The work goes on in threads of its own                | [476](../decisions-2.md) |
| 2026-12-29 | PR 53 is brought up to date with the game                                              | [477](../decisions-2.md) |

Still open: questions 263 to 268 in [open-questions.md](../open-questions.md).

On the branch the rows and questions have other numbers, and those numbers mean something else on `develop` now. Use the
numbers here.

## Pick up a task

| Start with                                                 | When                                         |
| ---------------------------------------------------------- | -------------------------------------------- |
| [Bring PR 53 up to date](shared.md#bring-pr-53-up-to-date) | Always first. Both tracks stand on it        |
| [The tasks of custom worlds](custom-worlds.md#tasks)       | You want to draw a world and play in it      |
| [The tasks of real places](real-places.md#tasks)           | You want better cities, or players to choose |
