# Chip pusher: open questions

Nobody builds on a proposal here before the owner confirms it. Confirmed answers
move to [decisions.md](decisions.md).

Design page: <https://artifact.wijma.cloud/page/okocurnv>. Grey table:
<https://artifact.wijma.cloud/page/zio1hpmp>.

## Open

| #   | Question                                                              |
| --- | --------------------------------------------------------------------- |
| 1   | How many chips feel right? The owner wants many more than the design. |
| 2   | The name of the game.                                                 |

## To be confirmed

| #   | Question                                                 | Proposal                          | Why                                                                                                                                                                                 |
| --- | -------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | What happens in the small first version without chips?   | 20 free chips at once, no waiting | Decision 3 moves the free chips to later, but without them a player who runs out is stuck.                                                                                          |
| 9   | Does the standalone game have a goal?                    | Rounds with a quota, few chips    | The owner's idea. Won chips: bank them for the quota, or drop them again. No chips and no quota is the end of the run, which also answers question 4.                               |
| 10  | What is a combo?                                         | The poker hand multiplies         | Five cards over the edge make a hand, and it multiplies what you bank. RACCOIN (Steam, 2026) already has a quota and combos for dropping fast, so ours needs its own idea.          |
| 11  | What are the weapons on the table in Crime or Die?       | Chips and cards with a picture    | A chip with a grenade on it needs no new shape in the engine.                                                                                                                       |
| 5   | Are chips as big as real ones (39 mm) next to the cards? | In between: about 30 mm           | The pictures use 24 mm. Real chips are bigger and fall slower to the eye. Fewer fit on the table.                                                                                   |
| 6   | How fast should a tower go over the edge?                | Decide on the grey table          | At three chips a second a tower of 120 needs 54 seconds to more than 2 minutes in our engine, and 30 to 86 seconds in Box3D. Where that difference comes from is not known yet.     |
| 7   | How is a tower stacked?                                  | Crooked stacks                    | Stacked as if by hand, you see separate chips. Neat stacks look like solid rolls, bricks fall as one block, stairs break apart at the edge. The owner plays with all four first.    |
