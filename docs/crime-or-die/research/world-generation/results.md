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

## 3: open the saved file (PRs 775, 777, 778)

In a new worker on `ubuntu-devbox`, middle values. Made against opened:

| Who                                                 | Made     | Opened |
| --------------------------------------------------- | -------- | ------ |
| Owner's worker, Dusk City with harbours, Chromium   | 1,326 ms | 122 ms |
| The same in WebKit                                  | 1,738    | 104    |
| The same in Firefox                                 | 1,521    | 126    |
| The same, 12 islands, Chromium                      | 2,720    | 305    |
| Page, Dusk City with all drawing lists, Chromium    | 2,133    | 1,155  |
| Small map in the lobby, Dusk City, Chromium         | 1,301    | 192    |

In a real room, a small town, one run each: from Start 3.1 s the first time, and 2.3 in the same town again.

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

## 8: one helper for the lands (PR 788)

Until the first piece of the jungle is there, Chrome on `ubuntu-devbox`, the middle of five:

| When                                     | Before   | After  |
| ---------------------------------------- | -------- | ------ |
| While a city is kept                     | 965 ms   | 202 ms |
| The same as on a phone                   | 1,448 ms | 189 ms |
| Nothing else to do: it starts cold       | 74 ms    | 117 ms |
| As on a phone, nothing else to do        | 116 ms   | 129 ms |

Measured first: one helper keeps up in the jungle. 0.0% of the pictures miss a piece, on foot, in the fastest car and boat, and at a made-up
120 m/s, also 12x slower. Only a zoom from all of it down to a street in 3 s gains by more: 5.3% with one and 3.9 with six on a PC, 22.8 and
11.1 at 12x slower. So no team of helpers.

## 9: send changes piece by piece (PRs 783, 789)

20 km of cut path, 3 m wide, two made-up walks, in letters:

| What                                          | Before              | After             |
| --------------------------------------------- | ------------------- | ----------------- |
| All of it                                     | 528,000 and 498,000 | 15,600 and 16,800 |
| A friend who joins, the middle of 100 spots   | all of it           | 1,200 and 4,100   |
| The most that anybody gets                    | all of it           | 1,900 and 7,300   |
| Messages for that                             | over 60, a sum      | 1                 |

On PopOS the host needs 0.006 ms for each player when nothing is new, and 0.1 to 0.2 ms when somebody gets all of it.

## 12, parts 1 and 2: a town in the middle of a land (PRs 762, 770)

A main road ends at most 1.5 m from where the land wants it, 4.2 m on the roughest edge, in over 1,600 towns. The mean of five seeds, Node 22 on
`ubuntu-devbox`: 3 km in 73 ms, 5.5 km in 203, 10 km in 847.

## Not finished yet

- **4:** from Start until somebody is in the city, owner and guest, real relay, software drawing, both on `ubuntu-devbox`, the middle of three in
  turns. Old town: 4.0 and 4.0 s before, 2.6 and 2.6 now. Dusk City: 8.1 and 7.5, now 4.5 and 5.1. 12 islands: 8.9 and 8.7, now 5.0 and 5.6.

- **13:** Dusk City in Chromium on PopOS, 9 rounds in turns, each in a fresh worker: the map, the lists for the graphics card and the traffic
  together, the first time. Now 1,963 ms. With all 155 files of `map/` and `traffic/` 1,684, with the 20 hottest of the whole game 1,772, with 30
  1,696, **with 40 it is 1,656 (16% less), for 2,000 new lines**, and with 60 it is 1,650.
- **10:** it worked already. Eight players for 40 s, of one core of `ubuntu-devbox`: 7.2% all in the city by car, 5.0% half in the jungle, and 1.8%
  all in the jungle, far apart. A page gets 54 to 58 kbit/s in the jungle and 99 to 179 in the city.
- **7:** the longest picture of our script, a processor 6x slower, before and after the worker makes the land: a fast boat 114 to 28 ms, from above
  down to a street 89 to 49, put down in the middle of it 1,264 to 862.
- **7:** our script for one picture, screen of a phone and a processor 6x slower: 2.2 ms in the jungle and 6.5 in the city. A step in the city
  costs the same with a jungle in the world: 22 calls more in 1,384,548,487, once.
