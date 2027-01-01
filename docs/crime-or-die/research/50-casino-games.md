# 50. Casino games you can play

Study for the game, 2026-12-26. For rows 71 and 215 (the old L5) of [feedback.md](../feedback.md). It goes on where
[39](39-arcades-casinos-clubs.md) and [41](41-casino-floors.md) stopped: sizes, house edges per table and floor plans
are there. Play money only. Nothing here ever touches real money.

## In short

1. **Build six games, in this order:** slot machines, blackjack, roulette, a tin race, dice, and fast poker.
2. **Roulette, the race, the money wheel, sic bo and baccarat are one screen:** everybody bets, the clock runs out, one
   result. Build that screen once, and nearly every table that stands there now works.
3. **Friends play against the house, not against each other.** Everybody chooses at the same moment. No waiting.
4. **A round takes 15 to 30 seconds.** Slowness is the complaint we read most about casinos in other games.
5. **Every casino has a purse for the day.** You win out of it, you lose into it. Empty is empty. So a casino can never
   be an endless source of money, whatever trick somebody finds.
6. **Playing honestly loses slowly. Cheating wins, until they notice.** That is how gambling earns money in a game about
   crime. A friend behind the dealer who sees the hidden card turns -1% into +9% for you.
7. **Caught means thrown out**, through the door, as a ragdoll. Other clothes get you back in.
8. **The owner's device draws every result, and saves before it shows one.** Then a reload undoes no loss.
9. **Leave out for now:** keno, video poker, three card poker, full craps, full Hold'em, coin pushers.

