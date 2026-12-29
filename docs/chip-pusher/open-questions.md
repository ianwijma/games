# Chip pusher: open questions

Nobody builds on a proposal here before the owner confirms it. Confirmed answers
move to [decisions.md](decisions.md).

Design page: <https://artifact.wijma.cloud/page/okocurnv>. Grey table:
<https://artifact.wijma.cloud/page/zio1hpmp>.

## Open

| #   | Question                                                              |
| --- | --------------------------------------------------------------------- |
| 1   | How many chips feel right? The owner wants many more than the design. |
| 2   | The name of the game. In the beta it is "Coin pusher".                |

## Built like this for now

The first version had to pick something. None of it is decided: it is easy to change, and the
owner says so after playing.

| #   | Question                         | In the first version                                                               | Why                                                                                                                                              |
| --- | -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 12  | How do you win the jackpot?      | Push any card over the front                                                       | The poker hand comes later (10), and without it nothing would win what falls at the side.                                                        |
| 13  | Which chip do you drop next?     | The one you won first. What you win, you drop again                                | So the mix on the table stays the same, and chips can later count for a quota or be dropped again (9). A chosen chip would need a button for it. |
| 14  | How many chips are on the table? | About 640 at the start, 450 to 850 in play. Table size 1, chips of 24 mm (1, 5)    | How many it holds depends on how fast you drop. A fuller start gives chips to whoever does nothing.                                              |
| 15  | When are there free chips (4)?   | After one second without chips, 20 ones. The jackpot starts over                   | On the design page. Right away was a trap: a fast finger took them by accident and lost the jackpot.                                             |
| 16  | What lights the lamps (22)?      | Chips you win: 12 for a lamp, on normal. One through the lit lane counts for three | Real machines mostly count the coins you put in, and hide it. The one that shows it best fills a ring of 60 lamps with what you push off.        |
| 17  | What comes on the way to a card? | Five chips at each of the five blue lamps                                          | The half moon takes about 300 chips to fill. Before it, five chips came in between as well: this keeps that, and you see it coming.              |
| 26  | How does the stop work (24)?     | Three times, three seconds each. Every blue lamp and every card gives one back     | The shelf takes four seconds for there and back. In test games it costs no chips and gives none: the table gets fuller.                          |
| 25  | How hard are easy and hard (21)? | A card falls every 140 and every 870 chips. On normal, every 370                   | Easy is what the owner found way too easy. Held down, the button drops about five chips a second.                                                |
| 18  | How fast is the slot?            | There and back in 4.5 seconds                                                      | The shelf takes four. With the same time they would always meet in the same place.                                                               |

## Parts that real machines have

From the research of 2026-12-29 (<https://artifact.wijma.cloud/page/htmpl0ta>, with a source for
every line). None of these is decided. Each would be a part with its own switch. Number 19, a
button that stops the shelf, is built.

| #   | Part           | What it does                                                        | Needs                                  |
| --- | -------------- | ------------------------------------------------------------------- | -------------------------------------- |
| 20  | Card set       | Collect a set of cards for a big prize. One is rare, and it says so | A rule, a place that shows your set    |
| 21  | Fortune wheel  | A gift card over the front spins a wheel with prizes                | A wheel, a rule, odds that you can see |
| 22  | Side flaps     | A bonus closes the gaps at the sides for a while: nothing is lost   | A wall that moves, a lamp with a timer |
| 23  | Jackpot token  | One special chip on the table. Only that one wins the jackpot       | A prize of its own, a rule (12)        |
| 24  | Tower of chips | Built at the side, then pushed on the table                         | The engine has towers. A place for it  |

## To be confirmed

| #   | Question                                                 | Proposal                          | Why                                                                                                                                                                              |
| --- | -------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | What happens in the small first version without chips?   | 20 free chips at once, no waiting | Decision 3 moves the free chips to later, but without them a player who runs out is stuck.                                                                                       |
| 9   | Does the standalone game have a goal?                    | Rounds with a quota, few chips    | The owner's idea. Won chips: bank them for the quota, or drop them again. No chips and no quota is the end of the run, which also answers question 4.                            |
| 10  | What is a combo?                                         | The poker hand multiplies         | Five cards over the edge make a hand, and it multiplies what you bank. RACCOIN (Steam, 2026) already has a quota and combos for dropping fast, so ours needs its own idea.       |
| 11  | What are the weapons on the table in Crime or Die?       | Chips and cards with a picture    | A chip with a grenade on it needs no new shape in the engine.                                                                                                                    |
| 5   | Are chips as big as real ones (39 mm) next to the cards? | In between: about 30 mm           | The pictures use 24 mm. Real chips are bigger and fall slower to the eye. Fewer fit on the table.                                                                                |
| 6   | How fast should a tower go over the edge?                | Decide on the grey table          | At three chips a second a tower of 120 needs 54 seconds to more than 2 minutes in our engine, and 30 to 86 seconds in Box3D. Where that difference comes from is not known yet.  |
| 7   | How is a tower stacked?                                  | Crooked stacks                    | Stacked as if by hand, you see separate chips. Neat stacks look like solid rolls, bricks fall as one block, stairs break apart at the edge. The owner plays with all four first. |
