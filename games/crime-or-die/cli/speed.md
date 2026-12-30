# The speed, measured

The refactor may not make the game slower. `speed.mjs` has the numbers for that, on `pop-os` only: the machines of GitHub differ too
much from each other. The first result is [speed.json](speed.json). It is measured again when the hubs are cut, and at the end.

The commit in `speed.json` is from before the hubs were cut. It came into develop with pull request 301, so it is in the history there.

## Measure

In `games/crime-or-die`, after `npm ci` in the root:

```sh
node cli/speed.mjs --against cli/speed.json
```

- **It takes about ten minutes.** Use the PC as little as you can meanwhile, and start no build or test yourself.
- **Commit first.** It warns when there are changes that are in no commit, because then nobody knows later what was measured.

| End code | What                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| 0        | Compared, and not slower than it may be                                                                               |
| 1        | Slower: over 5% for `middle`, `mean` and `plain`, over 10% for the slow end (`p95`). Or the script itself broke       |
| 2        | The two cannot be compared: a number is missing on one side, or Node, the browser, the machine or the work is another |

- **Four numbers of each:** `middle`, `p95` and `mean` are over the quickest time of every single step. `plain` is the mean of one whole
  play as it was. When JavaScript cleans up is never at the same step twice, so a change that leaves more to clean up shows in `plain`.
- **Why 10% there:** p95 is about the few slowest steps, such as when JavaScript cleans up. By itself it already differs by 2 to 4% from
  run to run, so with 5% it would be red without a reason. What makes every step slower shows in the other three anyway.
- It prints a table, and one line of JSON. `--out <file>` keeps that. More options: at the top of `speed.mjs`.
- No browser? `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install --no-shell chromium`. Without that first word it can throw away
  browsers that other checkouts still use.

## What is measured

| Number                       | What                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One step of the host         | Every `game.tick` of the long evening ([long.md](../src/scenes/long.md)): 5 minutes, 30 a second. No drawing, no fingerprints                                 |
| One message that it makes    | `LiveCity.message`, for each of the three players 15 times a second: what is close to them, packed. It comes after the step, so it is not in the number above |
| One step of a guest's page   | The two guests in that same evening, 60 steps a second: take in what the host sent, their own step, and their answer. No drawing                              |
| One message that it takes in | Only the first part of that: read what the host sent, and bring the mirror up to date. In one of every four steps                                             |
| One frame, its script        | The page of the map maker while somebody plays, with its HUD: the frame, its timers and React. Ten seconds of 60 frames each                                  |
| One frame, until the next    | The same frame as the browser sees it: with layout and painting, on the real graphics card, and without waiting for the screen                                |

The page always shows the same: the default city, on a rainy evening, 1280x800, somebody who stands beside the road at the centre.

- **"Until the next" is the time of the page itself,** with handing the picture over. The graphics card works in another process and need
  not be done by then. For a refactor of TypeScript that is enough: the script also checks that the card gets as many calls and triangles.
- **The host does not warm up first.** Four steps, in which the game works something out for the first time, take 130 to 280 ms each.
  Together they are about 10% of its mean, and nothing of its middle. They stay in, because the game does that work for players too.

## Why it is steady

- **The same work every time.** The page has a clock of its own (`speed-clock.js`): a sixtieth of a second per frame, however long that
  frame took. Its dice are fixed too. After every play the script checks that the end is the same.
- **Built as one file,** as players get it. Loaded file by file, a cut in more files would look slower than it is.
- **Other work on the machine:**
  - A play begins when others use at most two processors in the last half of the processor. After five minutes it begins anyway.
  - It always runs on the same four cores of that half. The first half also has the desktop: there all is 6% slower, and less steady.
  - A play that took over 5% longer than the quickest was disturbed. It does not count, and another one is played. The table says how many.
  - A run is 3 plays of the evening or 4 of the page. Of every single step the quickest one counts.
- **The page and the host never run at the same time.**

## What it can see

- **A whole new measurement gave the same within 1.2% for the host, 1% for a guest and 1.6% for the frame,** right after the first one,
  while other threads were at work. A step of the host that was made 7% slower on purpose came out as +7.6%, and the end code was 1.
- **So 5% shows. Less than 2% does not:** that can be chance.
- **"Not steady"** is a spread over 2% between the runs. The slow end nearly always has that, up to 4%, and the page now and then, up to
  3.2%. The middle of the five runs counts, and that is steadier.
- Plays are chosen by how long they took, so the spread in the table looks a bit better than it is. That is why it was measured twice.
- The guest is the page of `room/testroom.ts`, with the real mirror and the real wire. It does not see `room/page.ts` itself, the drawing
  of a guest's page, the relay, a phone, or places other than that street.

## When it is slower

1. With end code 2, look at the lines `NOT THE SAME` and `NOT COMPARED`. Another Node, browser, driver or kernel is another measurement.
   Other work means that the game does something else than it did, or that the scene was changed.
2. Then measure the old commit again on the same day, and compare with that. It is the `commit` in `speed.json`:

```sh
git worktree add --detach /tmp/speed-was <commit>
cd /tmp/speed-was && npm ci && cd games/crime-or-die && node cli/speed.mjs --out /tmp/was.json
```
