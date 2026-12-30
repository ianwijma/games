# The money wheel: open questions

Nobody builds on a proposal here before the owner confirms it. Confirmed answers move to
[decisions.md](decisions.md). Questions 1 to 4 (which way, the look, with whom, the feel) are rows 8 to 11 there.

## Built like this for now

Easy to change. The owner judges it while playing.

| #   | Question                              | Now                                                       | Why                                                                                       |
| --- | ------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 5   | How long does a swing take?           | 9 to 12 seconds                                           | A real heavy wheel can take 20 after a hard swing. Ours is braked more while it goes fast |
| 6   | Does a swing that is too soft count?  | No: at least one whole turn                               | Real casinos ask for three                                                                |
| 7   | When does the page say where it ends? | When a peg is pushed back, not when the wheel hangs still | Everybody sees it then, and it saves up to three seconds of waiting                       |
| 8   | May a hand stop it on its way?        | No                                                        | Then your hand would decide after all                                                     |
| 9   | Red at the first swing                | Does not count, you swing again                           | 1 in 12 rounds was over before anybody had something to lose                              |
| 10  | What is it called?                    | "The money wheel"                                         | A working title, as the other games had                                                   |

## For Crime or Die, after the standalone game

| #   | Question                      | Now                                                                                                          |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 11  | Where does it go in the code? | A round goes by `casino/board.ts`, and the panel is still `designer/betboard.tsx` and `designer/betshow.tsx` |
| 12  | Which way of playing goes in? | Not thought about yet. "Stay on" for real money needs prizes that are exactly fair                           |
