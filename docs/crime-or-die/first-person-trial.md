# Crime or Die: the first-person trial

Tried on 2026-12-26, not in the game. It works, but it was not a big success. The owner played it on a desktop on
2026-12-29: interesting, but it does not fit this game for now.

The findings, with pictures from above and in first person side by side, are on a private page of the owner:
[First person in Crime or Die](https://artifact.wijma.cloud/page/0qur3o68).

## Where the code is

On a branch of its own, with a draft PR that stays open. It is not merged. On 2026-12-29 the branch got the newest version of
the game, so everything built since the trial is in it too.

| What         | Where                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Branch       | [`t3/first-person-mode-poc`](https://github.com/ianwijma/games/tree/t3/first-person-mode-poc)                                      |
| Pull request | [PR 87](https://github.com/ianwijma/games/pull/87). Without the branch: `git fetch origin pull/87/head`                            |
| Longer notes | [first-person.md](https://github.com/ianwijma/games/blob/t3/first-person-mode-poc/docs/crime-or-die/first-person.md) on the branch |

To play it: the preview of PR 87, or check out the branch, `npm install`, `npm run dev`, and start a room. Then press P, or on
a phone: Cheats, "First person".

## What we ran into

The biggest limits first:

- **Everything is drawn to be seen from above.** The back of a van is one white plane, a shop window one yellow plane, and
  nobody has a face. This is the most work to fix.
- **Places without an inside.** The metro has no walls or ceiling, car parks have no ceiling, and in a tram, bus or train
  you sit on the roof.
- **Shooting is flat.** A bullet has a direction, but no up or down.
- **It plays differently.** Crowds stand on top of you, and police or a friend round the corner are out of sight. In one
  room, whoever plays from above sees more.
- **In a room it looks empty far away.** One message has space for people up to about 64 m.

## What it costs

| On a desktop, on foot, downtown | From above | First person |
| ------------------------------- | ---------- | ------------ |
| Drawing one picture             | 1.6 ms     | 2.5 ms       |
| Triangles                       | 199,000    | 375,000      |
| People alive                    | 157        | 839          |
| A tick of a room with 8 players | 2.2 ms     | 5.7 ms       |

Measured on the first version. The last row comes from a test without a screen. Nothing was measured on an iPhone.

## If somebody tries again

- **Get the newest version first.** The branch gets old fast: in four days `develop` went 236 commits further, and eight files
  clashed.
- **What worked well:** one city with two cameras. The boxes already had real heights, so no rule of the game changed and the
  game from above stayed the same. Start with `draw/eyes.ts` and `lift()` in `draw/shaders.ts` on the branch.
- **Look at every new place.** What is fine from above can hide your eyes. In a boat they were inside the hull at first.
