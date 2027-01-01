# Crime or Die: playing in a casino

Feedback 215 (P46): you can play the games of a casino, some of them with friends at one table. The plan comes from the
[research](research/50-casino-games.md). It is play money only, and nothing here ever touches real money.

## Parts

| #   | Part                                                    | State |
| --- | ------------------------------------------------------- | ----- |
| 1   | Sitting down, four kinds of house, and the slot machine | Built |
| 2   | Blackjack, up to five friends at one table              | Built |
| 3   | Roulette, the money wheel, three dice and baccarat      | Built |
| 4   | A tin race, dice, and fast poker against each other     | Built |
| 5   | Cheating together, and being thrown out for it          | Built |
| 6   | A [coin pusher](#the-coin-pusher) with chips and cards  | Built |

## Four kinds of house

**There is no limit on what you can win** (row 407), and the house keeps nothing (row 488): [blackjack](#blackjack),
[fast poker](#fast-poker), [roulette](#roulette), the [money wheel](#the-money-wheel), [two dice](#two-dice),
[three dice](#three-dice), [baccarat](#baccarat), the [slot machines](#the-slot-machine) and [Tin Crooks](#tin-crooks-a-race) are fair
games (rows 487, 490, 508, 513, 520, 540, 545, 590 and 595). Only the [coin pusher](#the-coin-pusher) keeps a bit.

|                                     | Back room  | Slot hall    | Casino        | Grand casino   |
| ----------------------------------- | ---------- | ------------ | ------------- | -------------- |
| In the safe: part of today's quota  | 10%        | 20%          | 50%           | 100%           |
| On day 1, for one                   | $500       | $1,000       | $2,500        | $5,000         |
| A card for a slot machine           | 50 100 200 | 50 100 250   | 100 250 500   | 250 500 1,000  |
| Chips at a table                    | 5 10 25 50 | 10 25 50 100 | 25 50 100 250 | 50 100 250 500 |
| A chip for the coin pusher          | $5         | $5           | $10           | $25            |
| The most on something simple, day 1 | $50        | $100         | $250          | $500           |

- **Every game is in every house, always** (row 492): slots, blackjack, roulette, baccarat, fast poker, both dice games, the money wheel,
  Tin Crooks and the coin pusher. At least one of each, also in the smallest back room, and more than one where there is room. In a small
  house the race is a cabinet for two.
- **A back room comes in three sizes,** and every name has its own: The Fruit Cellar is small and narrow, Definitely Not a Casino is in the
  middle, and Fold & Sons is as big as a slot hall. There are about fifteen in a city.
- **Every city has a grand casino,** on its main island. Before it was up to the dice, and 4 of 30 cities had none. When no
  building was meant for one, the best one downtown or at the beach becomes it. "Always a grand casino" in the
  [map maker](map-generator.md) turns that off (question 230).
- **Everybody gets in,** also with the police behind them (row 408). Only a bank minds that.
- **When a day asks twice as much of a player,** all bets are twice as high. Who roams free always has those of day 1.
- **What you win is in your bag,** not in the bank. You still have to get out with it.

## Sitting down

- **Beside a free stool** the action button says "Play". On a desktop that is E. You stay there until you press E again, or
  Escape or the button "Stand up". The keys and the stick you walk with do nothing then, because you steer with them in some
  games (feedback 343).
- **The city stays on the screen:** above the machine on a phone that stands up, beside it otherwise. The clock goes on. When
  somebody knocks you off your stool, you see it coming.
- **Friends see you sit there,** and nobody else gets that stool.
- **Not with a gun:** while you play you do not shoot.

## What you see and hear

A quick round over all games of a casino and an arcade (feedback 288, row 464), until each of them gets its own turn (row 463).

- **A win:** coins fly over the panel, and how much it is jumps out. There are three sizes: more than your bet, from three times your
  bet, and from ten times (question 254). From the second size on the lamps round the panel run too. A coin pusher and a slot machine
  have real coins, so they have none of this.
- **Every game has sounds of its own:** leather on the pegs, dice in a dome, feet of tin. When you lose, the dealer
  takes your chips away.
- **The picture and the sound agree,** because both ask `casino/moments.ts` what somebody won, and how big that is. The coins are in
  `designer/party.tsx`.

## The slot machine

The [game on the site](../slot-machine/README.md), in big pixels and for your own money (row 513). You buy a card with nine tasks, and
have nine turns for it. In every turn you pull three times and hold what you like, and then you tick one task that lies on the line.

Every kind of house has a machine of its own, with its own signs, drums and tasks:

|                              | Fruit             | Street         | Heist               | High society        |
| ---------------------------- | ----------------- | -------------- | ------------------- | ------------------- |
| Where                        | Back room, arcade | Slot hall      | Casino              | Grand casino        |
| On it                        | Cherries, bells   | Donuts, sirens | Dynamite, gold bars | Champagne, diamonds |
| The jackpot                  | 5 stars           | 5 safes        | 5 vaults            | 5 diamonds          |
| It comes once in             | 13 cards          | 21 cards       | 13 cards            | 30 cards            |
| And pays, in times the card  | 3.2               | 4.5            | 3.0                 | 6.6                 |
| **A good player gets back**  | **100.7%**        | **99.8%**      | **101.1%**          | **98.8%**           |
| Holds what is alike, no plan | 55%               | 57%            | 60%                 | 56%                 |

- **Every task pays at once:** 2%, 4%, 8% or 20% of what the card costs, 4% more for three in a row, and 16% for all nine.
- **The house keeps nothing** from whoever plays well: each of these is over 12,000 cards or more, give or take 1.5. Three quarters
  come from the card, and the rest from the jackpot. So most cards cost a bit, and now and then one pays a lot.
- **The jackpot belongs to the house.** All its machines fill the same one, and every price has its own. It begins with 1.1 to 2.3 times
  the card, and every pull puts in 0.6%. It pays by itself, and the turn goes on.
- **What a good player would do** it says in your first three turns, with the chance. After that the % beside the lever turns it on and
  off: the same switch as at fast poker.
- **A joker is any sign you need.** A task that is ready shows the line itself, with the joker in it. The first three times it also says
  which sign the joker is.
- **Whoever stands up** finds their card again at the same machine, and nobody else gets it. After a reload of the owner the machines are
  new: then what the turns that are left did cost comes back.
- **Nothing tells what comes before the drums stand still:** no light, no sound, no money and no words.
- **The machines are data,** so another casino can get another one: see
  [how to make one](../../packages/wheels/README.md#another-machine).

## Blackjack

The [game on the site](../blackjack/README.md), at a table of this casino (row 487): the same rules, the same cards that bend and the
same dealer who takes their time, but in big pixels.

- **Everybody plays against the dealer,** not against each other. When the dealer goes over 21, the whole table wins.
- **Everybody plays at their own pace.** Your card comes at once, and the dealer plays when all are done. Only when somebody waits for
  you there is a clock, of 20 seconds. After two times that it ran out nobody waits for you, until you do something again.
- **You can** hit, stand, double with your first two cards, and split a pair into two hands. Six cards and not over 21 have won.
- **The dealer** draws up to 16 and stands on 17. An ace with a ten pays 3 to 2, and half a dollar is for you. A draw is your money
  back.
- **The house keeps nothing** from whoever plays well: 0.00%, give or take 0.04, in 27 million rounds. That is why there are two decks
  here and four on the site, where it is 0.12%.
- **The dealer is quick when nothing hangs on a card,** and slow when all hangs on it. You can turn that card over with a finger. Alone,
  a finger on the table makes the rest go faster.
- **The money comes when the chips do.** So nothing on the screen tells how it ends before the cards do. In a save it is yours already.
- **What a chip is worth** stands on it from rim to rim, and how much lies there stands beside it. The slider "Graphics" makes the
  pixels of this table finer too: see [screen.md](screen.md#graphics).
- **Hit and Stand are big and alike,** as in the game on the site. Double and Split are smaller, and say what they cost.
- **At most a tenth of what is in the safe** on one hand, in chips. "Again" is the same bet as the last time.
- **Two decks in a shoe,** shuffled again when a third is left. Whoever remembers what is gone knows something. That is
  allowed, and hard.
- **Whoever gets up in the middle of a hand** gets half of the bet back. Somebody new is in from the next round.
- **The hidden card** never goes to anybody's page before the dealer turns it. So nobody can find it in there.

## Roulette

The [game on the site](../roulette/README.md), at a table of this casino (row 508): the same cloth, the same wheel and the same real
ball, but in big pixels and with your own money. Both kinds of table have it, the long one and the one with eight desks.

- **You sit at the long side,** so the cloth fits on a phone below the city: the zero and the wheel are on the left. All fields of a
  real table are there, and all numbers at once.
- **A number is as wide as a key of your keyboard, and works like one.** The field under your finger stands big above it. Slide on when
  it is the wrong one: the chip goes down when you let go. Below the table it says what that field pays.
- **Your chip** is one of the four below the table. What lies there of yours stands on it. Chips of friends have their colour and their
  first letter.
- **The house keeps nothing:** on zero all bets come back, and the zero itself pays 36 to 1. That is exactly 0% on every field.
- **At most a tenth of what is in the safe** on something simple, a tenth of that on a number, and ten fields at once. When a chip does
  not fit, it says why.
- **With friends there are 12 seconds to bet.** It begins sooner when everybody is ready. Alone there is no clock. "Again" is the same
  as the last time, in one tap.
- **The camera goes to the wheel, and the ball rolls.** It takes 9 to 12 seconds until it lies still. That is 3 less than on the site,
  because the city goes on: the ball is thrown softer, and all the rest is the same.
- **Nothing tells the number before the ball lies still:** no light, no sound, no money and no words. The number is drawn after the last
  bet. The owner's device looks for the same ball as every page does, so it knows when to pay (`seeks` in `casino/board.ts`).
- **"Next spin"** makes the rest go faster, when everybody at the table has seen enough.
- **The slider "Graphics"** makes the pixels finer here too: see [screen.md](screen.md#graphics).

## The money wheel

The [game on the site](../money-wheel/README.md), at a wheel of this casino (row 595): the same heavy wheel with pegs and a strip of
leather, that you swing with your own thumb. In big pixels and with your own money. Every kind of house has its own way to play:

|                | Five colours                                                    | Stay on                                                           |
| -------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- |
| Where          | A back room, a slot hall, and wherever else a wheel stands      | A casino, a grand casino                                          |
| It looks like  | Worn wood with iron pegs, before a green wall                   | Dark wood with brass pegs, before purple velvet                   |
| The question   | Which colour comes?                                             | Once more, or take it?                                            |
| You bet        | On a colour, or on more of them                                 | Once, on the whole wheel                                          |
| What it brings | 2, 4, 8, 12 or 24 times your money: on 12, 6, 3, 2 and 1 wedges | Where it stops is what your money becomes. Then that one goes red |
| You lose it    | When another colour comes                                       | On red: all of it                                                 |

- **The house keeps nothing.** At five colours what is on a wedge is exactly as much as it is rare. At Stay on all 24 wedges together are
  worth 24 times your money, before every swing and with red as nothing. So staying on is never better or worse than taking it.
- **It gets redder and richer.** When a wedge turns red, all the others are worth more. A grand casino begins with 8 red ones and a
  casino with 6, so it goes up faster there. How often you are still on, and what a dollar has become by then for the one in the middle:

  | After so many swings | 1         | 2         | 3         | 4         | 5         | 6        |
  | -------------------- | --------- | --------- | --------- | --------- | --------- | -------- |
  | Casino               | 75%: 1.10 | 53%: 1.73 | 35%: 2.17 | 22%: 3.72 | 13%: 5.52 | 7%: 11.0 |
  | Grand casino         | 67%: 1.20 | 42%: 2.02 | 24%: 2.79 | 13%: 5.48 | 7%: 11.2  | 3%: 22.6 |

- **You swing it yourself,** with a swipe or with the button, and with friends you take turns. How hard you swing says how long it turns,
  and never where it ends: that is drawn when you let go.
- **A swing takes 6 to 9 seconds.** That is 3 less than on the site, because the city goes on. A quick flick counts too: in a picture as
  low as this one the wheel leaves with the speed of your finger.
- **Nothing tells the end before everybody can see it:** no light, no sound, no money and no words. The owner's device looks for the same
  swing as every page does, so it knows when to pay (`turns` in `casino/wheel.ts`).
- **With friends** there are 12 seconds to bet, 10 to swing and 9 to choose. Who does not swing it, the wheel goes by itself. Who does not
  choose has their money, so nobody loses it while they are away. Alone there is no clock.
- **At most a tenth of what is in the safe,** and on a colour that pays more less of that. Stay on ends at ten times that, or at 216 times
  the smallest chip, and then you get it.
- **Whoever walks away** takes what lies there. While it turns that is what this swing brings, also when they do not wait for it.
- **Whoever is new** gets a few words that point at what they are about, as at two dice (`designer/wheel/news.ts`).
- **You stand at it,** because there are no stools. So it is at the dice. The wheel in the room looks like the one in the panel.

## Three dice

The [game on the site](../three-dice/README.md), at a table of this casino (row 545): the same dome that you shake and lift with your
thumb, in big pixels and with your own money. The dice lie there already, and nobody knows what they show. Every kind of house has its
own way to play:

|                | Liar                                          | Streak                                        | Open up                                                |
| -------------- | --------------------------------------------- | --------------------------------------------- | ------------------------------------------------------ |
| Where          | A back room                                   | A slot hall                                   | A casino, a grand casino                               |
| It looks like  | Purple cloth and a closed lid of metal        | Red cloth and a dome of glass                 | Green cloth and a dome of glass                        |
| The question   | Is that true?                                 | As much as the last one or more, or less?     | Leave your money, or move it?                          |
| You play       | Against two crooks, or against friends        | With one bet that grows                       | With one pile on a cloth of 25 fields                  |
| What you do    | Say at least how much lies there, or doubt it | Say it at once for a lot, or see a die or two | After every die: leave it, move it, add to it, take it |
| You lose it    | When both your hearts are gone                | At the first wrong guess                      | When your field cannot come any more                   |
| You win        | What all of you put in, as the last one       | What it has become, when you take it          | From 2 to 216 times your money                         |
| The most, once | One chip. All put in as much                  | A tenth of what is in the safe                | A tenth of what is in the safe                         |

- **Drag the dome to shake it, and drag it up to open it.** It opens for one die at a time. Or press the big button.
- **The house keeps nothing,** at every single moment. At Open up money that moves is worth the same on every field. At Streak a guess
  brings exactly as much more as it was unlikely when you made it. At Liar everybody puts in as much, also the crooks.
- **Nobody knows a number before the dome is up.** The owner's device draws them when the dome comes down. Who opens it hears the next
  one when they take hold, and from then on nothing can change, also not by walking away. The others see it when it is open.
- **Alone** you never say that you are ready: you can still change everything until you take hold of the dome. Nobody waits for you.
- **With friends** all choose at the same moment, in 10 to 14 seconds, and the dome goes round. The table shakes and opens it for who does
  not. At Liar it waits 20 seconds, and after two times nobody waits for them any more. Whoever does not say that they go on at Streak
  gets their money, so nobody loses it while they are away.
- **The crooks of Liar** are those of the [poker table](#fast-poker), with the same habits: Lefty lies a lot, and Dolores hardly ever.
  They fill the table up to three. Alone a game takes about a minute and a half, and whoever is honest and doubts what is unlikely wins
  one in three, as often as they do.
- **There is an end to it:** no bet can bring more than ten times the biggest one, or what the smallest chip brings on the rarest total.
  A field that would bring more is closed for that pile. At Streak you get your money when another guess could go over it.
- **Whoever walks away** takes what lies there: at Open up and Streak just what it is worth, and at Liar nothing, as at poker. After a
  reload of the owner everybody who was still in a game of Liar has their own money back.
- **When the dealer looks away** one more chip fits on what came out, as at roulette. Only at Open up.
- **Whoever is new** gets a few words that point at the dome or at a button, one at a time (`designer/dome/news.ts`). The game on the site
  has whole lessons.
- **In the code:** `casino/dome.ts` is what every dome has in common, and `domeliar.ts`, `domestreak.ts` and `domeopen.ts` are the three
  ways. The screen is in `designer/dome/`.

## Two dice

The [game on the site](../two-dice/README.md), at a table of this casino (row 540): the same dice that you throw with your own hand,
in big pixels and with your own money. Two of its three ways to play are here, and every house has one of them:

|                | Jump off                                                 | Number                                                      |
| -------------- | -------------------------------------------------------- | ----------------------------------------------------------- |
| Where          | A back room                                              | A slot hall, a casino, a grand casino                       |
| It looks like  | Purple cloth and dice of bone                            | Green cloth and dice of red glass                           |
| The question   | How long do you dare to stay on?                         | What comes first: the number, or a 7?                       |
| You bet        | Once. Every throw makes it 5% to 75% more                | On the number, on the 7, on the next throw, or on six boxes |
| A 7            | Takes it all                                             | Takes all but the bets on the 7                             |
| It is over     | When you take your money, or after a 7                   | When the number or the 7 has come                           |
| The most, once | A tenth of what is in the safe. It grows to ten times it | A tenth of what is in the safe, and half of that on a box   |

- **Hold the dice, shake them, and swipe up.** Or press "Throw". One of you has the dice, and after a 7 the next one gets them.
- **The house keeps nothing,** at every single moment. What a bet can still win is exactly as much as what it can lose, so whoever gets
  up takes what lies there, and nobody has to stay for the money.
- **Nothing tells the number before the dice lie still:** no light, no sound, no money and no words. The owner's device draws it when
  the dice are out of the hand, and every page sees the same throw.
- **Friends:** 12 seconds to bet and to throw, and 8 to say whether they stay on. The table throws for who does not. Alone there is no
  clock. Their chips have their colour and their first letter.
- **Whoever takes their money at jump off** is off, and the others go on. When the thrower does, somebody who is still on gets the dice.
- **What a bet has become can have cents.** You get whole dollars. Chance rounds them up or down, so it stays fair.
- **On the cloth** stands what a field pays, and below the table what a chip there wins: "Every 5: $50 wins $75".
- **Whoever is new** gets a few words that point at the dice, at a field or at a button, one at a time and only when it is there to do
  (`designer/dice/news.ts`). Once they did it, it never comes back. The game on the site has whole lessons.

## Baccarat

The [game on the site](../baccarat/README.md), at a table of this casino (row 590): closest to 9 wins, only the last digit counts, and you
bend the cards open with your thumb, pip by pip. In big pixels and with your own money. Two of its three ways to play are here:

|               | Hold the bank                                              | The squeeze                                                      |
| ------------- | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| Where         | A back room, a slot hall                                   | A casino, a grand casino                                         |
| It looks like | Old red cloth                                              | Blue cloth with golden lines                                     |
| The question  | You won, and it is double now. Go on, or take it?          | Halfway: take what your bet is worth, or put as much again on it |
| You bet       | Into your own bank. Somebody of the house plays against it | On Player or on Bank. Both win as often, and pay 1 to 1          |
| You choose    | One more card, or stay. The buttons say how often it wins  | When to stop                                                     |
| The most      | A tenth of what is in the safe. It grows to ten times it   | A tenth of what is in the safe, and once as much again           |

- **Every edge tells something,** and what the card can still be stands below the table: green when you win with it. Pull an edge, or tap:
  the short edge, the long edge, open.
- **A page never gets a card that nobody has seen.** It hears what an edge tells, such as "three pips", and which card it is when it opens.
- **The squeeze is exactly fair,** at every moment: measured over 400,000 rounds each, looking on, taking and doubling give back 100.1 to
  100.3 of every 100 dollars, give or take 0.3.
- **Holding the bank gives a good player 101.4,** give or take 0.4, because you see their third card before you choose. Who always follows
  the simple rule gets back 100.
- **The money comes when the last card lies there,** never before. What you take halfway you have at once.
- **Friends at the squeeze:** who has the most on a side bends its cards, and all of you see it. **Friends at the bank:** it goes round,
  and the others bet against it. What they leave the house takes.
- **With friends** there are 12 seconds to bet and to bend, 15 to look at your own cards, and 10 to choose. A card that somebody lets lie
  opens by itself, and they do not get the next one. Alone there is no clock.
- **Whoever gets up in the middle** gets exactly what theirs is worth. At the bank that goes by the real cards, also those that nobody saw:
  so getting up never helps, and neither does it for a friend.
- **Whoever is new** gets a few words that point at what they are about, as at two dice (`designer/baccarat/news.ts`).

## Tin Crooks, a race

The [game on the site](../tin-crooks/README.md) for the money of your run (row 520), in big pixels. Six wind-up crooks run to a car, a tin
cop comes after them, and you bet on who gets there first. Every kind of house has its own way to play (row 521):

| Where                                    | Way to play      | While they run                                                  | The machine      |
| ---------------------------------------- | ---------------- | --------------------------------------------------------------- | ---------------- |
| Casino, grand casino, and bright arcades | **Jump over**    | Tap another crook, and your bet goes along. Or take your money  | Red and gold     |
| Back room, slot hall, and shady arcades  | **Dirty tricks** | A banana for another one, or an extra turn of the key for yours | Green and purple |

- **Nobody knows who wins, also the game does not.** Every step is drawn while they run, a second and a half before you see it. A race
  takes about 20 seconds.
- **The house keeps nothing** (row 488). What a ticket is worth is what it pays times the chance of that, exactly, at every moment. So
  jumping over costs nothing, and "Take $73" is just what it is worth now.
- **A trick costs just what it brings.** When your bet gets $12 better by an extra turn, that turn costs $12. When a friend has money on
  the same crook, you pay for what they gain too: otherwise two of you could milk it. So a price that is higher than you expect says that
  somebody else is on it.
- **Measured:** 6,800 tricks with a friend who has a big bet cost 0.999 of what they really added. A trick has to work from the very
  moment that its price is made for: with one tick in between, two friends made 3% out of every race.
- **In Dirty tricks nobody sees who you bet on,** until the race is over. You have three tricks in a race, and two each with more than four
  of you.
- **A ticket pays at most ten times the biggest bet:** that is all there is in the safe. On somebody with a small chance only a small bet
  fits.
- **Whoever gets up halfway** takes what their ticket is worth at that moment.
- **The first race of each kind explains itself:** a few words with an arrow say who to tap, what the button does, and what you can do
  while they run. After that race they never come back (`designer/crooks/help.ts`).
- **A tap that comes late still counts,** for a price of at most three steps ago. It is never refused without a word.
- **Where it stands:** a cabinet for two against the wall of every house, and the long table for six in the bigger ones.
- **In the code:** the rules and the prices are in `casino/crooks.ts`, the screen in `designer/crooks/`, and the race itself in
  `packages/race`. A page only gets the luck of what it shows next, and what somebody did, and makes the same race of it.

## Fast poker

The [game on the site](../fast-poker/README.md), at a table of this casino (row 490): the same cards that you lift, the same brass cups
and the same sounds, but in big pixels and with your own money. The only game here against each other.

- **Everybody chooses at the same moment,** under a cup, three times: after your own two cards, after three on the table, and after the
  last two. Stay, double, or out. When somebody doubles, the others follow or go, once in every step.
- **You pay one step to be in a hand,** and staying costs 1, 2 and 4 steps. So a hand costs at most 15. **With less money you are all
  in:** you stay to the end, and win from each of the others at most what you put in yourself.
- **The house keeps nothing.** When all of them go at the same moment, the pot stays for the next hand. It is for the house only when
  nobody is left at the table.
- **Guests of the casino** fill the table up to four, with money of the house. There are ten of them, and each has a habit: Dolores
  follows everything, and Moe goes as soon as somebody doubles. They see what anybody on their stool would see, and no more.
- **In a better house they play better,** and show less of their habits. What somebody wins there who plays well and has no habits, in
  steps a hand, over about 6,000 hands each:

  | Back room | Slot hall | Casino | Grand casino |
  | --------- | --------- | ------ | ------------ |
  | +0.7      | +0.4      | +0.1   | -0.1         |

  Give or take 0.2 to 0.3. A step is the smallest chip of that house.

- **Friends sit down in between.** A guest gets up for them, and they are in from the next hand.
- **The clock only runs when somebody waits for you,** for 20 seconds. After two times that it ran out nobody waits for you, until you
  do something again.
- **What somebody chose** you only see when all cups go up, and nothing tells it before: not the pot, a sound, or how long it takes. The
  cards of others go to your page at the end, and only of who did not go out. The money comes when the chips do.
- **Two switches under "Comfort":** you lift your cards or they turn over by themselves, and how often you win. That last one is also the
  % on the table, and it is off until you want it.
- **Whoever gets up in the middle of a hand** is out, and what they put in stays in the pot.

## The coin pusher

The same street as in an [arcade](arcade.md#the-coin-pusher), with chips and playing cards instead of coins and things (question 251).

- **Which chip you drop is luck.** They all cost the same, and there are five colours. For a chip of $10 they are worth $2, $4, $10, $40
  or $200, and over many of them $10. What the colours are stands below the machine.
- **A card in the truck is the jackpot.** It begins with ten chips, and four cents of every dollar go into it. All who play at that
  machine fill it together, and then it starts over.
- **A blue lamp** brings three chips, and all lamps together a new card.
- **It gives back 94 of every 100 dollars,** on average over eight tables of 1,500 chips: 84 the worst, 104 the best. One gold chip is a
  lot, so it goes up and down more than in an arcade.
- **Where:** a few against the wall of every slot hall, casino and grand casino, and one in a back room.

## Cheating

Playing honestly wins as much as it loses. Cheating is how you win, and it takes two of you.

| Trick                | How                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Look over            | Step over the rope and stand behind a dealer of blackjack. Only your screen shows the hidden card                                          |
| Cough                | One tap tells everybody at that table which card it is. Or say it yourself: that nobody hears                                              |
| Make a scene         | Knock somebody over. For 6 seconds everybody who works there looks at that, and not at the tables                                          |
| Slip a chip          | While they look away, one more chip fits on what came out already, at every table with one result. The biggest one that fits on that field |
| Grab it back         | At a money wheel with Stay on: it stands on red, nobody looks, and you take your own bet off it again                                      |
| Break a slot machine | It spits out $40, $80, $200 or $400, by the kind of house. The alarm gives heat 1                                                          |
| Count cards          | The two decks of blackjack are real. Whoever remembers what is gone knows something, and nobody can see that                               |

**What they think of you** is a number that nobody sees (`features/casino/rules-eyes.ts`). Standing behind a table, looking at a card and
coughing add to it, a late chip the most. Hearing a cough adds a bit to those who sit there. It goes down when you walk away.
A fight, a shot or a hold-up adds nothing: only who cheats is thrown out (row 518).

1. **The closest one who works there looks at you.**
2. **Everybody around you stares.** That is the moment to go.
3. **They throw you out** through the front door. What you had on a table stays there, and that door stays shut for you. Come
   back in other clothes, the next day, or in free roam after 15 minutes.

- **A scene does not hide everything.** A chip too many or too few they always find, when they count.
- **It is about you, and not about the group.** So take turns, or go to another casino.
- **Nothing of this is in a save.** After a reload nobody knows your face any more.

## Who decides

- **The owner's device** draws every result, and knows what everybody has. A page only says "this stool" and "this bet".
- **Every table has dice of its own,** with a secret number that is thrown when a city begins. The seed of a city can be typed
  by anybody, so nobody can work out what comes next from that.
- **A save** counts a win that still turns as yours already.
- **In the code:** the house is in `src/features/casino/`: who sits where, who is paid, and who sees that somebody cheats. It knows no
  game by its name. The rules of the games are in `src/casino/`, and their screen is `designer/casino.tsx`.
- **A new game** is a class that plays it, a definition of it, and a line in two lists: `casino/games.ts` is light, and
  `casino/makers.ts` has the engines. The steps stand at the top of `casino/gamedef.ts`. Then its panel: a folder in `designer/`, and a line in
  `designer/panels.ts`, as the top of `designer/panel.ts` says.
- **What it sounds like** is in the folder of each game in `designer/`, because every game makes its own sounds, where they move. Only
  what somebody wins at the race and in an arcade is in `sound/tables.ts`: see [sound.md](sound.md). Every game has a line there, also one that
  makes all of its sounds itself.
- **The slot machine** is `@games/wheels/slots`: the four machines, the rules of a card, the advice, and all that moves, shines and
  sounds. Here is what a casino adds: `casino/slots.ts` (money, the clock, and a jackpot for the whole house) and `designer/slots/`
  (the panel). Which task pays what is the same for all of them, see `PAYS`.
- **Roulette** is `@games/wheels`: the wheel, the ball, the cloth, the chips on it, the camera and the sounds. `casino/board.ts` has the
  round, and `designer/roulette/` how it looks and what you can do.
- **The money wheel** is `@games/wheels/upright`: the wheel, the leather, the swing that ends where it has to, your thumb on it, the camera
  and the sounds (`createWheelPlay`). `casino/wheel.ts` has the swing and the clock, `wheelcolours.ts` and `wheelstay.ts` the two ways to
  play, and `designer/wheel/` what is on it, how it looks and what you can do. A page sends how hard it swung (`dice` in
  `room/wire/report.ts`), and never where it ends.
- **Two dice** is `@games/tumble`: the throw, the bets (`/craps`), and the table with its chips, camera and sounds (`/table`).
  `casino/dice.ts` has the round, the money and the clock, and `designer/dice/` the cloth, how it looks and what you can do. A page sends
  how it threw (`dice` in `room/wire/report.ts`), and never a number.
- **Blackjack and fast poker** are `@games/cards`: the rules, the movement, the drawing and the sound. Here is what a casino adds, in
  `casino/blackjack.ts` and `casino/poker.ts` (money and the clock), `designer/blackjack/` and `designer/poker/` (the table and the
  buttons), and for both of them `designer/cardlook.ts` and `designer/cardtable.css` (cards, chips, wood and brass in big pixels).
- **Baccarat** is `@games/cards/baccarat`: the chances and prices, the card that bends, and the whole table with its sounds
  (`createBendPlay`). `casino/baccarat.ts` has the round, the money and the clock, and `designer/baccarat/` what lies where, how it looks
  and what you can do. What somebody does with a card goes as a number of one byte with a bet of $0: see `bendAt`.
