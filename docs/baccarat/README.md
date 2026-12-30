# Baccarat

Closest to 9 wins, and only the last digit counts. What people love about it is one moment: bending a
card open, pip by pip. A game of its own, and later the baccarat tables in Crime or Die.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).

| Step               | State                                                |
| ------------------ | ---------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/dh2il1j2)   |
| 2. Grey table      | [Played](https://artifact.wijma.cloud/page/yjt6jjej) |
| 3. Standalone game | Built, a beta                                        |
| 4. Crime or Die    | Next                                                 |

## Three ways to play

Baccarat as casinos play it is too thin for a game: you choose once, and both sides are as good as each other.

| Way           | What you do                                                                                                    | Does it matter?                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Nine cards    | Everybody gets the same nine cards, one by one, and lays them in their own square. Six lines against one bank  | Yes: 2.9 lines won, against 2.2 anywhere                      |
| Hold the bank | No house. One is the bank, the others bet against it. The bank wins and doubles: go on, or take it?            | Mostly for your risk. The third card is a choice now and then |
| The squeeze   | Pick a side and bend its cards open. Your bet is worth more or less all the time: take that, or put more on it | For your risk, not for your chance                            |

1 to 20 play, and computer players fill the table up when you want that. The lobby has the way to play,
when the evening is over, the money, the computer players and how long friends wait.

## Where everything is

| Place                                        | What                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/cards/src/baccarat/`               | Shared, `@games/cards/baccarat`: counting, chances and prices, the bend, the big card in your hand, how cards and chips move over the table |
| `games/baccarat/src/{nines,bank,squeeze}.ts` | The rules of each way to play. `state.ts` has what they share, `game.ts` puts them together                                                 |
| `games/baccarat/src/lay.ts`                  | What lies where, out of a view and nothing else                                                                                             |
| `games/baccarat/src/play.ts`                 | One evening on one page. **The page only believes its `hud`:** a view is there before the cards have moved                                  |
| `games/baccarat/src/school.ts`               | The lessons: a real round with chosen cards, and words                                                                                      |
| `games/baccarat/src/counting.ts`             | Three questions before the first lesson: what is a card worth, and why only the last digit?                                                 |

## Bending a card

- **It rolls over a stick** that lies across the way of your finger, from any edge or corner.
- **Every edge tells something.** The short one: no pip is an ace, one is a 2 or 3, two is 4 to 10. The long one: none
  is 1 to 3, two is 4 or 5, three is 6 to 8, four is 9 or 10. A line is a picture.
- **The middle never shows before it falls open.** Else somebody sees that it is a 6, takes the money that an 8 is
  worth, and leaves. Mind the eye: it looks from your side, so it sees a bit under the bend. The first try leaked
  2 mm of a pip like that. `bend.test.ts` looks for it.
- **A page is only told what an edge tells.** The edges of a 6, a 7 and an 8 are the same, so it gets "three pips", and
  which one it is when the card opens.
- **It gets heavy just before it opens.** Opening by accident is what goes wrong with this on phones.
- **Tapping works too:** the short edge, the long edge, open.
- **Cards that lie over each other are not equally high.** They were, and they flickered.

## Numbers

For a shoe that never gets empty, worked out over every way the cards can come.

| Third card                   | Player | Bank  | Draw | A fair draw pays | With 1 to 1 the Player has |
| ---------------------------- | ------ | ----- | ---- | ---------------- | -------------------------- |
| The table of the casinos     | 44.6%  | 45.8% | 9.5% | 9.5 to 1         | -1.23%                     |
| Five or less, for both sides | 45.3%  | 45.3% | 9.4% | 9.6 to 1         | 0.00%                      |

- **The prices halfway are fair.** Six ways to use them, 150,000 rounds each, gave back 0.996 to 1.003 of a dollar,
  give or take 0.002 to 0.007.
- **The last card can still make either side win** in 54% of the rounds.
- **Hold the bank:** with 4 or less one more card is nearly always better, and with 6 or 7 it is nearly always worse.
  Not always for the bank, because that one has seen their third card. The buttons say how often each wins.

| Nine cards: you see         | Lines won, of 6 | All six |
| --------------------------- | --------------- | ------- |
| Nothing, or lay it anywhere | 2.2             | 7%      |
| The edges of the card       | 2.9             | 13%     |
| The whole card              | 3.0             | 15%     |

The pages and the scripts for the numbers are not in the repo: `/home/ian/.t3/userdata/baccarat/`.
