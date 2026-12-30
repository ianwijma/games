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
| 10  | What is it called?                    | "The Money Wheel"                                         | A working title, as the other games had                                                   |
| 13  | Who swings it in "Stay on"?           | You take turns, and a computer player only without you    | Everybody wants to have it in their hand                                                  |
| 14  | What if somebody does not choose?     | They take the money                                       | That is never a loss                                                                      |
| 15  | What does the last round count?       | Three times                                               | It changes who wins in 31% of the evenings                                                |
| 16  | "Your wheel" with friends in a room   | Everybody has one of their own, at their own pace         | It stays a game for one, and nobody has to leave the room for it                          |
| 17  | What makes you come back to it?       | More evenings unlock more things: 6 at first, 14 in all   | The owner likes to collect. The first evening goes wrong about once in ten times          |
| 18  | "By hand" without a thumb             | A tap for a bar that runs, and a tap for how hard         | For a mouse and the keyboard. "One tap is one clear thing"                                |
| 19  | Can you skip what the others do?      | Yes, once none of you is on the wheel any more            | Then only computer players go on                                                          |

## For Crime or Die, after the standalone game

| #   | Question                      | Now                                                                                                          |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 11  | Where does it go in the code? | A round goes by `casino/board.ts`, and the panel is still `designer/betboard.tsx` and `designer/betshow.tsx` |
| 12  | Which way of playing goes in? | Not thought about yet. "Stay on" for real money needs prizes that are exactly fair                           |
