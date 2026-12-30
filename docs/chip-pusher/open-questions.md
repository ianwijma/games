# Chip pusher: open questions

Nobody builds on a proposal here before the owner confirms it. Confirmed answers
move to [decisions.md](decisions.md).

Design page: <https://artifact.wijma.cloud/page/okocurnv>. Grey table:
<https://artifact.wijma.cloud/page/zio1hpmp>. Sizes, towers and a quota to try:
<https://artifact.wijma.cloud/page/48onlk79>.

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
| 12  | How do you win the jackpot?      | It is the tower: push it over the front                                            | A tower comes after three cards, 40 chips in one push, or a full house (decisions 34 to 44).                                                     |
| 13  | Which chip do you drop next?     | The one you won first. What you win, you drop again                                | So the mix on the table stays the same, and chips can later count for a quota or be dropped again (9). A chosen chip would need a button for it. |
| 14  | How many chips are on the table? | About 500 at the start, up to 900 when you hold the button. Table size 1 (1)       | With all sizes that is in balance for who taps. The table of before had 720 of 24 mm. Nothing falls at the start until somebody drops a chip.    |
| 15  | When are there free chips (4)?   | After one second without chips, 20 ones. The jackpot starts over                   | On the design page. Right away was a trap: a fast finger took them by accident and lost the jackpot.                                             |
| 16  | What lights the lamps (22)?      | Chips you win: 12 for a lamp, on normal. One through the lit lane counts for three | Real machines mostly count the coins you put in, and hide it. The one that shows it best fills a ring of 60 lamps with what you push off.        |
| 17  | What comes on the way to a card? | Five chips at each of the five blue lamps                                          | The half moon takes about 300 chips to fill. Before it, five chips came in between as well: this keeps that, and you see it coming.              |
| 25  | How hard are easy and hard (21)? | A card falls every 140 and every 870 chips. On normal, every 370                   | Easy is what the owner found way too easy. Held down, the button drops about five chips a second.                                                |
| 18  | How fast is the slot?            | There and back in 4.5 seconds                                                      | The shelf takes four. With the same time they would always meet in the same place.                                                               |
| 26  | What do the first two cards do?  | They light a lamp each on the front. The third brings the tower                    | Without towers every card gave the jackpot. Now one card alone gives nothing, only the way to the tower.                                         |
| 27  | How does a new game begin (43)?  | Easy: a tower at once. Normal: one card away from it. Hard: nothing yet            | The owner thought of how hard it is. The lobby can set it apart as well.                                                                         |
| 28  | What is in the present (37)?     | 20 chips, a chip of 500, all stops back, a rubber duck, or an old sock             | A surprise, and two of the five are only funny.                                                                                                  |
| 29  | How high is the quota (39)?      | 10,000 points in round 1, and twice as many in every next round                    | A guess from six test games: some end in round 1 or 2, some still go on in round 4 after five minutes. It needs people who play.                 |
| 30  | What is on in a quota game?      | Everything, as in the endless game: cards, towers, stops                           | One machine to learn. A tower is the biggest push there is, so it decides a round.                                                               |
| 31  | What does your best count for?   | One best for every quota game, whatever the settings                               | Simple. But everybody can choose easy now (46), and then a best on hard says less. One for each level is possible.                               |
| 32  | What is on the wheel (49)?       | 10, 20, 20 and 40 chips, the side flaps, all stops back, a gold token, a tower     | Half of it is chips. The chips fall on the table, as those of a present do.                                                                      |
| 33  | When comes the first gift card?  | One lies on every new table                                                        | With one in six alone, no wheel turned in 700 chips. It counts for no tower and no full house.                                                   |
| 34  | When comes a new gold token?     | With the next card, when there is none left                                        | One moment to look forward to, and not a second thing that counts.                                                                               |
| 35  | How long do the flaps close?     | 20 seconds. Lamps at both sides count down                                         | About five pushes of the shelf. They push what hangs over the side to the front, and that is yours.                                              |

## To be confirmed

| #   | Question                                               | Proposal                                                                                                                                       | Why                                                                                                              |
| --- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 4   | What happens in the small first version without chips? | 20 free chips at once, no waiting                                                                                                              | Decision 3 moves the free chips to later, but without them a player who runs out is stuck.                       |
| 11  | What are the weapons on the table in Crime or Die?     | Chips and cards with a picture                                                                                                                 | A chip with a grenade on it needs no new shape in the engine. Small crates are possible too since 2026-12-29.    |