**Marks.** V = read on the page itself, through a tool that sums it up. S = only seen in a search summary, check it
first. M = calculated by me, or read in our code or documents. I = my own idea or estimate. The code after V or S is the
source in the [list](#sources). All plans, names, limits and times for our game are I, unless marked.

## 1. What stands there now (M)

| Thing                    | Places now                  | Where                                    | Game it gets   |
| ------------------------ | --------------------------- | ---------------------------------------- | -------------- |
| `bandit`, `slot`         | 1 stool                     | Everywhere, 6 to 190 in one casino       | Slot machine   |
| `slotring`               | 6 stools                    | Slot hall, casino, grand                 | Slot machine   |
| `taxman`                 | none drawn                  | Rare: The Fruit Cellar, Golden Handcuff  | Slot machine   |
| `blackjack`              | 5 stools                    | All levels                               | Blackjack      |
| `roulette`               | 4 stools                    | All levels                               | Bet board      |
| `robotroulette`          | 8 stools                    | Slot hall                                | Bet board      |
| `moneywheel`             | standing                    | Slot in the Dark, Rigged Moon, grand     | Bet board      |
| `sicbo`                  | standing                    | Slot hall, casino, grand                 | Bet board      |
| `baccarat`               | 5 stools                    | The salon of a grand casino              | Bet board      |
| `craps`                  | standing                    | Casino, grand                            | Dice           |
| `poker`                  | 7 stools                    | Back room, Mattress Money, casino, grand | Fast poker     |
| `horserace` (six horses) | 6 stools                    | Only in two seaside arcades              | Bet board      |
| `pusher`, `roundpusher`  | 1 or more                   | Arcades                                  | Not this study |
| Chips in the shop list   | "Chips, for later" for $50  | The cage                                 | Goes away      |
| Dealers and guests       | They stand and sit, no game | `Tables` in `shops/casino.ts`            | See part 9     |

- **A back room needs only slots, blackjack, roulette and poker.** With the bet board and dice, every table works.
- Slot machines are most of what you see. So they come first, however simple they are.

## 2. The rules, game by game

### How they compare

House edge = the part of a bet that the house keeps on average, with the best play. The speed is from a real floor.

| Game                | House edge                               | Rounds an hour, real   | People at one table | You play against | A round for us (I) |
| ------------------- | ---------------------------------------- | ---------------------- | ------------------- | ---------------- | ------------------ |
| Blackjack           | 0.43% to about 2% (V R1)                 | 209 alone, 52 with 7   | 5 to 7              | House, together  | 25 s               |
| Roulette, one zero  | 2.70% (V R2)                             | 112 alone, 35 with 6   | 6 to 8 colours (V)  | House, together  | 20 s               |
| Baccarat            | 1.06%, 1.24%, tie 14.36% (V R3)          | 72 (V R10)             | 12 to 14, big (V)   | House, together  | 15 s               |
| Craps               | Pass 1.41%, any seven 16.67% (V R4)      | 249 throws, 102 for 11 | 11 and more (V R11) | House, together  | 25 s               |
| Sic bo              | 2.78%, up to 47% on bad bets (V R5)      | 45 (V R10)             | 8 and more (I)      | House, together  | 15 s               |
| Big six wheel       | 11.11% to 24.07% (V R6)                  | 10 (V R10)             | Whoever stands near | House, together  | 15 s               |
| Three card poker    | 3.37%, side bet 7.28% (V R7)             | not found              | 6 (39)              | House, together  | 20 s               |
| Hold'em, players    | None. The house may take a fee           | 30 live, 60 to 100 web | 2 to 10 (V R14)     | Each other       | 40 s               |
| Slot machine        | 2% to 15% (V R10)                        | Up to 1,440 by law (V) | 1                   | House, alone     | 4 s                |
| Video poker         | 0.46% with the best table (V R8)         | not found              | 1                   | House, alone     | 10 s               |
| Horse race machine  | 10% to 20% (V R12)                       | 40 (V R12)             | 10 (V R12)          | House, together  | 30 s               |
| Keno                | Live 25% to 29% (V R10), video 5% to 16% | not found              | 1, or a room        | House            | -                  |
| Coin pusher         | Coins that fall in the side gaps (V R15) | -                      | 1 to 12 (39)        | The heap         | -                  |
| Liar's dice (extra) | None. Players only (V R17)               | -                      | 2 and more (V)      | Each other       | 45 s               |

- Speeds of blackjack, roulette and craps: V R11. The 1,440 follows from the British rule for slots on the web: at least
  2.5 s per spin (V M3).
- **A full real table is four times as slow as a table with one player.** That is the waiting we have to remove.

### Blackjack

- **Cards:** 2 to 9 count as they are, picture cards 10, an ace 1 or 11. Closest to 21 wins, over 21 loses.
- **Round** (V R1): everybody bets. Two cards each. One card of the dealer is open. The players act first, from the
  dealer's left. The dealer draws up to 16 and stands on 17.
- **Your choices** (V R1): stand, hit, double (twice the bet, one more card), split a pair, give up half your bet.
- **Pays:** 1 to 1. An ace with a ten pays 3 to 2. The meaner 6 to 5 costs you 1.39% more (V R1).
- **Insurance** pays 2 to 1 (V R1). Leave it out: one more question for beginners.

| Our rules (M, exact sums with endless cards) | House edge |
| -------------------------------------------- | ---------- |
| Hit, stand, double, split                    | 0.57%      |
| **Hit, stand, double**                       | **1.09%**  |
| Hit and stand only                           | 2.42%      |
| As the second, and an ace with a ten 6 to 5  | 2.44%      |
| As the second, and you see the hidden card   | **-8.70%** |

The first line is the same 0.57% as another source has (V C3), so the sums are right.

- **With friends:** the dealer is the common enemy. When they bust, the whole table wins and shouts.
- **For us:** the second line. Three buttons. Split can come later: players of a similar game miss it (V G13).

### Roulette

| Bet                                    | Pays    | Chance, one zero (V R2) |
| -------------------------------------- | ------- | ----------------------- |
| Red or black, odd or even, low or high | 1 to 1  | 48.65%                  |
| A dozen, or a column                   | 2 to 1  | 32.43%                  |
| Six numbers                            | 5 to 1  | 16.22%                  |
| Four numbers                           | 8 to 1  | 10.81%                  |
| Three numbers                          | 11 to 1 | 8.11%                   |
| Two numbers                            | 17 to 1 | 5.41%                   |
| One number                             | 35 to 1 | 2.70%                   |

- **Round:** bets, the ball rolls, "no more bets", a number, pay. Every bet has the same edge of 2.70%. With two zeros
  5.26% (V R2).
- **With friends:** one ball for everybody. You see where the others put their money.
- **For us:** one zero. Only the first two rows and the last one. Splits and corners need a very exact finger.

### Baccarat

- **Cards:** ace 1, 2 to 9 as they are, the rest 0. Only the last digit counts. Closest to 9 wins (V R3).
- **Round** (V R3): bet on Player, Banker or Tie. Two cards each. With 8 or 9 it stops at once. The Player side draws on 0
  to 5. When it stood, the Banker also draws on 0 to 5. When it drew, its third card decides. The Banker with 0 to 2
  always draws. With 3: not on an 8. With 4: on 2 to 7. With 5: on 4 to 7. With 6: on 6 or 7. With 7: never.
- **Pays:** Player 1 to 1, Banker 19 to 20, tie 8 to 1 (V R3).
- **Fun:** you choose nothing after your bet. Good for a chic salon, dull as a first game. Three fields on the bet board.

### Craps

- **Round** (V R4): one player throws two dice. First throw: 7 or 11 wins for "pass", 2, 3 or 12 loses. Any other number
  is the point. Then they throw until the point comes again (win) or a 7 (lose).
- **Bets** (V R4): pass 1 to 1. Don't pass is the other way round, and 12 is a draw. Field: one throw, wins on 2, 3, 4, 9,
  10, 11 and 12 (edge 2.78% when one of the ends pays triple). And come, place, odds and hardway bets.
- **How long:** 3.38 throws on average for a pass bet. One player throws about 8.5 times before losing the dice (V R16).
  A third is over after one throw, 82% within 5 and 96% within 10 (M).
- **Beginners stay away:** the table looks full and there is much jargon. Regulars use only two or three bets, and it is
  called the most social game of the floor (V R18).
- **For us:** two dice and three bets. We call it "Dice". You swipe to throw.

### Sic bo

| Bet             | Pays              | Chance (V R5) | Edge (V R5)     |
| --------------- | ----------------- | ------------- | --------------- |
| Small (4 to 10) | 1 to 1, no triple | 48.61%        | 2.78%           |
| Big (11 to 17)  | 1 to 1, no triple | 48.61%        | 2.78%           |
| One number      | 1, 2 or 3 to 1    | 42.13%        | 7.87%           |
| Any triple      | 30 to 1           | 2.78%         | 13.89%          |
| An exact triple | 180 to 1          | 0.46%         | 16.20%          |
| An exact total  | 6 to 60 to 1      | 1.4% to 12.5% | 9.72% to 18.98% |

Three dice under a dome, one throw, done. **For us:** the first four rows, so nine fields on the bet board.

### Big six, the money wheel

- 54 stops. The common sign has 24 stops and pays 1 to 1, the rarest has 1 stop and pays 40 to 1 (V R6).
- It is the worst bet of a real floor: 11% to 24%. An Australian version keeps 7.69% on every bet (V R6).
- **For us:** 50 stops in five colours: 24, 12, 8, 4 and 2 stops. They pay 1, 3, 5, 11 and 23 to 1. The house keeps
  exactly 4% on each (M). No bad bets, so nobody has to know anything. The best table for a first evening.

### Three card poker

- Bet an ante. Three cards each. Fold, or put in the same again. The dealer needs a queen or better to play (V R7).
- A straight beats a flush here. Best play: go on with queen, 6, 4 or better (V R7).
- **Fun:** one choice per round. It can use the screen of blackjack later. Nothing of it stands in our casinos now.

### Texas Hold'em between players

- Two cards for you, five on the table: three, then one, then one. Four rounds of betting, starting left of the dealer.
  Two players pay blinds first. The best five of seven cards wins (V R13).
- A normal online table plays 60 to 100 hands an hour, a real one about 30 (V R14).
- A fast form exists: four seats, eight blinds each, and one choice before the table cards: all-in or fold (V G17).
- **Fun:** the only game here where you beat your friends. The price: long waits, side pots, and secret cards.

### Slot machines

- Pay, pull, look. Nothing to decide. British rules for the web are a good guide for honest design (V M3):
  at least 2.5 s per spin, no automatic play, **no party when you win less than you bet**, and always show what you have
  lost or won in total.
- **Fun:** speed, sound, and the sign with the big prize. Alone it is thin. In CloverPit it works because a debt has to
  be paid before a deadline, and because items let you bend the machine (V G15). We have both: a quota, and crime.

### Video poker

- Five cards, keep what you like, draw the rest once. Pays from a pair of jacks up (V R8).
- The best table pays 1, 2, 3, 4, 6, 9, 25, 50 and 800. It gives back 99.54%, but only with perfect play (V R8).
- **Fun:** real choices, for one player. A good third machine, in the bar tops. Not in the first six.

### Horse racing machine

- Tin horses on a track under glass, five of them, ten players. You pick the first two in any order. A race about every
  90 s. Pays 2 to 200, and the odds are new for every race (V R12).
- The house keeps 10% to 20% (V R12), more than nearly anything else. People love it all the same: they
  "yell at the horses" together (V R12).
- **Fun:** everybody looks at the same thing for ten seconds. This is the best game here for a group.

### Keno and coin pushers

- **Keno:** 80 numbers, 20 are drawn, you pick some (V R9). It is a wait with a list of numbers. Leave it out.
- **Coin pusher:** coins push coins, and the house lives from the gaps at the sides (V R15). Planned for the arcades in
  39. It needs real physics on every device. Leave it to the arcades.

### An extra: liar's dice

- Everybody has five dice under a cup. You say "six fours, over all cups". The next one goes higher, or calls you a liar.
  Whoever is wrong loses a die. Ones are often wild (V R17).
- It is an old folk game, nobody owns it. A video game built on lying at a bar table sold very well: 88% good out of
  15,500 English reviews, at tables of four (V G14).
- **For us:** the best later game for a back room. It is pure lying, needs no cards, and fits a phone.

## 3. How other games did it

| Game                     | How you sit down, what you see                                                      | Tables and limits                                                                                                          | Praise and complaints                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| GTA Online               | You walk to it, no menu. Over your shoulder; from above for roulette (V G2)         | Blackjack 10 to 5,000, high tables 1,000 to 50,000. Roulette at most ten bets. 30 s to decide at poker (V G1)              | Looks good, calm. But slower than an online casino, cards hard to read, no poker between players (V G2)                |
| Red Dead Redemption 2    | You buy in at a table in a saloon. Poker, blackjack, dominoes                       | Poker $2.50 to $5 (S G5)                                                                                                   | "Playing for peanuts". The same slow animations, no way to skip them. "Maybe 10" hands an hour, says one player (V G6) |
| Red Dead Online          | Poker with strangers or a private table. New ones start with the next hand (V G7)   | $25 as standard; private tables choose (V G7). Six seats (S G7)                                                            | Same poker as alone. No time limits found                                                                              |
| Red Dead Redemption 1    | With a special suit you can cheat when you deal: hold a needle in the middle (V G8) | -                                                                                                                          | Caught means a duel, and your buy-in is gone (V G8)                                                                    |
| Fallout: New Vegas       | Chips at a cage                                                                     | **Every casino stops you at a total win**, 2,500 to 15,000. You may still go in (V G9). After a load you wait 1 min (S G9) | Gifts on the way to the limit. Being banned everywhere is an achievement (S G9). Your Luck skill bends the odds (V G9) |
| Yakuza Kiwami            | Chips and wooden tags, for prizes                                                   | The limit of your table grows when you win: 1,000, 3,000, 5,000, 10,000. A loss lowers it (V G10)                          | **Cheat items:** one makes the dealer bust in five hands. Players save and load round them (V G10)                     |
| Stardew Valley           | A hidden room. Two card tables: one for 100, one for 1,000 (V G11)                  | Coins you buy but can never sell. You spend them on prizes (S G11)                                                         | Slots there pay back about 5.9 times the bet (M, from numbers in S G11). Fine: it never becomes money                  |
| Watch Dogs               | Poker in four levels. Your gadgets show how nervous the others are (V G12)          | -                                                                                                                          | Hacking the camera to see cards fits the story, and is praised (V G12)                                                 |
| Gamble With Your Friends | **Our closest cousin.** 1 to 6 friends, one account, one debt, 17 games (V G13)     | 5 minutes a day to reach a quota (V G13)                                                                                   | 91% good of 35,400. Praise: shared money, blame, chaos. Complaints: the day is short, big wins raise the quota (V G13) |
| CloverPit                | One slot machine and a debt that grows (V G15)                                      | -                                                                                                                          | Bending the machine is the fun. "Too good" at what it mocks (V G15)                                                    |
| Balatro on a phone       | Cards you drag. A small buzz with each tap (V G16)                                  | -                                                                                                                          | No portrait: "a bummer" (V G16). Text too small, say iPhone players (S G16)                                            |
| Party games on phones    | Everybody has their own screen                                                      | -                                                                                                                          | All at once beats taking turns: with 8 players and a minute each, you wait 7 minutes (V G18)                           |

**What we take from it**

1. **Walk up, sit, bet: no menu, no chips to buy.** You bet the cash in your bag.
2. **Fast.** Every animation stops with a tap. RDR2 is the warning.
3. **One hand should be worth one stolen car**, or it is peanuts.
4. **A total win per casino**, as in New Vegas. It is the strongest limit we found, and it became a goal for players.
5. **Shared risk is the joke.** Our team has one wallet and a quota already.
6. **Cheating is the best part** of three of these games.
7. **Do not raise the quota after a big win.** Players of the closest game complain about that. Ours grows by a fixed
   step (M).

## 4. On a phone

### What the sources say

| Point               | Fact                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Size of a target    | At least 1 x 1 cm, more for the main button (V P4). In the corners about 12 mm, in the middle 7 mm is enough (V P5)             |
| Grip, study of 2013 | 49% of touches with one hand that also holds the phone, 36% cradled, 15% two hands (V P5). Three in four use one thumb          |
| Poker apps          | Went to portrait from 2019 on, for one hand. Ready-made bet sizes, or swipe up to bet more (V P2)                               |
| Live roulette       | Portrait and landscape. The grid fills the screen, the picture shrinks to a window you can move (V P1)                          |
| Time to bet there   | 10 s on the fast table, 17 s normal, 25 s with film (V P1). A whole round 25 to 48 s                                            |
| Roulette on 5 inch  | The whole table at once failed: targets of a few millimetres. What works: parts, big red and black buttons, repeat, undo (V P3) |

Our own rules in [design.md](../../design.md) are stricter and win: 360 px wide first, targets of 44 px, text 14 px or
more, cards 44 px wide or more, one brass button, nothing on hover (M).

### Which game fits one thumb in portrait (I)

| Game             | One thumb | Buttons at once  | Smallest target on 360 px | Verdict                          |
| ---------------- | --------- | ---------------- | ------------------------- | -------------------------------- |
| Slot machine     | Yes       | 1 and 3 bets     | 104 px                    | Perfect                          |
| Money wheel      | Yes       | 5                | 62 px                     | Perfect                          |
| Race             | Yes       | 6                | 336 x 44 px               | Perfect                          |
| Blackjack        | Yes       | 3                | 160 x 56 px               | Perfect                          |
| Dice             | Yes       | 3, and a swipe   | 104 px                    | Good                             |
| Sic bo           | Yes       | 9                | 104 x 52 px               | Good                             |
| Fast poker       | Yes       | 3                | 104 x 56 px               | Good. Two cards big at the thumb |
| Roulette         | Yes       | 37 and 9         | 56 x 44 px                | Works, with our own grid below   |
| Three card poker | Yes       | 2                | 160 x 56 px               | Good                             |
| Video poker      | Yes       | 5 cards and 1    | 62 px                     | Good                             |
| Keno             | No        | 80               | 33 px                     | Too small                        |
| Full craps       | No        | 30 and more      | under 44 px               | Too full                         |
| Full Hold'em     | Just      | 3 and a bet size | A slider                  | A lot of waiting                 |

### The frame that every game shares (I)

- **The top third is the city.** The camera comes down to your table and stays. You see the real table, your friends on
  their stools and the guests. A fight behind you is still visible.
- **The clock, your cash and the police lights stay.** The day goes on while you play.
- **The lower part is the panel**, on green felt with the pieces of `table.css`: cards, chips, a slip with the pay table.
- **Landscape:** the panel moves to the right half, the city stays on the left. **Desktop:** the same panel at the side.
  Keys: 1 to 4 for a chip, Enter for the main button, Esc to stand up.
- **A chip bar with four sizes.** Tap a chip once, then tap where it goes. No dragging needed.
- **Always there:** "Again" (the same bets), "Undo" (the last chip), and what you won or lost since you sat down.
- **Bets of friends** show as a small round token with their colour and first letter, on the field itself.

## 5. Several people at one table

### Three kinds of table (I)

| Kind          | Games                                         | Who chooses when                            | Waiting      |
| ------------- | --------------------------------------------- | ------------------------------------------- | ------------ |
| Own machine   | Slots, later video poker                      | You, whenever you like                      | None         |
| **Bet board** | Roulette, race, wheel, sic bo, baccarat, dice | Everybody at once, until the clock is empty | Same for all |
| Cards         | Blackjack, fast poker, later three card poker | Everybody at once, one step at a time       | 8 s at most  |

**Never one player after the other.** Even blackjack: each step, everybody taps, then the cards come in seat order.

### The clock of a table (I)

| Phase       | Bet board                    | Blackjack                     | What everybody sees                 |
| ----------- | ---------------------------- | ----------------------------- | ----------------------------------- |
| Open        | 10 s                         | 8 s                           | A bar that runs empty               |
| Early close | All seated players said "Go" | The same                      | The bar jumps to the end            |
| Last bets   | 0.5 s                        | 0.5 s                         | "No more bets"                      |
| Result      | 4 to 8 s                     | Steps of 8 s, then the dealer | The ball, the race, the cards       |
| Pay         | 2 s                          | 2 s                           | Chips slide, one line with +$ or -$ |

- **Bets that close at the same moment for everybody:** the owner's device counts the ticks. It takes bets for 0.5 s after
  the bar is empty, so a slow line is not a lost bet. Only **after that** it draws the result. Nobody can bet on something
  that is already known, however late their message is.
- **One player at the table:** no clock at all. The round starts when you tap the main button.
- **Somebody new** sits down any time, and is in from the next round.

### Somebody goes away

In one small poker game a player who is known to be away gets 5 s in place of 45, then checks if that is free, and folds
if not (V N3). In big online poker rooms a dropped line once meant "nothing more to pay". Players pulled the plug on
purpose, so that became some extra seconds and then a fold (S N5).

| What happens                            | For us (I)                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| The line drops, bets lie on the table   | The bets count. Wins go in the bag, as row 107 keeps it                                     |
| Their turn at blackjack                 | They stand at once. At fast poker they are out, without paying more                         |
| Nothing chosen before the bar is empty  | The same as above                                                                           |
| No bet for three rounds                 | They stand up, and a guest takes the seat                                                   |
| They leave the game                     | The bag is lost, as always (row 84). What lies on the table too                             |
| The owner drops, or their app is hidden | Everything stands still, as now. The clock of a table counts ticks of the game, so it waits |
| You are hit, or police come for you     | You fall off the stool. Bets that lie there still count                                     |

### Who shuffles, and is it fair

**What is true for us now** (M, architecture and code): the owner's device is the only one that decides. It has a seeded
generator whose state is one number. Every other page only sees what it is sent.

| Risk                                                     | Answer (I)                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A page says "I won $900"                                 | Pages may only say: seat, round number, field, amount. The owner's device checks cash, limit and phase, and pays                |
| A guest looks in the data for the hidden card            | Never send it. No shoe, no hidden card, no state of the generator to a page, also not in the message for who joins late         |
| Cards only you may see                                   | `near` is a message for one seat (M). It may get lost, so it always holds the whole hand                                        |
| Somebody works out the numbers from the seed of the city | That seed can be typed and shared. So draw a **secret number** once, when the casino is first used, and mix it in               |
| What others do in the city changes your cards            | Give every table its own generator. Ours is a few lines (`createRandom`), and its state is one number                           |
| The owner reloads after a bad result                     | **Save at "no more bets", before showing.** A copy goes out every 2.5 s anyway (M), and the ball can roll until it did          |
| The owner reloads in the middle of a blackjack hand      | They saw the next card. So after a load every open hand stands                                                                  |
| The owner reloads before the bets closed                 | They know what comes. So all tables are shut for 60 s after a load, as in New Vegas (S G9), and then draw a fresh secret number |
| The owner reads the memory of their own device           | They can. They can also give themselves cash. It is a game among friends: accept it                                             |

- **How the big ones prove it:** first send a hash of a secret, then take a number from the player, then draw from both,
  and show the secret afterwards. The order matters: whoever sees the other number first can pick a better secret (V N2).
- **For cards among friends** somebody built the same with a number from every player. It stops a rigged deck, but the
  host still knows all cards (V N1). Hiding them from the host too is possible and heavy: every player locks every card
  (V N4). **Advice:** build none of that. Spend the time on the rows above.
- **A warning from 1999:** a poker site took its shuffle from the clock of the server. With five known cards, the whole
  deck could be worked out (V C1). Ours comes from the browser's own good random numbers at the start (M).
- **Keep saves small** (M: a save is at most 48 KB). A shoe is a secret number and "how many cards are gone". Shuffle it
  again from that when needed. An empty table keeps nothing.

## 6. Money

### What a day earns

| What                                     | Pays                                         | Mark                           |
| ---------------------------------------- | -------------------------------------------- | ------------------------------ |
| Quota, day 1, one player, 15 minutes     | $5,000, so **$333 a minute**                 | M, README                      |
| Quota, day 10, one player, normal        | $14,000, so $933 a minute                    | M, README                      |
| A stolen car in the harbour              | $200, $500 or $1,200. Less when it is dented | M, `features/dealers/rules.ts` |
| The same at a chop shop                  | 70% of that                                  | M, `features/dealers/rules.ts` |
| Holding up a shop, a job (not all built) | $250 to $750, $500 to $1,000                 | M, README                      |

### The purse: one rule against every trick (I)

**Every casino has an amount of cash for the day. Wins come out of it. Losses go into it. Empty: the tables close.**

- The amount is on a sign above the cage: "In the house today: $2,500". When you win, everybody sees it shrink.
- **No trick can earn more than the purse.** That holds for a bug, a bot, a cheat we did not think of and pure luck.
- It makes a goal: "break the bank" of The Rigged Moon. Then the lights go out there, until tomorrow.
- It makes a joke: what you lose lies in the cage. You can come back for it, with a gun. Or a friend wins it back.

| Per day, for one player on day 1 | Back room  | Slot hall    | City casino   | Grand casino              |
| -------------------------------- | ---------- | ------------ | ------------- | ------------------------- |
| Purse, part of today's quota     | 10%        | 20%          | 50%           | 100%                      |
| Purse                            | $500       | $1,000       | $2,500        | $5,000                    |
| Four chips                       | 5 10 25 50 | 10 25 50 100 | 25 50 100 250 | 50 100 250 500            |
| Most on one simple bet           | $50        | $100         | $250          | $500, in the salon $1,000 |
| Most on one roulette number      | $5         | $10          | $25           | $50                       |
| A number then wins               | $175       | $350         | $875          | $1,750                    |
| Slot machine, three bets         | 1 5 10     | 1 5 20       | 5 25 50       | 10 50 100                 |
| Fast poker, first step           | $5         | $10          | $25           | $50                       |
| Who gets in                      | Everybody  | Everybody    | No drawn gun  | No drawn gun, and shoes   |
| With heat                        | Everybody  | Up to heat 1 | No heat       | No heat                   |

- **One simple bet is at most a tenth of the purse** (in the salon a fifth). A number takes only the smallest chip, on ten
  numbers at most.
- **The purse grows with the quota**, so also with more players and later days. The chips double when the quota of one
  player has doubled. In Free roam the purse is that of day 1.
- **All casinos of a city together** hold about 290% of a day's quota, with the numbers of 39 (3, 3, 2 and 1). You cannot
  empty them all in 15 minutes: they are far apart.
- **A round that wins more than is left?** The winners share what is there, by the size of their win. Then the house
  closes: you broke the bank. So the purse really is the end of it, also with eight friends on one number.

### Does it beat stealing cars? (M)

| What you do                                                     | Average              | How wild                                       |
| --------------------------------------------------------------- | -------------------- | ---------------------------------------------- |
| Blackjack in a city casino, $250 a hand, 10 minutes, 24 hands   | -$65                 | Two times in three between -$1,400 and +$1,300 |
| The same in a grand casino, $500 a hand                         | -$130                | Twice as wild                                  |
| The same with the hidden card, $250 a hand                      | **+$520**            | As wild as the first                           |
| Slot machine, 60 pulls of $25                                   | -$120                | 3 in 10 people are ahead                       |
| Roulette, from $500 until you broke a city casino, or are broke | 12 in 100 get so far | 19 rounds on average                           |
| The same from $1,000                                            | 22 in 100 get so far | 38 rounds on average                           |
| Doubling after every loss, from $25 to the limit, 100 rounds    | -$143                | 46 in 100 are ahead                            |

- **Honest gambling never earns more than work.** But it can save a day. Take $1,000 to the roulette of a grand casino for
  two minutes, 6 rounds of $500. In 4 of 10 tries you have $2,000 then, and in nearly 5 of 10 nothing (M). That is the
  best use: a last, desperate bet. Leave time for the bank.
- **A rule of thumb:** the chance to turn a stake S into a win of P is at most S / (S + P), in a fair game.
- **The hidden card** brings $52 a minute in a city casino and $104 in a grand one. That is a sixth and a third of what the
  quota asks, for every friend at the table. Good money, and then they throw you out.

### Tricks, and what stops them

| Trick                                  | What others saw or did                                                                            | Ours (I)                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Doubling after a loss                  | It fails by itself: 63 chips lost in 1 of 47 tries eat all the wins (V M1)                        | The limits: 25, 50, 100, 200, and then it stops                  |
| One enormous bet                       | Real maxima exist for this, not against doubling (V M2)                                           | A tenth of the purse                                             |
| Closing the game after a loss          | Known in GTA Online (S G4)                                                                        | Save before showing. The bet is gone when it is placed           |
| Loading an old save                    | Kiwami players do it with every rare item (V G10). New Vegas shuts the tables for a minute (S G9) | The same minute. Who still does it only spoils their own game    |
| A bug in the bet screen                | GTA Online: top payout for a couple of hundred chips, fixed within a week on one platform (V G3)  | The purse. And tests that play a million rounds                  |
| Earning by waiting in a casino         | GTA Online: 20,000 or 50,000 chips to buy per game day, bets of up to 50,000 (V G1)               | The purse, and the day of 15 minutes                             |
| Friends hand each other money at poker | -                                                                                                 | It is one team. It earns the team nothing, and counts for nobody |

Cash you win is **in your bag**, not in the bank (row 18). Over $2,000 people see it (row 84). So winning is only half of
it: you still have to get out and to a bank. That fits the game without one new rule.

## 7. Cheating and crime

### What is real

| Trick                  | How                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Counting cards         | Low cards that are gone are good for you. +1 for 2 to 6, -1 for tens and aces. From +2 a deck on, you have the edge: about 0.5% per point (V C3) |
|                        | Over a whole evening that is about 1% (V C3). It is legal in most places, and they still send you away (S)                                       |
| What the house does    | Watch your bets, shuffle early, send you away (V C3)                                                                                             |
| Late bet               | Put a chip on the number after the ball fell, while somebody keeps the dealer busy. Done in teams (V C2)                                         |
| Marked or hidden cards | Marks on the back, a card up the sleeve (V C1)                                                                                                   |
| A dealer in the plot   | Deals the wrong card, or shuffles without shuffling (V C1)                                                                                       |
| The house cheats       | Loaded dice, a fixed wheel (V C1)                                                                                                                |
| Cameras                | Record everything, and know the faces of cheats (V C1)                                                                                           |

### What we could build, easy first (I)

| #   | Idea                 | How it plays                                                                                                                                                  | Work |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | **Look over**        | A friend stands beside the dealer. Only **their** screen shows the hidden card. They have to tell you, by voice or by the chat. No new screen at all          | S    |
| 2   | **Thrown out**       | Two guards pick you up and throw you through the front door. You are a ragdoll already. You may not come back today, unless you change your clothes (row 344) | S    |
| 3   | **Make a scene**     | Fall over, throw a punch at a guest, start a fire in the toilets: every dealer near looks that way for 4 s                                                    | S    |
| 4   | **Late chip**        | While the dealer looks away, one more chip fits on the board, after the ball fell                                                                             | S    |
| 5   | **Kick the machine** | Hit a slot with a bat: it breaks and spits out some of its coins, from the purse. An alarm, and heat 1. Fits feedback 209                                     | S    |
| 6   | **Grab the table**   | Take all that lies on it and run. $50 to $500, also the bets of your friends. The guards come                                                                 | S    |
| 7   | **Rob the cage**     | As a shop, but 40% of the purse. Heat 3, and the casino is shut for the day                                                                                   | M    |
| 8   | Count cards          | The shoe is real and lasts four decks. Used cards lie open in a tray. Who counts, counts. No help on the screen                                               | S    |
| 9   | Blind the camera     | Shoot or spray it. For a minute nobody up there sees you                                                                                                      | M    |
| 10  | A fixed race         | Before noon, find the man who winds up the tin runners. $300, and he says a colour. It is true three times out of four                                        | M    |
| 11  | A loaded die         | From the man in the alley. A 6 comes twice as often, for ten throws. Then somebody looks at the die                                                           | M    |
| 12  | A house that cheats  | In the back rooms the dealer sometimes cheats. Look over their shoulder, call it, and the table is yours. Be wrong, and it is a fight                         | L    |

### How much they suspect you (I)

One number per player per casino, never shown as a bar. You see it in what people do:

| Step | What you did                                     | What you see                                                            |
| ---- | ------------------------------------------------ | ----------------------------------------------------------------------- |
| 0    | Nothing                                          | Free drinks                                                             |
| 1    | A few good hands with a friend beside the dealer | The pit boss walks over and stays. New cards: counting starts again     |
| 2    | Going on, or a scene                             | A guard sends the friend away. The camera above your table turns to you |
| 3    | A late chip that somebody saw, a second scene    | Thrown out. What lies on the table stays there                          |
| 4    | A gun, a grab, the cage                          | Guards fight, and somebody calls the police                             |

- **It is about the friend as much as about you.** Changing the friend, or the table, helps. That makes people talk.
- **Cost for the code:** step 1 to 3 are walking people and a timer. Dealers and a boss stand there now, guards are
  planned (39).
- **A winner without tricks is never thrown out.**

## 8. The six games, ranked

| Rank | Game         | Together or alone          | Why here                                                                                      | Runs on                      | Work |
| ---- | ------------ | -------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------- | ---- |
| 1    | Slot machine | Alone, side by side        | Most of what stands there. Tests the seat, the purse, the saves and the panel with one button | `bandit`, `slot`, `slotring` | S    |
| 2    | Blackjack    | **Together**, 5 at a table | Everybody knows it. The best game for cheating with a friend                                  | `blackjack`                  | M    |
| 3    | Roulette     | **Together**, 8 at a table | Makes the bet board. Then wheel, sic bo, robot roulette and baccarat cost little              | `roulette`, `robotroulette`  | M    |
| 4    | The Getaway  | **Together**, 8 at a table | Same board. Ten seconds of shouting. The most fun for a group                                 | A new one, from `horserace`  | S    |
| 5    | Dice         | **Together**, 8 at a table | One friend throws, everybody hopes                                                            | `craps`                      | M    |
| 6    | Fast poker   | **Against each other**, 7  | The only one where you lie to your friends. Last, as it earns the team nothing                | `poker`                      | L    |

S = one or two files, no new idea. M = several files. L = a new system. My own guess, only to compare them.

**After rank 3, do the cheap ones at once:** money wheel, robot roulette, sic bo, baccarat. Then nothing in a casino is
only scenery, except dice and poker.

**The sketches:** a phone in portrait. The top part is the city itself. Square brackets are buttons, letters are friends.

```text
1. SLOT MACHINE                       2. BLACKJACK
+----------------------------------+  +----------------------------------+
| $1,840         12:40        o    |  | $1,840         12:40        o    |
|     the machine, from above      |  |       DEALER    [ 9 ] [ ? ]      |
|   +--------+--------+--------+   |  |   (M) 14      (S) 20    (J) out  |
|   | SIREN  | DONUT  | SIREN  |   |  |   hits        stands             |
|   +--------+--------+--------+   |  +----------------------------------+
|     Break the bank:  $2,500      |  |       +----+ +----+              |
+----------------------------------+  |       | 10 | |  6 |   You: 16    |
|                                  |  |       |  # | |  v |   Bet $100   |
|        Here so far: -$75         |  |       +----+ +----+              |
|                                  |  | =============........    5 s     |
|   [  $5  ]  [  $25 ]  [ $50  ]   |  | [   Stand    ]   [   Double    ] |
| [             PULL             ] |  | [              Hit             ] |
| Stand up              What pays  |  | Stand up                  Rules  |
+----------------------------------+  +----------------------------------+
```

```text
3. ROULETTE                           4. THE GETAWAY
+----------------------------------+  +----------------------------------+
| $1,840         12:40        o    |  | $1,840         12:40        o    |
|      the wheel, from above       |  |  1 ------------>                 |
|   last:  17  4  0  32  11  26    |  |  2 ------------------>           |
|   bets:  (M) $50  (S) $25        |  |  3 ------>                       |
+----------------------------------+  |  4 ---------------->             |
| [              0               ] |  |  5 ---------->                   |
| [ 1] [ 2] [ 3] [ 4] [ 5] [ 6]  A |  |  6 -------------->               |
| [ 7] [ 8] [ 9] [10] [11] [12]    |  +----------------------------------+
| [13] [14] [15] [16] [17] [18]  B |  | [ 1 # Lefty        pays  3 (M) ] |
| [19] [20] [21] [22] [23] [24]    |  | [ 2 v Big Nose     pays  4     ] |
| [25] [26] [27] [28] [29] [30]  C |  | [ 3 o Auntie       pays  4 (S) ] |
| [31] [32] [33] [34] [35] [36]    |  | [ 4 ^ The Twin     pays  6     ] |
| [  Red  ] [ Black ] [ A ][ B ][C]|  | [ 5 * Quiet Bob    pays 15     ] |
| [  Odd  ] [ Even  ] [ 1-18 ][19+]|  | [ 6 + Grandpa      pays 40 (J) ] |
| (25)  (50)  (100)  (250)   Undo  |  | (25)  (50)  (100)  (250)   Undo  |
| [            Go, 7 s           ] |  | [            Go, 7 s           ] |
+----------------------------------+  +----------------------------------+
```

```text
5. DICE                               6. FAST POKER
+----------------------------------+  +----------------------------------+
| $1,840         12:40        o    |  | $1,840         12:40        o    |
|        (S) throws the dice       |  |  (M) in    (S) doubled  (J) out  |
|             [4]  [2]             |  |     [ K ][ 7 ][ 7 ][   ][   ]    |
|       THE NUMBER IS   6          |  |            Pot  $325             |
|    6 before 7:  everybody wins   |  +----------------------------------+
+----------------------------------+  |         +------+ +------+        |
| [  WITH   ]  [ AGAINST ]  [ONCE] |  |         |  K   | |  4   |        |
| [  them   ]  [  them   ]  [2 3 4]|  |         |  #   | |  #   |        |
| [ (M) $50 ]  [ (J) $25 ]  [9-12 ]|  |         +------+ +------+        |
| (25)  (50)  (100)  (250)   Undo  |  |      Two pair: kings, sevens     |
| +------------------------------+ |  | ==========...........    4 s     |
| |   ^   swipe up to throw   ^  | |  | [  Out  ]  [ Stay $50 ]  [ x 2 ] |
| +------------------------------+ |  | Stand up                  Hands  |
| Stand up                  Rules  |  |                                  |
+----------------------------------+  +----------------------------------+
```

### 1. Slot machine (alone)

- **4 s a pull**, and a tap stops the reels early. Never under 2.5 s. No automatic play.
- **Draw the prize first, then show reels that fit.** One number from the generator, and one small table to test. The signs
  are our own:

| Three of a kind | Pays back, times the bet | Chance           |
| --------------- | ------------------------ | ---------------- |
| Donut           | 2                        | 12%              |
| Handcuffs       | 3                        | 6%               |
| Siren           | 5                        | 3%               |
| Crowbar         | 10                       | 1.3%             |
| Gold tooth      | 25                       | 0.4%             |
| Getaway car     | 50                       | 0.14%            |
| **Safe**        | **The whole purse**      | 5% x bet / purse |

- It gives back **92%**, and wins once in 4.4 pulls (M). None of these wins is smaller than the bet.
- **The safe empties the house.** With $25 in a purse of $2,500 that is 1 in 2,000. Everybody in the city hears it.
- **The brass plate of 39 says it:** "This machine keeps 8 of every 100". The Taxman has the same table, but he takes a
  third of a win, and says thank you.

### 2. Blackjack (together, 5 at a table)

- **Four decks, one shoe**, shuffled again when a quarter is left. The used cards lie open.
- **All tap at once.** When everybody has chosen, the cards come in seat order. A round is 25 s, alone about 10 s.
- **When the dealer busts**, all chips jump and the whole table makes a noise. That moment is why it is here.
- **More than 5 friends:** put your chip on the hand of a friend, and shout at them.

### 3. Roulette (together), and the bet board

- **Six numbers in a row, not three.** A real table is 3 x 12: at 44 px that is 528 px high, and does not fit. Ours is
  6 x 6: every number is 56 x 44 px on the smallest phone, 264 px high (M). A dozen is exactly two rows: A, B and C.
- **Colours with a sign:** red numbers have a diamond in the corner, black ones a square. Colour alone is not enough.
- **No splits, corners or columns.** Two numbers is two taps.
- **The ball rolls 5 s** on the real wheel in the city. No tap skips it when friends play too: all see it together.

**The same board for the others**

| Table          | Fields                                                  | Result                        |
| -------------- | ------------------------------------------------------- | ----------------------------- |
| Money wheel    | 5 colours, each with its own sign. Pays 1, 3, 5, 11, 23 | 50 stops, the house keeps 4%  |
| Robot roulette | As roulette, bets half as high                          | No dealer, so nobody to cheat |
| Sic bo         | Small, Big, 1 to 6, any triple                          | Three dice under a dome       |
| Baccarat       | Player, Banker, Tie                                     | Cards turn over by themselves |

### 4. The Getaway, a tin race (together)

Not horses: **six tin crooks run, and one tin cop comes after them.** Who is first at the car gets away.

- **One bet: who is first.** Two in any order, as the real machine, makes many odds to read. Too much.
- **"Pays" is with your bet in it.** With 3, 4, 4, 6, 15 and 40 the house keeps 8.4%. The chances are then 30.5%, 22.9%,
  22.9%, 15.3%, 6.1% and 2.3% (M). Make some lists of odds, and deal them to other runners each time.
- **The winner is drawn first.** Then a race of 10 s that fits: somebody trips, drops the bag, or nearly wins.
- **The race runs on the table in the city**, so friends who walk past see it too.
- The drawing `horserace` has six lanes and six stools (M). Change the horses, and put one in casinos of level 2 to 4.

### 5. Dice (together, one throws)

- **With** is the pass bet, **Against** is don't pass, **Once** is the field with 2 to 1 on a 2 and 3 to 1 on a 12. The
  house keeps 1.41%, 1.36% and 2.78% (V R4).
- **Words, not names:** the screen always says what you hope for now: "6 before 7".
- **The swipe is theatre.** Speed and direction are for the animation. The numbers come from the generator.
- **A new thrower** after a 7 that loses, as in real life. Nobody throws within 5 s: the dealer pushes the dice on.
- About 25 s for a bet: 3.4 throws of 5 s, and the time to bet (M and I).

### 6. Fast poker (against each other)

The cards and the ranks of Hold'em. The betting is ours: **everybody chooses at the same time.**

- **Round:** two cards each. Choose. Three cards on the table. Choose. The last two. Choose. Show.
- **The price of a step** is 1, then 2, then 4 times the first one. Somebody doubles: the others have 5 s to follow or go.
  Once per step.
- **So a hand costs at most 14 times the first step.** You need that much to sit down. Then there are no side pots, and
  nobody is ever all-in. That takes away the hardest part of the code.
- **It says what you have** ("Two pair"), so you need not know the list.
- **Empty seats** can be guests who play simply, with money from the purse. Alone it works too.
- **Honest:** among friends no cent is added to the quota. In a game with a quota it is a break, in Free roam an evening.

## 9. What the code needs (I)

| #   | Part         | What                                                                                                                              | Work |
| --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | Sitting down | A list of seats per thing (39 asked for `SEATS` too). A place on the action wheel: "Play". A guest on that stool stands up        | M    |
| 2   | The panel    | The frame of part 4: camera to the table, chips, Again, Undo, the clock, Stand up                                                 | M    |
| 3   | The house    | Purse, limits, own generator, save before showing. One file with rules only, no screen, and tests                                 | M    |
| 4   | One table    | `open`, `bet`, `close`, `draw`, `choose`, `pay`, as pure functions per game. The same six words for all of them                   | S    |
| 5   | The wire     | One new report from a page: a bet or a choice, with the number of the round. One tiny part in `near` for who sits or stands there | S    |
| 6   | On the table | The wheel, the runners, the dice and the cards of a table you play at show the real round. Others go on playing for themselves    | M    |
| 7   | The guests   | They bet the smallest chip, cheer and sigh with the result                                                                        | S    |
| 8   | The report   | At night: won and lost in casinos. A "worst" award for who lost most (row 75)                                                     | S    |

**Tests worth having:** a million rounds of every game give back what the table says. No money appears or vanishes: bags
and purse together stay the same. The same seed gives the same evening. Reload in every phase: nothing changes.

**The order:** 1, 3 and 2 with the slot machine. Then blackjack. Then the board with roulette. A playtest after each.

## 10. What to leave out

| What                                    | Why                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------- |
| Chips to buy and change back            | Two extra walks for nothing. You just bet cash. Chips are only how it looks |
| Membership, VIP cards                   | A reviewer of GTA Online found that step pointless (V G2)                   |
| Full craps, splits and corners          | Dozens of tiny fields                                                       |
| Full Hold'em with free bet sizes        | Side pots, sliders and waiting. Maybe later, as a table in Free roam        |
| Keno, coin pushers, pachinko            | Dull, or a physics project of its own                                       |
| Insurance, side bets, card combinations | One more question for a beginner, and mostly bad bets                       |
| Automatic play, "nearly!" on purpose    | Tricks of real machines to keep people in. We do not need them              |
| Prizes for playing daily                | The same                                                                    |
| Real money, or buying cash with it      | Never                                                                       |

**Age rating.** 39 asked this already, and I found no answer in the decisions. New since then: PEGI said in 2025 that 12
becomes possible for a game with only a gambling theme, and that 18 stays for games that simulate what you play in a
casino (V L1). Ours is the second kind.

## 11. Questions for the owner

| #   | Question                                      | Options, advice first                                                                                                       |
| --- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1   | Can you win in the long run?                  | **Not by playing honestly, only by cheating** / nearly even everywhere / yes, a casino is a normal way to earn              |
| 2   | How much may a casino pay in a day?           | **10, 20, 50 and 100% of the quota, by level** / half of that / no end to it                                                |
| 3   | What do we build first?                       | **Slots, blackjack, roulette, then the race, dice and poker** / first what you play together / the wheel and the race first |
| 4   | Which poker?                                  | **The fast one, everybody at once** / real Hold'em with 10 s a turn / liar's dice in its place                              |
| 5   | When does the cheating come?                  | **Look over and thrown out together with blackjack** / after all games / not at all                                         |
| 6   | Can you go in with heat?                      | **Back room always, slot hall at heat 1, the others not** / never, as in a bank / always                                    |
| 7   | Is a game with playable casino games for 18+? | **Yes, say so at the start** / leave it as it is                                                                            |

## 12. What I could not find or check

- **How many people fit at one table in GTA Online.** No page I could open says it.
- **Time limits in the poker of Red Dead Online,** and what happens there when somebody loses the line.
- **Many wikis refuse my reader:** those of GTA, Red Dead, Fallout and Stardew Valley, and GameFAQs. What stands here about
  Stardew's coins and slots, the minute after a load in New Vegas and the buy-ins of RDR2 is S.
- **Closing GTA Online to undo a loss** is only told on a forum and a news site, both S. Whether it still works: unknown.
- **Good casino games in a phone browser for friends:** I found no source worth quoting. The phone part rests on apps.
- **What players think** of Gamble With Your Friends comes from a page that sorts reviews by machine. Good for a direction.
- **The numbers of casinos per city** are those of the plan in 39. I did not count them in a real city.
- **Whether the message for a late joiner holds the state of the generator:** not checked. Look before the first card.
- Nothing was drawn or played. Times per round, sizes in the sketches, limits and the work letters are estimates.
- **Names** (The Getaway and the runners) were not searched for. Do that before they are on a sign.

## Sources

**Rules.** R1 V [blackjack](https://wizardofodds.com/games/blackjack/basics/) · R2 V [roulette](https://wizardofodds.com/games/roulette/basics/) · R3 V [baccarat](https://wizardofodds.com/games/baccarat/basics/) · R4 V [craps](https://wizardofodds.com/games/craps/basics/) · R5 V [sic bo](https://wizardofodds.com/games/sic-bo/) · R6 V [big six](https://wizardofodds.com/games/big-six/) · R7 V [three card poker](https://wizardofodds.com/games/three-card-poker/) · R8 V [video poker](https://wizardofodds.com/games/video-poker/basics/) and [its pay table](https://wizardofodds.com/games/video-poker/tables/jacks-or-better/) · R9 V [keno](https://wizardofodds.com/games/keno/) · R10 V [house edge and speed of all games](https://wizardofodds.com/gambling/house-edge/) · R11 V [rounds an hour by number of players](https://wizardofodds.com/ask-the-wizard/136/) · R12 V [the horse race machine, odds](https://wizardofodds.com/games/derby/), [about it](https://en.wikipedia.org/wiki/Sigma_Derby), [playing it](https://www.top10vegas.com/gaming/sigma-derby/) · R13 V [Texas Hold'em](https://wizardofodds.com/games/texas-hold-em/) · R14 V [Hold'em, seats and speed](https://www.runitonce.com/online-poker/texas-holdem/) · R15 V [coin pusher](https://en.wikipedia.org/wiki/Coin_pusher) · R16 V [throws in craps](https://wizardofodds.com/ask-the-wizard/craps/probability/) · R17 V [liar's dice](https://en.wikipedia.org/wiki/Liar%27s_dice) · R18 V [why people avoid craps](https://www.fingerlakes1.com/2026/02/26/why-craps-remains-the-most-misunderstood-game-at-the-table/), a piece that promotes a casino.

**Games.** G1 V [GTA Online, all limits](https://gta.com.ua/en/gta-online-gambling.phtml) · G2 V [GTA Online, a poker writer walks in, 2019](https://www.flushdraw.net/op-ed/gta-online-diamond-casino-a-new-players-walkthrough/) · G3 V [the race glitch](https://www.pcgamer.com/a-gta-online-casino-glitch-lets-players-win-chips-fast-on-the-horse-races/) · G4 S [closing the game, a forum](https://www.se7ensins.com/forums/threads/horse-racing-glitch.1788705/) and [a news site](https://sportskeeda.com/gta/gta-online-youtuber-discovers-new-solo-money-glitch-involving-casino) · G5 S [Red Dead Redemption 2, buy-ins](https://adventuregamers.com/article/red-dead-redemption-2-poker-blackjack-guide) · G6 V, players on Steam: [peanuts](https://steamcommunity.com/app/1174180/discussions/0/3191363272395786339), [hands an hour](https://steamcommunity.com/app/1174180/discussions/0/3050611107167386993), [animations](https://steamcommunity.com/app/1174180/discussions/0/4363501047895881319) · G7 V [Red Dead Online, poker](https://www.rdr2.org/guides/online-poker/), S [six seats](https://twinfinite.net/guides/red-dead-online-how-to-play-poker-public-private-games/) · G8 V [Red Dead Redemption 1, cheating](https://gamesread.com/articles/red-dead-redemption-how-to-cheat-at-poker-without-getting-caught/) · G9 V [New Vegas, limits](https://www.gameindustry.com/news-industry-happenings/how-the-fallout-new-vegas-casino-system-works/), S [the minute, the gifts](https://fallout.fandom.com/wiki/Fallout:_New_Vegas_casinos) · G10 V [Yakuza Kiwami](https://loganpendragon.com/post-history/2118081872454684728) · G11 V [Stardew Valley](https://www.thegamer.com/stardew-valley-complete-casino-guide/), S [its slots](https://stardewvalleywiki.com/Slot_Machine), S [its coins](https://www.dualshockers.com/unlock-casino-stardew-valley/) · G12 V [Watch Dogs](https://www.tentonhammer.com/articles/aaa-game-worlds-featuring-realistic-us-poker-experiences) · G13 V Gamble With Your Friends: [guide](https://www.whisperofthehouse.com/gamble-with-your-friends/beginner-guide), [what reviews say](https://niklasnotes.com/dashboard/game/224682/gamble_with_your_friends), [a review](https://www.yomiqo.com/en/gamble-with-your-friends-review/) · G14 V [Liar's Bar](https://store.steampowered.com/app/3097560/Liars_Bar/) · G15 V [CloverPit](https://www.psu.com/news/cloverpit-a-masterclass-in-gambling-satire-thats-uncomfortably-fun/) · G16 V Balatro on a phone: [first look](https://www.shacknews.com/article/141549/balatro-mobile-impressions), [review](https://www.148apps.com/balatro/review/), S [small text](https://appsrankings.com/app/6502453075/balatro) · G17 V [all-in or fold](https://worldpokerdeals.com/blog/all-in-or-fold-on-ggpoker-all-you-need-to-know-about-the-game) · G18 V [party games for groups](https://playbuzzin.com/articles/party-games-for-large-groups), from somebody who sells one.

**Phones.** P1 V [live roulette, times and layout](https://www.livecasinocomparer.com/live-casino-software/evolution-live-casino-software/evolution-roulette/) · P2 V [poker apps in portrait, 2020](https://www.pokernews.com/news/2020/03/vertical-poker-clients-36721.htm) · P3 V [roulette on five inches](https://englishsyno.com/thirty-seven-numbers-on-a-five-inch-screen/), a weak source · P4 V [size of targets](https://www.nngroup.com/articles/touch-target-size/) · P5 V [thumbs and grips](https://ux.center/en/patterns/thumb-zone/).

**Networks.** N1 V [a shuffle from everybody's numbers](https://github.com/allenpiscitello/ducy/issues/141) · N2 V [how a provable draw works](https://dyutam.com/guides/math-behind-provably-fair/) · N3 V [somebody is away, in a small poker game](https://github.com/spfalz77/Felt-Right/pull/11) · N4 V [poker without a trusted dealer](https://en.wikipedia.org/wiki/Mental_poker) · N5 S [the end of protection for lost lines](https://forumserver.twoplustwo.com/28/discussion-poker-sites/all-protection-pokerstars-279333/) and [how it was abused](https://vegasadvantage.com/online-casino-disconnectio/).

**Money and rules.** M1 V [doubling after a loss](https://en.wikipedia.org/wiki/Martingale_(betting_system)) · M2 V [table limits](https://en.wikipedia.org/wiki/Table_limit) · M3 V [British rules for slots](https://www.gamblingcommission.gov.uk/news/article/gambling-commission-announces-package-of-changes-which-make-online-games) · L1 V [PEGI, 2025](https://pegi.info/news/pegi-complaints-board-amends-classifications-balatro-and-luck-be-landlord-pegi-12).

**Cheating.** C1 V [cheating in casinos](https://en.wikipedia.org/wiki/Cheating_in_casinos) · C2 V [late bets](https://en.wikipedia.org/wiki/Late_betting) · C3 V [counting cards](https://oddsbar.ca/card-counting/).

**Our own code and documents:** `shops/casino.ts`, `shops/games.ts`, `shops/kinds.ts`, `draw/gamethings.ts`, `features/dealers/rules.ts`, `packages/game/src/random.ts`, `packages/realtime/src/types.ts`, [architecture.md](../../architecture.md), [into-the-game.md](../into-the-game.md), [day.md](../day.md), [police.md](../police.md), [README](../README.md).
