# Baccarat

Closest to 9 wins, and only the last digit counts. What people love about it is one moment: bending a
card open, pip by pip. A game of its own first, and later the baccarat tables in Crime or Die.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part will be in `packages/cards/src/baccarat`, and the game in `games/baccarat`. Neither is there yet.

## Where it stands

| Step               | State                                                 |
| ------------------ | ----------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/dh2il1j2)    |
| 2. Grey table      | [To play](https://artifact.wijma.cloud/page/yjt6jjej) |
| 3. Standalone game | After the owner has played the grey table             |
| 4. Crime or Die    | After the owner is happy with the standalone game     |

The pages and the scripts for the numbers are not in the repo: `/home/ian/.t3/userdata/baccarat/`.

## Three ways to play, in the grey table

Baccarat as casinos play it is too thin for a game: you choose once, and both sides are as good as each other.

| Way           | What you do                                                                                                      | Choices in a round | Does it matter?                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------- |
| The squeeze   | Pick a side and bend its cards open. Your bet is worth more or less all the time: take that, or put more on it   | Up to 4            | For your risk, not for your chance                      |
| Hold the bank | No house. One is the bank, the others bet against it. The bank wins and doubles: go on, or take it?              | 2 or 3             | Mostly for your risk. The third card is one now and then |
| Nine cards    | Everybody gets the same nine cards, one by one, and lays them in their own square. Six lines against one bank    | 9                  | Yes: 2.9 lines won, against 2.2 anywhere                |

## Bending a card

- **It rolls over a stick** that lies across the way of your finger, from any edge or corner.
- **Every edge tells something.** The short one: no pip is an ace, one is a 2 or 3, two is 4 to 10. The long one: none
  is 1 to 3, two is 4 or 5, three is 6 to 8, four is 9 or 10. A line is a picture.
- **The middle never shows before it falls open.** Else somebody sees that it is a 6, takes the money that an 8 is
  worth, and leaves. Mind the eye: it looks from your side, so it sees a bit under the bend. The first try leaked
  2 mm of a pip like that.
- **It gets heavy just before it opens.** Opening by accident is what goes wrong with this on phones.
- **Tapping works too:** the short edge, the long edge, open.
- **With friends a card can come in parts:** first "three sides", and which one it is only when it opens. The edges of
  a 6, a 7 and an 8 are the same, so a page cannot tell what it does not know.

## Numbers

For a shoe that never gets empty, worked out over every way the cards can come.

| Third card                   | Player | Bank  | Draw | A fair draw pays | With 1 to 1 the Player has |
| ---------------------------- | ------ | ----- | ---- | ---------------- | -------------------------- |
| The table of the casinos     | 44.6%  | 45.8% | 9.5% | 9.5 to 1         | -1.23%                     |
| Five or less, for both sides | 45.3%  | 45.3% | 9.4% | 9.6 to 1         | 0.00%                      |

- **The casino's table can be fair as well:** a Player who wins with a 5 gets 3 to 2, and a Bank who wins with a 4 of
  three cards gets the bet back. Then both are fair to within 0.01%.
- **The prices halfway are fair.** Six ways to use them, 150,000 rounds each, gave back 0.996 to 1.003 of a dollar,
  give or take 0.002 to 0.007.
- **The last card can still make either side win** in 54% of the rounds.

| Nine cards: you see     | Lines won, of 6 | All six |
| ----------------------- | --------------- | ------- |
| Nothing, or lay it anywhere | 2.2         | 7%      |
| The edges of the card   | 2.9             | 13%     |
| The whole card          | 3.0             | 15%     |

So looking at an edge is enough to think with, and there is something left to hope for.
