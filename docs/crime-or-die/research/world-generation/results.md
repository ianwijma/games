# World generation: what it gave

The numbers of each finished task of [the plan](plan/steps.js), before and after. Each row was measured in turns on one machine, so compare
within a row and never between two tables. No real phone was measured, unless a row says so: "slower" is a slowed-down browser.

## M1: the map version follows the release (PRs 749, 755)

| What                          | Before                                | After                              |
| ----------------------------- | ------------------------------------- | ---------------------------------- |
| A world of an older release   | Only from a kept file, or not at all  | Always opens, with a warning       |
| A friend without that city    | Almost 2 minutes of download          | Makes it, as always                |
| Two releases in one room      | Could wait without end                | Refused at the door                |

Proof: the long evening and eight bots are the same, but for what was meant.

## 1: look nearby, not everywhere (PRs 752, 753, 758)

Node 24 on PopOS, the quickest of four turns.

| World                | Make the city  | Harbours and ferries | First map, with both |
| -------------------- | -------------- | -------------------- | -------------------- |
| Dusk City            | 1358 to 814 ms | 826 to 110 ms        | 3.7 to 2.1 s         |
| 12 islands           | 1572 to 1142   | 778 to 185           | 3.8 to 2.5 s         |
| Wild island of 12 km | 94 to 1.3 s    | 1051 to 152          | 94 to 2.3 s          |

146 worlds are the same to the last byte, on two machines. `map/work.test.ts` guards the work from now on.

## 2: keep the helper (PR 751)

| Browser                   | Next map      | Ten quick moves of a slider |
| ------------------------- | ------------- | --------------------------- |
| Chromium                  | 1.45 to 0.88 s | 2.87 to 0.83 s             |
| Chromium, about 6x slower | 8.1 to 3.8    | 9.8 to 3.3                  |
| WebKit                    | 1.94 to 1.42  | 2.13 to 1.71                |
| Firefox: no gain          | 1.44 to 1.53  | 1.52 to 1.73                |

## 5: take the last work off the page (PRs 757, 759, 761, 763, 767, 768, 769, 772)

Chrome on PopOS with its real graphics card, the middle of three. The longest stop of the page:

| Where                        | Before | After          | 4x slower: before | After  |
| ---------------------------- | ------ | -------------- | ----------------- | ------ |
| Map maker, default           | 0.80 s | none over 0.05 | 3.1 s             | 0.07 s |
| Map maker, 12 islands        | 3.4 s  | none over 0.05 | 13.7 s            | 0.18 s |
| Lobby of a room              | 0.58 s | 0.06 s         |                   |        |
| From Start until in the city | 2.0 s  | 0.10 s         | 7.2 s             | 0.40 s |

All stops together from Start until in the city: 4.6 to 0.16 s. The goal was 0.05 s, and the first picture in the city does not make it.

## 6: count from the middle of each land (PRs 750, 754, 760)

| 302 km from home                         | Before  | After |
| ---------------------------------------- | ------- | ----- |
| A thing beside its place, at most        | 1.11 px | 0     |
| Jump from one picture to the next        | 1.37 px | 0     |
| A whole picture in the city, for the cost | 1.777 ms | 1.734 |

## 12, parts 1 and 2: a town in the middle of a land (PRs 762, 770)

A main road ends at most 1.5 m from where the land wants it, 4.2 m on the roughest edge, in over 1,600 towns. The mean of five seeds, Node 22 on
`ubuntu-devbox`: 3 km in 73 ms, 5.5 km in 203, 10 km in 847.

## Not finished yet

- **3:** the owner's device opens Dusk City in 0.28 s where it took 1.33, and 12 islands in 0.79 where it took 2.7 (PR 775). The page: 0.12 s
  where it took 1.19, after a reload.
- **7:** our script for one picture, screen of a phone and a processor 6x slower: 2.2 ms in the jungle and 6.5 in the city. A step in the city
  costs the same with a jungle in the world: 22 calls more in 1,384,548,487, once.
