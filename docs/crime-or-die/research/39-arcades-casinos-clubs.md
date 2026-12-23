# Arcades, casinos and strip clubs

Study for the map generator and the game, 2026-12-24. For rows 71 and 72, and L5 and L6, of
[feedback.md](../feedback.md). Everybody in this city is an adult. We only place the machines and
tables now. What each game would need later is one line per machine.

## Recommendation

1. **Give every city a fixed set of venues:** 14 arcades, 9 casinos, 5 strip clubs. Pick them once
   per city, not per building by chance. Only then can we promise that every machine exists.
2. **60 machines, five kinds of arcade.** Each arcade has a base set for its kind, a few random ones,
   and one **signature machine** on its roof in neon. You find a rare one in about 2 or 3 visits.
3. **Casinos in four levels**, from a back room with 2 tables to a resort with 16 tables and 110 slots.
   Put 1 to 4 slots in bars, pubs and corner shops too. That is how the real world does it.
4. **Strip clubs in three levels.** Stage, pole, neon and light do the work. Dancers stay clothed.
5. **First build the seats and the still bodies.** A blackjack table has 6 seats, a machine now has one
   spot. And a room with 100 moving machines should not be drawn again in every frame.
6. **One question for the owner first:** casino games you can play can mean an 18+ rating in some
   countries, also with play money. See [Open points](#open-points).

**Marks.** V = read in the source. S = only seen in a search summary, check it first. M = measured or
calculated by me, or read in our code. I = my own idea or estimate. The code after V or S is the source
in the [list](#sources). All plans, names, slogans, rarities, prices and counts are I, unless marked.

## What we have now

Read in the code (M):

| Part                          | Now                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Arcade machines               | One thing, `arcadegame`, 1 x 1 x 1.8 m, in three colours. One or two in bars, video shop and so on                  |
| Arcade, casino or club to enter | None. No shop kind for them                                                                                       |
| Building `casino`             | Downtown and leisure coast, at least 40 x 30 m, canopy, light tower. **Ordinary shops open in it**                  |
| Building `arcade`             | Leisure coast only. Also gets ordinary shops                                                                        |
| Building `night-club`         | Downtown, waterfront, leisure coast. Has **no** shop part, so nothing can open in it                                |
| Building `bowling-hall`       | There. Good for the lanes                                                                                           |
| Arcade on the pier            | A prop of 30 x 16 m with neon. You cannot go in                                                                     |
| Theme "Night Mile"            | Already mixes casino, night-club, theatre, karaoke. The natural home for all of this                                |
| A shop                        | One room, one counter (`back`, `side` or `row`), a room behind it, things by rule                                   |
| Things                        | Size in half metres, a front, one spot to stand. Those in `MOVES` are drawn again in every frame                    |
| Opening hours                 | None. Shops never close                                                                                             |
| Letters on signs              | At most 11. The font has no 6, 8 or 9                                                                               |
| Useful things                 | `jukebox`, `highbar`, `stool`, `booth`, `sofa`, `bottles`, `safe`, `atm`, `aquarium`, `piano`, `mirrors`, `popcorn` |

People can already sit (`state: "sit"`), but nobody in a shop does yet.

## 1. Real arcades

### Sizes

| Place                                 | Floor     | Games             | m² per game (M) | Mark  |
| ------------------------------------- | --------- | ----------------- | --------------- | ----- |
| Mall arcade, Innaloo, Perth           | 490 m²    | 60+               | 8               | S A1  |
| Big mall arcade, Top Ryde, Sydney     | 3,000+ m² | 140+, and 12 lanes | 21, with lanes | V A2  |
| Surfers Paradise, Gold Coast          | 5,000 m²  | 200 to 300+       | 17 to 25        | S A1  |
| Arcade bar, New York                  | 510 m²    | 80+, 25 pinball   | 6               | S A3  |
| Arcade hall, Amsterdam, by law        |           | at most 225 gambling machines | | V A4  |
| Arcade hall, Beverwijk, by law        |           | at most 75        |                 | S A5  |
| Rule in a guide for operators         |           |                   | 3.7             | V A6  |

That guide (V A6, old and American) says: a ticket game needs 2.8 m², a video game 4.6 m², and 3.7 m² on
average with aisles and prize counter. Aisles at least 1.5 m. **For us (I): 5 to 6 m² per machine**, so
people fit between them.

### Five countries

| Country     | Kinds                                                                                                                                                                                         | What to take from it (I)                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Australia   | In a mall, with bowling, laser tag, bumper cars, a bar and a prize shop (V A2). Pubs have gambling machines, clubs have hundreds (S C3)                                                       | The big bright mall arcade. Slots in the pub                  |
| America     | Arcade bars with games from the 80s, 40 to 75 machines (S A3). Some let nobody under 21 in, one sends minors away at 20:00 (S A3)                                                             | The arcade bar: dark, beer on the machine                     |
| Britain     | Seaside arcades in rows on a promenade, with a season (V A7). Halls for 18+ with fruit machines (V A7). 2p pushers: at most 20p to play and £20 to win (S A8)                                  | Coin pushers in the middle, open front, striped awning        |
| Netherlands | Halls with only gambling machines, 18+ or even 21+ (S A5). A bar may have 2 (V A4). A manager must always be there (V A4)                                                                     | The quiet, dim hall with a carpet and free coffee             |
| Japan       | A tower: cranes on the lower floors, rhythm above them, fighting games higher up (V A9). Medals you never get back as money (V A9). Pachinko halls pay out through a shop next door (S A10)    | The narrow tower. And the prize shop next door: that is ours  |

### Zones in an arcade

| Zone          | Real rule                                                                                                                           | Ours (I)                                            |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| At the door   | Games that sell themselves; glass front, so you see in (V A6). In Japan cranes (V A9)                                               | Claws and one big thing that moves                  |
| Prize counter | Left or right in the front part (V A6). Not hidden at the back (S A11)                                                              | Always lit, seen from the door                      |
| Ticket games  | In the front half, near that counter (V A6)                                                                                         | Same                                                |
| Video games   | At the back, darker (V A6). In America about 15% of the money, tickets 70% (V A6)                                                   | Rows back to back                                   |
| Change        | Must have a place in the plan (V A6). No source says where                                                                          | One at the door, one at the back wall. Yellow light |
| Office        |                                                                                                                                     | Behind the counter, with a safe full of coins       |

- **Light:** the front bright, the back dim. After 21:00 some places turn the light down, the neon on and
  the music up, for the young adults (V A6). For us that is a day look and a night look (I).
- **Staff** (I): small 1, medium 2, big 4. One at the prizes, one with keys who opens stuck machines. In
  Japan staff will move a prize for you when you ask (V A9). Nice for later: tip them.
- **Who comes when** (I): morning a pensioner at the pusher and somebody who should be at work. Lunch:
  office people downtown. From 17:00 couples at the claws and friends at air hockey. After 21:00 the best
  dancers, the drunk at the boxing machine, and whoever works out of the back room.

### Our five kinds

| Code | Kind               | Size (I)         | Machines | Zones                                | Building                                    | Look from above                                                                   |
| ---- | ------------------ | ---------------- | -------- | ------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------- |
| B    | Back-street arcade | 9 to 14 x 12 to 18  | 14 to 24 | Poor side, industry, waterfront      | terrace, brick-block, tenement, strip-mall  | Black floor with stars, violet light, one sign that is broken. A door marked STAFF |
| M    | Mall arcade        | 18 to 34 x 16 to 26 | 32 to 60 | Suburbs, downtown, rich side         | A big lot in a mall, bowling-hall           | Bright carpet with zigzags, prize wall, air hockey in the middle                  |
| S    | Seaside arcade     | 16 to 36 x 14 to 26 | 28 to 60 | Leisure coast, waterfront            | arcade, and later the pier                  | Red and cream, open front, big round pushers in the middle                        |
| G    | Game tower         | 8 to 14 x 14 to 24  | 16 to 30 per floor | Downtown, leisure coast | pencil-row, karaoke-tower, screen-corner    | White light, rows of glass claws, pink and blue. Later more floors                |
| P    | Arcade bar         | 10 to 18 x 12 to 20 | 14 to 26 | Downtown, waterfront                 | brewery, loft, warehouse                    | Wood floor, long bar, pinball in a row with glowing glass tops                    |

**Plan of a back-street arcade, 10 x 16 m inside.** One character is 0.5 m wide, one line is 1 m deep, the
street is below, as in [31](31-shops-and-interiors.md). `V` cabinets, `P` coin pusher, `$` change machine,
`C` prize counter, `T` till, `f` flap, `K` crates, `X` safe, `B` back door, `d` inner door.

```text
###BBB################
#..........KKKKKKXX..#
#....................#
#####ddd##############
#....................#
#....................#
#fffCCCCCTTCCCCCCCCCC#
#....................#
#....................#
#VV................VV#
#VV....VVVV.VVVV...VV#
#VV....VVVV.VVVV...VV#
#VV................VV#
#VV.....PPPPPP.....VV#
#VV.....PPPPPP.....VV#
#VV................VV#
#................$$..#
#=====DDDD===========#
```

## 2. The machines

**How to read it**

- Sizes in metres: long (along its front) x deep x high. **Ours** is on our grid of half a metre. Where
  no real size is given I found none.
- **Players:** 1f = one in front, 2f = two next to each other, 2e = one at each end, 6r = six all round.
- **Pays:** `-` nothing, `T` tickets for the counter, `O` the prize falls out, `C` coins, `X` something shady.
- **Where:** B back street, M mall, S seaside, G game tower, P arcade bar. The first one is its home.
- **How often:** C common, U now and then, R rare, 1 = one in the whole city. Rules in [part 7](#7-what-the-code-needs).
- Looks and games are ours. Never copy a real cabinet, a character or a title.

### Screens and sticks

| #   | Machine             | Real size, mark         | Ours         | Players | Seen from above                                                       | Pays | Where | Often | Its game later                                               |
| --- | ------------------- | ----------------------- | ------------ | ------- | --------------------------------------------------------------------- | ---- | ----- | ----- | ------------------------------------------------------------ |
| 1   | Upright cabinet     | 0.56 x 0.64 x 1.8 V B1  | 1 x 1 x 1.8  | 1f      | Coloured box, lit screen strip, one red stick                         | -    | BMSGP | C     | A tiny game of 60 seconds. Our own ones, 3 or 4 to begin     |
| 2   | Fighting cabinet    | 0.86 x 0.84 x 1.9 S B2  | 1 x 1 x 1.8  | 2f      | Wide panel, one red and one blue stick, screen flashes on a hit       | -    | GBP   | C     | Hit, block, throw: rock, paper, scissors with timing         |
| 3   | Four-player cabinet | 0.92+ wide S B2         | 1.5 x 1 x 1.8 | 4f     | Wide panel, four sticks in four colours                               | -    | MBP   | U     | Walk right, beat everybody, together                         |
| 4   | Cocktail table      | 0.89 x 0.64 x 0.69 V B1 | 1 x 1 x 0.7  | 2e      | **The screen is the table top**: bright, with a glass on it           | -    | PB    | U     | A maze chase, seen straight from above. Looks perfect        |
| 5   | Back-to-back pair   |                         | 1 x 2 x 1.6  | 2e      | Two screens that look away from each other, a stool on both sides     | -    | G     | U     | The fight of 2, against another player you do not see        |
| 6   | Wall of small TVs   |                         | 3 x 1 x 2    | 4f      | Row of eight little lights and four stools                            | -    | GP    | R     | Four short games next to each other, best of all four wins   |
| 7   | Trackball cabinet   |                         | 1 x 1 x 1.5  | 1f      | A white ball as big as a head in the panel, it spins                  | T    | MB    | R     | Roll as fast as you can to escape a police car               |
| 8   | Giant cabinet       |                         | 2 x 2 x 3    | 2f      | Twice as big as all others, a red stick like a street post            | T    | MS    | R     | Number 1, but the stick needs two people                     |

### Rhythm

| #   | Machine           | Real size, mark          | Ours            | Players | Seen from above                                                    | Pays | Where | Often | Its game later                                       |
| --- | ----------------- | ------------------------ | --------------- | ------- | ------------------------------------------------------------------ | ---- | ----- | ----- | ---------------------------------------------------- |
| 9   | Dance stage       | 1.78 x 2.16 x 2.25 S B3  | 2 x 2.5 x 2.2   | 2f      | **Two pads of 3 x 3 tiles** that light up in turn, a bar behind it | -    | GM    | C     | Four arrows on the beat                              |
| 10  | Drum machine      | 1.20 x 1.26 x 2.04 S B4  | 1.5 x 1.5 x 2   | 2f      | Two big round drums, red and blue rim, they jump when hit          | -    | G     | U     | Two buttons: middle and edge                         |
| 11  | Turntables        |                          | 1.5 x 1 x 1.9   | 1f      | Two discs that turn, a row of white keys                           | -    | G     | R     | Seven lanes and a disc                               |
| 12  | Guitar machine    |                          | 1.5 x 1.5 x 2   | 2f      | Two guitars on stands, orange strip                                | -    | MP    | U     | Hold and strum. Smash it for extra points            |
| 13  | Round touch screen |                         | 1 x 1.5 x 2     | 1f      | Ring of eight lights, runs round like a clock                      | -    | G     | U     | Tap round the ring                                   |
| 14  | Karaoke box       |                          | 2 x 2 x 2.2     | 2f      | Glass cell with a sofa and a microphone, pink light                | -    | GP    | U     | Hold the note, then the glass breaks                 |

### Racing and riding

| #   | Machine             | Real size, mark          | Ours             | Players | Seen from above                                               | Pays | Where | Often | Its game later                                            |
| --- | ------------------- | ------------------------ | ---------------- | ------- | ------------------------------------------------------------- | ---- | ----- | ----- | --------------------------------------------------------- |
| 15  | Racing seat         | 1.14 x 2.13 x 2.36 V B1  | 1 x 2 x 2        | 1f      | Seat, round wheel, bright screen. Like half a car             | -    | MSGB  | C     | A race on **our own map**, with our own car physics       |
| 16  | Row of four racers  | 4 x the one above        | 4 x 2 x 2        | 4f      | Four seats in red, blue, yellow, green, one light bar         | -    | MG    | U     | The same with the crew. Cheap to make and best of all     |
| 17  | Motorbike           | 1.05 x 2.12 x 1.82 S B5  | 1 x 2 x 1.8      | 1f      | A real bike shape that leans left and right                   | -    | MSB   | U     | Lean instead of steer                                     |
| 18  | Moving pod          |                          | 2.5 x 2.5 x 2.2  | 1f      | An egg on legs that tilts, blue glow under it                 | -    | M     | R     | Flying, or getting away in a helicopter                   |
| 19  | Truck cab           |                          | 2 x 2 x 2.2      | 1f      | Big flat wheel, high seat, horn on top                        | T    | BM    | R     | Park a trailer backwards in 40 seconds                    |
| 20  | Jet ski             |                          | 1 x 2 x 1.6      | 1f      | White and orange ski, a blue mat with waves                   | -    | S     | U     | Slalom between buoys                                      |
| 21  | Bumper cars, small  |                          | 7 x 7 x 3        | 4r      | Black floor with a light edge, four round cars that drive     | T    | S     | R     | Real driving. Last one who is not hit wins                |

### Shooting

| #   | Machine           | Real size, mark          | Ours            | Players | Seen from above                                                   | Pays | Where | Often | Its game later                                       |
| --- | ----------------- | ------------------------ | --------------- | ------- | ----------------------------------------------------------------- | ---- | ----- | ----- | ---------------------------------------------------- |
| 22  | Light gun cabinet | 0.80 x 0.60 x 1.78 S B6  | 1 x 1 x 1.8     | 2f      | A red and a blue gun on hooks, white flash (slow)                 | -    | BMSGP | C     | Targets pop up, tap them. Do not hit the witness     |
| 23  | Shooting booth    | 1.68 x 2.44 x 2.46 S B6  | 2 x 2.5 x 2.4   | 2f      | Black tent with a bench, glow from the slit                       | -    | MG    | U     | As 22, and the bench shakes                          |
| 24  | Shooting gallery  |                          | 4 x 2.5 x 2.4   | 4f      | Row of tin ducks and cans that ride past, four rifles             | T    | S     | R     | Lead your aim. Good practice for the real thing      |
| 25  | Water guns        |                          | 3 x 2 x 2       | 4f      | Four chrome guns, four pipes with water that rises                | T    | S     | U     | Hold the jet on a clown. First to the top            |
| 26  | Ball cannon tower |                          | 2 x 2 x 2.2     | 4r      | Glass drum full of yellow balls that fly round                    | T    | M     | R     | Fill the bucket as it moves                          |

### Ticket games

| #   | Machine           | Real size, mark             | Ours           | Players | Seen from above                                                         | Pays | Where | Often | Its game later                                        |
| --- | ----------------- | --------------------------- | -------------- | ------- | ----------------------------------------------------------------------- | ---- | ----- | ----- | ----------------------------------------------------- |
| 27  | Hammer game       | 0.71 x 0.76 x 1.45 S B7     | 1 x 1 x 1.4    | 1f      | Five holes, heads that pop up, a soft hammer. Heads are policemen       | T    | MSB   | C     | Tap the hole. A 30 second reflex game                 |
| 28  | Alley roller      | 0.76 x 3.10 x 2.03 S B7     | 1 x 3 x 2      | 1f      | Long narrow lane with a hump, rings at the end, a ball that rolls       | T    | SM    | C     | One swipe: power and direction                        |
| 29  | Basketball        | 1.02 x 2.49 x 2.64 V B1     | 1 x 2.5 x 2.6  | 1f      | Orange balls roll down a net, a red ring that moves                     | T    | MSP   | C     | Swipe up on the beat. The ring moves faster           |
| 30  | Big wheel         | 1.17 x 0.81 x 2.67 S B8     | 1.5 x 1 x 2.6  | 1f      | Wheel in twelve colours. Lay it a bit flat, so you see it turn          | T    | MS    | C     | Pull, then hope. The first test of all prize code     |
| 31  | Light stopper     |                             | 1.5 x 1.5 x 2  | 4r      | Ring of lamps on top, one light runs round                              | T    | MSG   | C     | Press when the light is at the top                    |
| 32  | Ball drop         | 0.99 x 1.13 x 2.74 S B8     | 1 x 1 x 2.7    | 1f      | Turning disc with pots, white balls that fall                           | T    | M     | U     | Drop the balls into the pots as they pass             |
| 33  | Horse race, balls | 6.08 x 3.50 x 2.50 S B9, for 10 | 5 x 3 x 2.4 | 6f      | **Six horses in six lanes**, six stools, a cheering flag                | T    | S     | R     | Roll balls, your horse moves. Six players at once     |
| 34  | Ring toss table   |                             | 2 x 2 x 1      | 4r      | Hundred green bottle necks, a few gold ones                             | T    | S     | U     | Throw. The ring bounces more than you like            |
| 35  | Boxing machine    | 0.71 x 1.24 x 2.26 V B1     | 1 x 1.5 x 2.2  | 1f      | Red ball on an arm that hangs and swings back                           | T    | BPS   | C     | Hold and let go. Uses the punch of L3                 |
| 36  | Arm wrestler      |                             | 1.5 x 1 x 1.5  | 1f      | A steel arm on a table, bent chair, a face that laughs                  | T    | PB    | R     | Tap fast. It cheats when you are ahead                |
| 37  | Strength tower    |                             | 1 x 1.5 x 4    | 1f      | Round plate, hammer, a row of lamps up a pole                           | T    | S     | U     | Hit when the bar is full                              |

### Claws and other prize machines

| #   | Machine            | Real size, mark          | Ours            | Players | Seen from above                                                       | Pays | Where | Often | Its game later                                                       |
| --- | ------------------ | ------------------------ | --------------- | ------- | --------------------------------------------------------------------- | ---- | ----- | ----- | -------------------------------------------------------------------- |
| 38  | Claw machine       | 0.77 x 0.88 x 1.84 V B10 | 1 x 1 x 1.9     | 1f      | **Glass roof: you see the claw and the toys**. Our view is made for it | O    | MSGBP | C     | Move over the prize, drop. We look down, so aiming is fair           |
| 39  | Double claw        | 1.68 x 0.88 x 1.97 S B11 | 2 x 1 x 1.9     | 2f      | Two claws, two colours, white frame                                   | O    | GMS   | C     | Same, with a bar to push the prize over                              |
| 40  | Giant claw         |                          | 2.5 x 2.5 x 3   | 1f      | Claw as big as a car wheel, a bear as big as you                      | O    | MS    | R     | Carry the bear home. It takes a car seat                             |
| 41  | Sweets scoop       |                          | 1.5 x 1.5 x 1.5 | 4r      | Round, turning floor full of coloured dots, small shovels             | O    | GS    | U     | Scoop, then drop on the pusher                                       |
| 42  | Stacker            | 0.73 x 0.77 x 2.00 S B8  | 1 x 1 x 2       | 1f      | Row of blue blocks that slides, prizes behind glass                   | O    | MGB   | U     | Stop the block exactly above the last one                            |
| 43  | Key machine        |                          | 1 x 1 x 1.9     | 1f      | A key on a rail and nine small lit windows                            | O    | MB    | U     | Push the key in the hole. Bad tolerance                              |
| 44  | Cut the string     |                          | 1 x 1 x 1.9     | 1f      | Prizes hang on threads, small scissors                                | O    | G     | U     | Snip three threads with two snips                                    |
| 45  | Capsule wall       |                          | 2 x 0.5 x 1.5   | 2f      | Twelve small round domes full of coloured balls                       | O    | GMS   | C     | Turn, get a capsule. A set of 12 to collect                          |

### Coins

| #   | Machine           | Real size, mark          | Ours             | Players | Seen from above                                                          | Pays | Where | Often | Its game later                                                  |
| --- | ----------------- | ------------------------ | ---------------- | ------- | ------------------------------------------------------------------------ | ---- | ----- | ----- | --------------------------------------------------------------- |
| 46  | Single pusher     |                          | 1 x 1 x 1.9      | 1f      | Gold shelf that slides out and back, a watch on top                      | C, X | BS    | C     | Drop a coin at the right moment. The best first game            |
| 47  | Round pusher      | 1.96 x 1.76 x 2.30 S B12 | 2 x 2 x 2.2      | 6r      | **Gold ring with six windows**, a lamp turns on top                      | C, X | SM    | C     | Six people push the same heap. You can steal a neighbour's drop |
| 48  | Penny carousel    |                          | 4 x 4 x 2.4      | 12r     | The same, twelve sides, a striped roof with the middle open              | C, X | S     | R     | The big one. Bills, watches and one car key on the coins        |
| 49  | Medal train       |                          | 4 x 3 x 2.2      | 8r      | A toy train rides round a heap of medals and tips more on it             | C    | G     | 1     | Load the train with medals until it falls over                  |
| 50  | Fruit machine     |                          | 1 x 1 x 1.8      | 1f      | Three reels behind a yellow strip, a stool                               | C    | SBP   | C     | See slots in part 4                                             |

A real pusher keeps the coins that fall in hidden gaps at the sides. That is the profit (V B13). Prizes are
laid on top to tempt you (V B13). In a real claw machine the owner sets how many plays it takes. Before
that number the claw gets less power (V B10). **For the game: show the sides, and let the claw be weak
in a way you can learn** (I).

### Tables, tins and lanes

| #   | Machine             | Real size, mark             | Ours             | Players | Seen from above                                                       | Pays | Where | Often | Its game later                                      |
| --- | ------------------- | --------------------------- | ---------------- | ------- | --------------------------------------------------------------------- | ---- | ----- | ----- | --------------------------------------------------- |
| 51  | Air hockey          | 1.22 x 2.29 S B14           | 1.5 x 2.5 x 0.9  | 2e      | **White ice, red and blue mallet, a puck that glides**, score arch    | T    | MSGP  | C     | Two players, top view: finished design. Build early |
| 52  | Pinball             | 0.71 x 1.42 x 1.95 V B1     | 1 x 1.5 x 1.9    | 1f      | Glass top full of lamps, a steel ball, a bright back glass            | -    | PBSM  | C     | Real pinball from above. Two buttons                |
| 53  | Giant pinball       |                             | 2 x 3 x 2.4      | 2f      | Twice as big, ball like an orange                                     | -    | P     | 1     | Two players, one flipper each                       |
| 54  | Pool table          | 1.18 x 2.10 x 0.83 S B15    | 1.5 x 2.5 x 0.8  | 2r      | Green, six holes, coloured balls                                      | -    | PB    | C     | Aim line and power. Bet on it                       |
| 55  | Table football      |                             | 1 x 1.5 x 0.9    | 4r      | Green field, eight silver rods with little men                        | -    | PMB   | C     | Hold a rod, slide and turn                          |
| 56  | Dart machine        | 0.76 x 0.60 S B16           | 1 x 0.5 x 2.2    | 2f      | Lit ring at the wall, a line on the floor 2.5 m away                  | -    | PB    | U     | Wobbling aim. Worse after a beer (L2)               |
| 57  | Short bowling lanes | duckpin 9.2 m long S B17    | 3 x 9 x 1.5      | 4f      | Two shiny lanes, ten white pins, gutters with light                   | T    | MP    | R     | Swipe with curve. The long hall gets real lanes     |

### Shady ones of our own (I)

| #   | Machine                | Ours          | Players | Seen from above                                                                                 | Pays | Where | Often | Its game later                                                                             |
| --- | ---------------------- | ------------- | ------- | ----------------------------------------------------------------------------------------------- | ---- | ----- | ----- | ------------------------------------------------------------------------------------------ |
| 58  | Evidence Locker        | 1 x 1 x 1.9   | 1f      | Claw machine with yellow tape. In it: brown bags with numbers, one shape that is clearly a pistol | X    | B     | R     | A claw. The bag tells you nothing. Sometimes it is a sandwich                              |
| 59  | Pick the Lock          | 1 x 1 x 1.6   | 1f      | A real safe door with a dial that turns, green and red lamp                                     | X    | BG    | R     | Safe cracking. What you learn helps with real safes                                        |
| 60  | The Widow's Pusher     | 2 x 2 x 2     | 4r      | A pusher with rings, gold teeth, bullets and **one grenade with its pin in**                    | C, X | B     | 1     | Push the grenade off and it is yours. Tilt the machine and it is everybody's               |

More ideas for later (I): **Hit and Run** (hammer game with little cars), **Lie Detector** (a photo booth
that prints a false ID, needed for a mission), **Get Away** (racing seat with a trunk that opens: your
prize for a record is a real car, behind the arcade).

### Not a game, but it must be there

| Thing          | Real size, mark          | Ours            | Seen from above                         |
| -------------- | ------------------------ | --------------- | --------------------------------------- |
| Change machine | 0.62 x 0.41 x 1.50 S B16 | 1 x 0.5 x 1.6   | Yellow front, `$` in light              |
| Prize wall     |                          | 3 x 0.5 x 2.2   | Bears, boxes, a scooter, all in colours |
| Prize case     |                          | use `glasscase` | Small shiny things                      |
| Ticket eater   |                          | 1 x 1 x 1.6     | Paper strip that disappears in a mouth  |
| Photo booth    | not found                | 1.5 x 1 x 2     | Curtain, a pair of feet, a white flash  |
| Love tester    | 0.61 x 0.56 x 2.13 S B16 | 1 x 1 x 2.1     | Hand shape, row of pink lamps           |

## 3. Prizes, for later

Real numbers: a ticket is worth about one cent (S B18). The guide pays back 25% of the money in prizes, from
15% on skill games to 40% on the simplest (V A6). In Japan one prize may be worth about 1,000 yen (S B19).

**Ours (I):** a play costs $1 to $5. 10 tickets are $1. Prizes lie between a snack ($5) and a shotgun ($900).

| Tickets | Normal                                                             | Value     | Shady, "ask Ray in the back"                                         | Value       |
| ------- | ------------------------------------------------------------------ | --------- | -------------------------------------------------------------------- | ----------- |
| 10 to 50 | Sweets, plastic spider, sticky hand, whistle                      | $1 to 5   | A key. Nobody says of what                                           | $5 or a lot |
| 100     | Sunglasses, ugly cap, lighter                                      | $10       | Knuckles, spray can, screwdriver "for a friend"                      | $15 to 40   |
| 300     | Small bear, water gun, lava lamp                                   | $30       | False number plates: the police need longer to know you              | $60         |
| 800     | Big bear, record player, neon sign for your safehouse              | $80       | Box of bullets, smoke bomb                                           | $60 to 120  |
| 2,000   | Scooter, toaster, small TV                                         | $200      | Police radio, vest with one hole in it                               | $220 to 350 |
| 5,000   | Your own arcade cabinet for the safehouse                          | $500      | Pistol with a scratched number, two grenades                         | $400 to 600 |
| 15,000  | Gold sneakers, moped                                               | $1,500    | Something you find nowhere else: gold flare gun, bear with a bomb in it | no price |

- **You can only win some things here** (L6). Give each arcade one unique prize in its counter. Then there
  is a reason to come back to that one.
- Make the shady list appear only after a while: 500 tickets spent, or the right word (I).
- A robbery fits too: the coin room, and the machines themselves (as L7) (I).

## 4. Casinos

### Real sizes

| Place                            | Floor                                 | Machines and tables                               | Machines per table (M) | Mark       |
| -------------------------------- | ------------------------------------- | ------------------------------------------------- | ---------------------- | ---------- |
| Shop or bar, Nevada              |                                       | At most 15, no tables. Convenience store usually 7 | -                     | S C1       |
| Pub, New South Wales             |                                       | At most 30. Off from 4:00 to 10:00                | -                      | S C3, V C2 |
| Bar, Amsterdam                   |                                       | At most 2                                         | -                      | V A4       |
| Small casino, Britain, by law    | 500 m² of tables, 250 m² without play | At most 80, and 2 per table                       | 2                      | V C4       |
| Large casino, Britain, by law    | 1,000 m² of tables, 500 m² without play | At most 150, and 5 per table                    | 5                      | V C4       |
| Breda, Netherlands               |                                       | 543 and 33 tables                                 | 16                     | S C5       |
| Crown Melbourne                  | about 20,400 m²                       | about 2,600 and 540 tables                        | 5                      | S C6       |
| MGM Grand, Las Vegas             | about 15,900 m²                       | about 2,500 and 139 tables                        | 18                     | S C6       |

- Space per slot, with its aisle: 3.3 m² in the old days, about 4.6 m² now (S C7).
- In New Jersey the slots may take at most 90% of the floor (V C8).
- **Staff at the tables**, Massachusetts (V C9): 1 dealer at most games, 3 at craps and big baccarat, plus a
  boxman at craps. One floor boss per 6 ordinary tables. A pit boss sees at most 24 tables, all in view.
- A row of Dutch casinos is open from 12:00 to 3:00 (S C5). Las Vegas has no closing time (common knowledge).

### Four levels (I, built from the numbers above)

|                      | 1. Back room                                                     | 2. Slot hall                                                           | 3. City casino                                                        | 4. Grand resort                                                                         |
| -------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Feel                 | A bare lamp over a table. Smoke                                  | Worn carpet, no clock, free bad coffee                                 | Neon outside, green tables, a loud middle                             | Marble, chandelier, fountain, velvet rope                                               |
| Room                 | 7 to 10 x 8 to 12 m                                              | 12 to 20 x 14 to 22 m                                                  | 28 to 40 x 22 to 30 m                                                 | 50 to 64 x 36 to 48 m                                                                   |
| Tables               | 2: poker, and dice or blackjack                                  | 0 to 2: blackjack, a robot roulette                                    | 6 to 9                                                                | 14 to 18, of which 3 in a high room                                                     |
| Slots                | 0 to 3                                                           | 24 to 44                                                               | 45 to 70                                                              | 90 to 130                                                                               |
| Guests               | 4 to 8, all sitting                                              | 6 to 14, far apart                                                     | 18 to 34                                                              | 35 to 60                                                                                |
| Staff                | 1 dealer, 1 lender                                               | 1 cashier, 1 with the keys                                             | 6 dealers, 1 pit boss, 2 at the cage, 2 bar                           | 12 to 16 dealers, 2 pit bosses, 4 cage, 4 bar, 2 waiters                                 |
| Guards               | 1 at the door, armed                                             | 1, asleep until 18:00                                                  | 3: door, cage, floor                                                  | 6 to 8, and men in suits nobody employs                                                 |
| Money                | A cigar box and a safe                                           | Barred window, safe                                                    | Cage with 2 windows, count room behind it                             | Cage with 4 windows, corridor, vault below (later)                                      |
| Bar                  | A crate of beer                                                  | Coffee machine, drinks machine                                         | Bar of 6 to 8 m with bartop poker                                     | Round bar in the middle, 8 x 8 m, and a restaurant                                      |
| Floor                | Concrete with a rug                                              | Brown carpet with a pattern that hides everything                      | Dark red with gold border                                             | Cream marble paths, blue carpet in the pits                                             |
| Light                | One warm circle, the rest dark                                   | Purple and yellow from the machines                                    | Warm, a spot over each table                                          | Bright gold, cool white in the lobby                                                    |
| Per city             | 3                                                                | 3                                                                      | 2                                                                     | 1, or 2 on a big map: downtown and rich side                                            |
| Zones                | Poor side, industry, waterfront                                  | Poor side, suburbs, waterfront                                         | Downtown, leisure coast                                               | Downtown, rich side, leisure coast                                                      |
| Building             | Behind a dull shop front: brick-block, tenement, wash-block      | strip-mall, diner, brick-block                                         | `casino` as it is                                                     | **New** design `casino-resort`, plot of 70 x 60 m or more                               |

### Rules for the plan (I)

1. **From the door you see light and a winner, not the way out.** Level 3 and 4: the main aisle bends once.
2. Order from the street: noisy slots, bar, tables in the middle, cage far from the door, high room behind it.
3. **Main aisle** 3 m at levels 3 and 4, 2 m at level 2. Between two rows of slots with stools 2 m.
4. **A pit** is 4 to 6 tables round an inside space for staff. Dealers stand inside, players outside. The pit
   boss has a small desk in the middle. A rope closes the inside.
5. Slots stand in blocks of 4 to 8, back to back, and along the walls. One block in four is a **ring** of 6
   with a big sign on top. Not one long row: that is also a line of fire.
6. The cage is seen from everywhere. Behind it one door, then the count room.
7. Two public ways out and one for staff. Low things between door and cage, for cover, as in 31.
8. No clock, no windows on the gaming floor. Joke: the only clock is wrong.

**Plan of a slot hall, 16 x 16 m inside.** `S` slots, `R` robot roulette for 8, `G` cashier behind bars,
`b` small bar, `o` toilets.

```text
####BBB###########################
#.........KKKK#..XX....#....oooo.#
#.............#........#.........#
###ddd###########ddd#######ddd####
#............G...........f.......#
#............GGGGGTTGGGGGG.......#
#................................#
#SS...SSSSSSSS......SSSSSSSS...SS#
#SS...SSSSSSSS......SSSSSSSS...SS#
#SS............................SS#
#SS............................SS#
#SS...SSSSSSSS......SSSSSSSS...SS#
#SS...SSSSSSSS......SSSSSSSS...SS#
#SS............................SS#
#...RRRRRR...............bbbbbbb.#
#...RRRRRR...............b.......#
#...RRRRRR...............b.......#
#................................#
#=============DDDD===============#
```

### Outside, seen from above (I)

| Level | By day                                                                                    | At night                                                                                              |
| ----- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1     | A dull shop with paper on the window. One man on a chair. Too many good cars in the alley | One red bulb over the back door. No sign. The man on the chair is still there                         |
| 2     | Flat roof with stains, a tall sign with dead letters, half empty car park                 | Yellow bulbs run round the edge of the roof, two are broken. Light falls out of the door              |
| 3     | Canopy, red carpet, taxis in a row, light tower, glass dome                               | Chasing lamps along the canopy, the dome glows, a light beam from the tower, letters on the roof      |
| 4     | Round drive with a fountain, palms, valets, pool on the roof, long cars                   | Fountain lit in changing colours, gold edge on every floor, two slow light beams, a crowd at the door |

### Tables

Real sizes are of the table alone. **Ours is with the stools**, and only the table itself blocks you, as
`cafe` works now. House edge = the part of a bet the house keeps on average. All V D1 with the best
play, unless marked.

| #   | Table              | Real size, mark                  | Ours           | Seats and dealers | Colour from above                                                             | How it works                                                     | House edge                                          | Level   |
| --- | ------------------ | -------------------------------- | -------------- | ----------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- | ------- |
| 1   | Blackjack          | 1.83 to 2.13 x 1.07 to 1.22 S D2 | 2.5 x 2 x 0.9  | 6, 1              | **Green half circle**, straight side to the dealer                            | Closer to 21 than the dealer, not over it                        | 0.28% with kind rules and perfect play, 0.75% in practice | 1 to 4 |
| 2   | Roulette           | 2.44 to 2.74 x 1.22 S D2         | 3 x 2 x 0.9    | 7, 1              | Long green cloth with red and black squares, **wooden wheel that turns**      | Bet on where the ball stops                                      | One zero 2.70%, two 5.26%. Three 7.69% (V D3)       | 3, 4    |
| 3   | Craps              | 3.35 to 4.27 x 1.22 to 1.37 S D2 | 4 x 2.5 x 1    | 12 standing, 4    | **Long bath tub**, high wooden edge, two dice that fly                        | Throw two dice, bet on the total                                 | Pass 1.41%. Any seven 16.67%                        | 3, 4    |
| 4   | Mini baccarat      | 1.83 x 1.22 S D2                 | 2.5 x 2 x 0.9  | 7, 1              | Half circle, **blue**                                                         | Player or banker: who is closer to 9                             | Banker 1.06%, player 1.24%, tie 14.36%              | 3, 4    |
| 5   | Big baccarat       | 2.44 to 3.66 long S D2           | 4 x 2.5 x 0.9  | 12, 3             | Long **wine red** kidney shape with gold numbers, behind a rope               | The same, only for people with drivers                           | The same                                            | 4       |
| 6   | Poker              | 2.34 to 2.64 x 1.12 S D4         | 3 x 2 x 0.8    | 9, 1              | **Oval**, dark rim, chips in the middle                                       | Against each other. The house takes a part of the pot            | None. Takes 5 to 10%, up to a limit (S D5)          | 1, 3, 4 |
| 7   | Three card poker   | 2.13 x 1.22 S D4                 | 2.5 x 2 x 0.9  | 6, 1              | Half circle, **purple**                                                       | Your three cards against the dealer's three                      | 3.37% of the first bet                              | 3, 4    |
| 8   | Caribbean stud     |                                  | 2.5 x 2 x 0.9  | 6, 1              | Half circle, turquoise, a slot with a light at each seat                      | Five cards against the dealer, no draw, a big pot runs along     | 5.22%                                               | 3       |
| 9   | Let it ride        |                                  | 2.5 x 2 x 0.9  | 6, 1              | Half circle, orange, three round marks per seat                               | Take back part of your bet, or let it ride                       | 3.51%                                               | 3       |
| 10  | Casino war         |                                  | 2 x 2 x 0.9    | 5, 1              | Small half circle, army green                                                 | One card each, high card wins                                    | 2.88%                                               | 2, 3    |
| 11  | Pai gow poker      | 1.83 x 1.22 S D4                 | 2.5 x 2 x 0.9  | 6, 1              | Half circle, **yellow**, a dice cup under a dome                              | Split seven cards in two hands, win both                         | 1.46%                                               | 3, 4    |
| 12  | Pai gow tiles      |                                  | 2.5 x 2 x 0.9  | 6, 1              | Dark green, black dominoes in stacks                                          | The same idea with 32 dominoes                                   | 1.50%                                               | 4       |
| 13  | Sic bo             | 2.40 x 1.50 x 0.80 S D6          | 3 x 2 x 0.8    | 8 standing, 2     | **The cloth lights up from below**: a grid of dice pictures                   | Three dice under a dome, bet on what shows                       | 2.78 to 33.33%                                      | 3, 4    |
| 14  | Dragon tiger       |                                  | 2.5 x 2 x 0.9  | 7, 1              | Half red, half gold                                                           | One card for the dragon, one for the tiger. Bet on one           | 3.73% (V D7)                                        | 3, 4    |
| 15  | Money wheel        | wheel 1.22 to 1.83 wide S D4     | 2.5 x 2.5 x 2.6 | 8 standing, 1    | **Huge wheel in 54 stripes**, laid a bit flat, small table before it          | Bet on the picture where it stops                                | 11.11 to 24.07%                                     | 2 to 4  |
| 16  | Two-up ring        | not found                        | 5 x 5 x 0.3    | 14 round it, 1    | Round sand floor, a crowd, **two coins that fly up**                          | Australian. Two coins: both heads or both tails                  | 3.125% (V D8)                                       | 1, 3    |
| 17  | Dice in the corner |                                  | 1.5 x 1.5 x 0.1 | 5 kneeling, 0    | A blanket at a wall, dice, notes under a brick                                | Street craps against each other                                  | None, but the dice are his                          | 1       |

The first builds are 1, 2, 3, 6 and 15. The half circle (1, 4, 7 to 12, 14) is one drawing in other colours.

### Slot machines

Real slots in Nevada kept this much of the bets in 2025 (V E1, a tracker of the state's figures): 1 cent
machines 9.09%, 25 cents 7.58%, 1 dollar 6.37%, all together 7.13%. One list gives slots 2 to 15% (V D1).

| #   | Slot                | Real size, mark             | Ours            | Seats | Colour from above                                                    | How it works                                            | House edge                                   | Level    |
| --- | ------------------- | --------------------------- | --------------- | ----- | -------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------- | -------- |
| 1   | One-armed bandit    | 0.58 x 0.56 x 1.32 S E2     | 1 x 1 x 1.5     | 1     | **Chrome box, red ball on an arm** that goes down                    | Three reels, one line                                   | 6.37% on a 1 dollar machine, as a guide      | 1 to 4   |
| 2   | Video slot          | 0.69 x 0.70 x 1.70 S E2     | 1 x 1 x 1.7     | 1     | Two screens in one colour per theme, lamp on top                     | Five reels, many lines, free spins                      | 9.09% on 1 cent machines, as a guide         | 2 to 4   |
| 3   | Curved giant        | 0.69 x 0.82 x 2.19 S E2     | 1 x 1.5 x 2.2   | 1     | High bright bow, a chair with speakers                               | The same, louder                                        | As above                                     | 3, 4     |
| 4   | Low slant           | 1.0 to 1.27 high S E2       | 1 x 1 x 1.1     | 1     | **Low**: you see the whole screen from above. Good at the main aisle | Reels at knee height, a good chair                      | As above                                     | 3, 4     |
| 5   | Bartop poker        | 0.70 x 0.54 x 0.73 S E2     | in the bar, 1 m | 1     | Blue square in the bar top beside a glass                            | Keep some of five cards, draw again                     | 0.46% with the best pay table, perfect play (V D1) | 2 to 4, bars |
| 6   | Jackpot ring        |                             | 4 x 4 x 3       | 6     | Six slots round a pole with a turning gold crown, one shared number  | Every bet feeds one pot                                 | not found                                    | 3, 4     |
| 7   | Wheel slot          |                             | 1 x 1 x 2.6     | 1     | Slot with a small wheel of colours on its head                       | Three signs and the wheel spins                         | not found                                    | 3, 4     |
| 8   | Pokie               |                             | 1 x 1 x 1.6     | 1     | Australian: dark cabinet, red and gold, stool. In rows of 5          | As the video slot                                       | not found for Australia                      | 2, pubs  |
| 9   | Fruit machine       |                             | 1 x 1 x 1.8     | 1     | British: yellow and red, dozens of lamps in a trail                  | Three reels, then hold and nudge along a trail          | not found                                    | 2, arcades |
| 10  | Keno machine        |                             | 1 x 1 x 1.2     | 1     | Grid of 80 little lights                                             | Pick numbers, 20 are drawn                              | Live keno 25 to 29% (V D1)                   | 2        |
| 11  | Pachinko            | 0.52 wide, 0.81 high S E3   | 0.5 x 1 x 1.9, in rows of 6 | 1 | **Rows like a train**, trays with silver balls                 | Balls fall between pins, you turn a knob                | not found                                    | 2, game tower |
| 12  | Robot roulette      | 2.61 x 2.61 x 0.85 S D6     | 3 x 3 x 1       | 8     | Glass dome with a wheel in the middle, eight lit desks round it      | Roulette with nobody there                              | By its zeros: 2.70 or 5.26%                  | 2 to 4   |
| 13  | Mechanical derby    | not found                   | 4 x 3 x 1.2     | 10    | Oval track under glass, five tin horses that run                     | Bet on two horses                                       | not found                                    | 4, one   |
| 14  | The Taxman (ours)   |                             | 1.5 x 1.5 x 2.4 | 1     | A brass man at a desk who takes your coin with his own hand          | Pull. He takes a third of what you win                  | He decides                                   | 1, one   |

Tell the player the edge. A small brass plate, "This machine keeps 9 of every 100", is funny and fair (I).

## 5. Strip clubs

The look is **neon, haze, velvet and slow light**. Dancers wear a sequin outfit, a jacket and hat, or a
costume. No nudity, no touching, no private room you can enter. All staff, dancers and guests are adults,
and the doorman checks everybody's ID, also that of the player: a good joke (I).

### What is real

- The stage is the middle of it all, often a runway into the room. Seats stand right at its edge. Big clubs
  have small extra stages, and dancers move on with each song (V F1).
- The bar is the second thing you see. A DJ calls the names. At the door there is a booth for the entry fee (V F1).
- Small clubs can be one room with a stage somebody made and plain stools. Smart ones have armchairs,
  balconies and food (V F1).
- The dressing room is only for dancers and staff. In some clubs a "house mom" looks after them (V F1).
- Stage 0.45 to 0.9 m high, pole about 50 mm thick (S F2).
- Dancers often pay the club to work, $20 to $200 a shift (S F2). Something for a mission: burn that book (I).
- The biggest in Las Vegas has about 6,600 m² and three main stages (S F3). Another has 2,500 m², of
  which the main room 370 m² (S F3). Some there never close (S F3).
- In America such a club must often keep a distance from schools and homes (V F1). A figure of about 300 m
  is only in one weak source (S F4).

### Three levels (I)

|               | 1. Dive bar                                                    | 2. Night club                                                       | 3. Smart club                                                                     |
| ------------- | -------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Room          | 9 to 13 x 12 to 18 m                                           | 14 to 22 x 18 to 26 m                                               | 22 to 32 x 24 to 34 m                                                             |
| Stage         | 3 x 3 m in a corner, one pole, one colour of lamp              | Runway 3.5 x 7 m, two poles, lit edge                               | Round stage 6 m wide, pole, two small ones, curtain, lights that move             |
| Seats         | 8 stools, 3 wobbly tables                                      | 12 at the edge, 8 round booths                                      | 16 armchairs, 10 velvet booths, a raised ring behind a rail                       |
| Bar           | 4 m, beer                                                      | 7 m, mirror wall                                                    | Round, 6 x 6 m, champagne tower                                                   |
| Dressing room | A curtain and one mirror                                       | 4 x 5 m, four mirrors with bulbs                                    | 6 x 7 m, eight mirrors, racks, a sofa, the house mom                              |
| Private part  | None                                                           | A rope and a curtain. Closed                                        | Balcony with a guard. Mission talk happens there                                  |
| People        | 1 dancer, 1 at the bar, 1 at the door, 2 to 6 guests           | 3 dancers, 2 bar, DJ, 2 doormen, 8 to 18 guests                     | 5 dancers, 3 bar, DJ, 2 waiters, 4 guards, 14 to 28 guests                        |
| Outside, day  | Painted black windows, crates, one motorbike                   | Dark box, closed doors, a cleaner with a bucket                     | White front, box trees, valet desk                                                |
| Outside, night | A pink arrow that flickers slowly, half a word                | Neon legs that swap between two poses, a queue, red carpet          | Thin gold line round the roof, long cars, doormen with earpieces. Hardly any neon |
| Zones         | Industry, poor side, countryside                               | Downtown, leisure coast, waterfront                                 | Downtown, rich side edge                                                          |
| Building      | roadhouse, warehouse, strip-mall                               | `night-club`, needs a shop part                                     | theatre, or `night-club` with a new front                                         |
| Per city      | 2                                                              | 2                                                                   | 1                                                                                 |

The neon legs are only legs with boots, as a sign, two pictures that change every 1.2 s.

**Plan of a small night club, 14 x 17 m inside.** `s` stage, `P` pole, `u` stools, `H` booths, `C` bar,
`b` bottles, `j` DJ, `m` mirrors in the dressing room. Dancers reach the stage from the dressing room
without crossing the room. Real clubs want that too (S F4).

```text
###BBB########################
#......KK#mmmmmmmm.#....oo...#
#........#.........#.........#
##ddd######ddd########ddd#####
#.........#...#..............#
#........sssssss.............#
#HH......sssssss...........HH#
#HH......sssPsss...........HH#
#HH....u.sssssss.u.........HH#
#HH....u.sssPsss.u.........HH#
#......u.sssssss.u...........#
#........u.u.u.u.............#
#............................#
#............................#
#CCCCCCCCCTTCC...........jj..#
#............f...........jj..#
#bbbbbbbbbbbbb...............#
#............................#
#===================DDDD=====#
```

### A dancer without a new system (I)

Three poses on a loop: walk the runway, one hand on the pole while going round it, a bow. The body goes round
the pole on a circle of 0.6 m, one turn in 4 s. Every 40 s the next one comes from the dressing room and this
one leaves. That is a path, a circle and the `walk` pose. No bone animation is needed.

## 6. Where, when and what they are called

Our day shows 06:00 to 22:30 (see [34](34-day-and-night.md)). A place that opens at 22:00 would never be
seen. So the hours below are earlier than in real life, on purpose (I).

| Kind               | Per city | Zones, most first                        | Open (I)       | Busy         |
| ------------------ | -------- | ---------------------------------------- | -------------- | ------------ |
| Back-street arcade | 5        | Poor side 3, waterfront 1, industry 1    | 10:00 to 02:00 | From 18:00   |
| Mall arcade        | 2        | In malls: suburbs, downtown              | 09:00 to 22:00 | 12:00, 17:00 |
| Seaside arcade     | 3        | Leisure coast 2, waterfront 1            | 10:00 to 23:00 | 11:00 to 20:00 |
| Game tower         | 2        | Downtown, leisure coast                  | 10:00 to 24:00 | From 17:00   |
| Arcade bar         | 2        | Downtown, waterfront                     | 14:00 to 02:00 | From 18:00   |
| Casino 1           | 3        | Poor side 2, industry or waterfront 1    | 16:00 to 06:00 | From 20:00   |
| Casino 2           | 3        | Poor side, suburbs, waterfront           | 10:00 to 04:00 | All day, slow |
| Casino 3           | 2        | Downtown, leisure coast                  | Always         | From 18:00   |
| Casino 4           | 1 or 2   | Downtown, rich side                      | Always         | From 19:00   |
| Club 1             | 2        | Industry, poor side or countryside       | 14:00 to 02:00 | From 20:00   |
| Club 2             | 2        | Downtown, leisure coast                  | 17:00 to 04:00 | From 20:00   |
| Club 3             | 1        | Downtown or rich side                    | 18:00 to 04:00 | From 20:00   |

A city without a leisure coast gives those to the waterfront, then to downtown. No club beside a school,
hospital or church: at least 100 m (I).

### Names

One web search per name on 2026-12-24, **all names in this table were searched**. `0` = nothing with that
name. `n` = the words exist, see below. This is **not a trademark check**. The search often split the
words. **The slogans were not searched.** Signs have at most 11 letters from our font.

| Kind               | Name                    | Sign        | Slogan                                           | Check |
| ------------------ | ----------------------- | ----------- | ------------------------------------------------ | ----- |
| Back-street arcade | The Joystick-Up         | JOYSTICK-UP | Hands where the buttons are.                     | 0     |
| Back-street arcade | Press Start to Confess  | CONFESS     | Everybody talks after three lives.               | 0     |
| Back-street arcade | Dime & Punishment       | DIME        | Do the crime. Insert a dime.                     | n     |
| Back-street arcade | Token Effort            | TOKENS      | We tried. Slightly.                              | n     |
| Mall arcade        | Prize Suspect           | SUSPECT     | The bear did it.                                 | 0     |
| Mall arcade        | Ticket to Lie           | TICKETS     | Four hundred tickets. One rubber spider.         | 0     |
| Mall arcade        | Score Losers            | LOSERS      | Second place pays too.                           | n     |
| Seaside arcade     | The Penny Dropped       | PENNY DROP  | And stayed on the edge.                          | 0     |
| Seaside arcade     | Pushover Palace         | PUSHOVER    | One more coin will do it.                        | 0     |
| Seaside arcade     | Tuppence Worse Off      | TUPPENCE    | Sun, sand and small losses.                      | 0     |
| Game tower         | Catch & No Release      | CATCH!      | The claw is only shy.                            | 0     |
| Game tower         | Crane of Evidence       | EVIDENCE    | Do not touch. Grab.                              | 0     |
| Game tower         | Grabbed & Bagged        | GRABBED     | Seven floors. No refunds.                        | 0     |
| Arcade bar         | Pints & Penalties       | PINTS       | Drink up. Level down.                            | 0     |
| Arcade bar         | Drunk & Reloaded        | RELOADED    | Same again. And another beer.                    | 0     |
| Arcade bar         | Tilt & Disorderly       | TILT        | Do not kick the machines. Or the barman.         | n     |
| Casino 1           | Nobody's Basement       | (no sign)   | You were never here.                             | 0     |
| Casino 1           | Definitely Not a Casino | BOOK CLUB   | We read cards.                                   | 0     |
| Casino 1           | Fold & Sons             | FOLD & SONS | Laundry upstairs. Laundering down.               | 0     |
| Casino 1           | The Fruit Cellar        | FRUIT       | Fresh cherries, three in a row.                  | 0     |
| Casino 2           | Three Sad Lemons        | 3 LEMONS    | So close. Every time.                            | 0     |
| Casino 2           | Mattress Money          | MATTRESS    | It was not doing anything there anyway.          | 0     |
| Casino 2           | Slot in the Dark        | SLOTS       | What time is it? Exactly.                        | 0     |
| Casino 3           | The Rigged Moon         | RIGGED MOON | Everybody howls in the end.                      | 0     |
| Casino 3           | The Full Louse          | FULL LOUSE  | Two pairs of eyes on every table.                | 0     |
| Casino 3           | The Golden Handcuff     | GOLDEN      | You can leave whenever we like.                  | n     |
| Casino 4           | The Embezzagio          | EMBEZZAGIO  | Watch the fountain. Not your wallet.             | 0     |
| Casino 4           | The Venalian            | VENALIAN    | Everybody has a price. Ours is per night.        | 0     |
| Casino 4           | The Laundered Palm      | LAUNDERED   | Clean rooms. Cleaner money.                      | 0     |
| Club 1             | The Dented Pole         | DENTED POLE | It was like that when we got here.               | 0     |
| Club 1             | Slippery When Broke     | TOO BROKE   | One drink minimum. One tooth minimum.            | 0     |
| Club 1             | The Dropped Charges     | DROPPED     | Nobody pressed them. Nobody pressed anything.    | 0     |
| Club 2             | Tassels & Hassles       | TASSELS     | Free entry. The exit costs you.                  | 0     |
| Club 2             | Legal Briefs            | BRIEFS      | Short, and hard to argue with.                   | 0     |
| Club 2             | Chez Regret             | REGRET      | See you tomorrow. Tell nobody.                   | 0     |
| Club 3             | Silk & Subpoena         | SUBPOENA    | You have been served. Champagne.                 | 0     |
| Club 3             | Undisclosed Assets      | UNDISCLOSED | Declare nothing.                                 | 0     |
| Club 3             | The Gilded Alias        | ALIAS       | Every guest is called Mister Smith.              | 0     |

**Notes on the `n` names (S).** Dime & Punishment was a talk and podcast in Berlin. Token Effort is a trophy
in a video game and a blog post. Score Losers was a heading in a humour magazine in 1998. Golden handcuffs
is an ordinary term for good pay. **Tilt:** a pinball bar had to change its name after a legal claim from a
company with Tilt brands. Leave Tilt & Disorderly out, or ask first.

**Close to something real:** The Embezzagio, The Venalian and The Laundered Palm wink at three resorts in Las
Vegas. Pints & Penalties is close to Pints and Pixels, an arcade bar. Do not use the word "barcade": it is
a protected name (S A3).

**Dropped, somebody has them (S):** Claw & Order (a small game), Shill Seekers (a blog), The Velvet Alibi (a
club in a novel), The Last Paycheck (a game), The Crooked Croupier (a magician), Seizers Palace (a casino in
an online game), Beer Goggles (bars), and Mandalay Bail (too close to the real one).

## 7. What the code needs

### New things to draw

| Group            | Things                                                                                                  | Count |
| ---------------- | ------------------------------------------------------------------------------------------------------- | ----- |
| Box with a screen | One drawing with settings: size, colour, sticks, screen, extra on top. Covers machines 1 to 3, 5 to 8, 11, 13, 22, 42 to 44, 59 and slots 1 to 4 and 7 to 10 | 1 |
| Glass box        | One drawing with what lies in it. Covers 38 to 41, 45, 58                                               | 1     |
| Pusher           | Square, round, big. Covers 46 to 48 and 60                                                              | 1     |
| Lane             | Covers 28, 29, 57                                                                                       | 1     |
| Seat             | Covers 15 to 17, 19, 20                                                                                 | 1     |
| Game table       | Air hockey, pool, football, cocktail                                                                    | 4     |
| Half circle      | Nine card tables in other colours                                                                       | 1     |
| Other tables     | Roulette, craps, poker, sic bo, big baccarat, money wheel, two-up ring                                  | 7     |
| One of a kind    | Dance stage, drums, boxing, hammer game, wheel, horses, photo booth and so on                           | 12 to 16 |
| Rooms            | Change machine, prize wall, cage, pit desk, rope, chandelier, stage, pole, curtain, DJ desk, mirrors with bulbs | 11 |

About **40 drawings for 60 machines, 17 tables and 14 slots** (M, counted from this table).

A round table needs `o.round`, which exists. A half circle does not exist: use a round one with a box over
half of it, or 5 boxes in a fan (I).

### Changes to how a room works

| What                | Now (M)                                               | Needed (I)                                                                                                             |
| ------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Seats               | `lookSpots` gives one spot per thing                  | `SEATS`: per thing a list of places with a direction, standing or sitting. Guests take one and stay 20 to 90 s         |
| Staff spot          | Staff stand at a till                                 | A thing can have a place for a dealer                                                                                  |
| Second counter      | One counter per room                                  | Bar, prize counter and cage can be together in one room. Make the extra ones things with a staff place                 |
| Zones in a room     | Rules: wall, rows, island, corner                     | A rule `ring` (things round a middle) and `pit` (tables round staff), and a part of the depth: `front`, `middle`, `back` |
| Big rooms           | Size is no problem: some kinds take up to 130 x 80 m. But they fill with rows of shelves | A main aisle, and blocks of slots beside it. Reuse the loop idea for malls in [37](37-malls-and-food-courts.md)                   |
| Stage               | Everything blocks as a full box                       | A height you cannot step on, with a path for the dancer                                                                |
| Hours               | None                                                  | `hours: [from, to]` on a shop kind. Closed: dark, shutter, no guests                                                   |
| Night look          | One light per kind                                    | `light` by day and by night for these kinds                                                                            |
| Buildings           | `night-club` has no shop part, `casino` gets ordinary shops | Add a shop part. Let casinos open only there, with a fit of 4 or more: then nothing else moves in                |
| Sheet with the signs | 512 x 512, throws an error when full                 | Check the room for about 38 new signs, or make it bigger                                                               |
| `goods`             | A shop must sell 2 things or more                     | Tokens, a drink, a snack. Fine for now                                                                                 |
| Test on fullness    | Things take between 1.8% and 60% of the floor         | Should pass. The stools count as floor taken                                                                           |

### Moving parts and light

`drawInside` builds every moving thing again in each frame (M). In a room with 60 to 130 machines that is a
risk on a phone. I did not measure it.

1. **Split a machine:** the body is still and goes in the room mesh. Only the part that moves is drawn again.
2. **Let the graphics card blink.** Signs already have a clock in their shader (`uClock` in `signs.ts`). Give
   the solids the same: a pattern `blink` next to `light`, with its own rhythm per machine. Then all lamps are free.
3. **At most 24 moving parts at once**, the closest to the player. The others only blink.

| Movement                 | Machines                                 | How                                    |
| ------------------------ | ---------------------------------------- | -------------------------------------- |
| Only light               | 1 to 8, 13, 22, 31, 42, 45, most slots   | `blink`, no work per frame             |
| Goes round               | 11, 30, 32, 41, roulette, money wheel    | One turn, 1 to 3 boxes                 |
| Slides back and forth    | 29, 38 to 40, 46 to 48, 60               | One sine, 1 or 2 boxes                 |
| Leans                    | 17, 18, 20                               | Whole upper part, only when played     |
| A ball or puck           | 26, 28, 51, 52, 54                       | One small round on a fixed path        |
| Runs along               | 21, 24, 33, 49, derby                    | As the toy train does now              |

**Flashing.** Not more than 3 flashes per second, and no big flashes in bright red (V G1). Machines run out of
step, so a row does not flash as one. Follow the phone's setting for less motion (V G1). The broken signs we
have now flicker with a clock of 7 steps per second (M). They are small, but check them too.

**Light in the room (I):** pinball and slots give a small pool of colour on the floor, at most 12 per room.
Casino: a warm spot over each table. Club: two slow spots on the stage, violet to amber.

### Which arcade gets which machine

**Goal: searching is fun, and never hopeless.** With N places where a machine could be, and k that have it, you
need on average (N + 1) / (k + 1) visits in a random order (M).

| How often         | Arcades that have it | Looking at random in 14 | Looking in its own kind (I) |
| ----------------- | -------------------- | ----------------------- | --------------------------- |
| C, common         | All of its letters: 4 to 14 | 1 to 3           | 1                           |
| U, now and then   | 4                    | 3                       | 1 to 2                      |
| R, rare           | 2                    | 5                       | 2                           |
| 1, one per city   | 1                    | 7.5                     | 1.5 to 3, or 1 with a hint  |

A machine that has only one home, such as 10 (G) or 33 (S), cannot be in 4 places: there are 2 game towers
and 3 seaside arcades. For those: all of them when U, one of them when R.

```text
venuesOf(city):                                  # once per city, then kept
  houses  = all buildings of a design that fits, each with a number from hash(city, house)
  for kind in the table of part 6:
    take the houses with the lowest numbers in its zones,
    not within 250 m of the same kind; no zone left: the next zone in the list
  every venue gets a level, a name nobody else has, and a size

machinesOf(city, venues):
  1 deal the "1" machines: each to one arcade of its first letter; at most one per arcade
  2 deal R and U: to arcades of its letters, the emptiest first, never two R of the same group
  3 check: every one of the 60 is somewhere. If not: put it in the biggest one of its first letter
  4 signature = its rarest machine. That picture goes on the roof and on the flyers

room of one arcade:
  first the signature, at the spot you see from the door
  then what it was dealt, then the common ones of its letter until the floor is full:
    B: 6 to 10 uprights, 2 light gun, 1 or 2 boxing, 1 pusher, 2 claws, pool
    M: 6 claws, 2 air hockey, 6 ticket games, 4 racing, 2 dance, prize wall
    S: 1 or 2 round pushers, 4 single pushers, 6 fruit machines, 4 alley rollers, 4 claws
    G: 10 double claws in rows, 1 capsule wall, 2 dance, 6 fighting
    P: 6 to 9 pinball in one row, 6 uprights, pool, football, long bar
```

- **Common ones may come more than once in a room.** Give the double another colour and game picture.
- The rooms can stay lazy: only the list of 28 venues is made at the start. It is the same on every phone,
  because it comes from the seed.
- A guide for 28 venues costs almost nothing. Finding them means one walk over all buildings of the city, about
  6,000 (M, from 31). Do it once.

**Hints, so nobody searches in vain (I):**

1. The **neon on the roof** shows the signature: a claw, a horse, a pinball. You see it while driving.
2. Flyers and bus stops: "Medal train. Only at Crane of Evidence."
3. The person at the prize counter knows where one other rare machine is. A $5 tip gives the street.
4. The map keeps what you have seen. A list with 60 grey pictures that get their colour is a game by itself.
5. After 4 arcades without a new one, the next flyer is always about one you miss.

**Slots outside casinos (I):** pub 3 to 5, bar 0 to 2, corner shop and gas station 0 to 2, laundromat 1. Few, and
all over the poor side. In rich areas none.

## Ranked plan

S = one or two files, no new idea. M = several files, or many new drawings. L = a new system or a new
building. My own guess (I), only to compare the steps with each other.

| Rank | What                                                                                                                       | Size | Why now                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ---- | --------------------------------------------------------------- |
| 1    | `blink` in the shader, and machines split in body and moving part                                                          | S    | Without it a full arcade may be slow. Measure on a phone        |
| 2    | One drawing for all boxes with a screen, plus claw, pusher, air hockey, pinball, racing seat, dance stage, basketball, pool | M    | About 25 machines that look different                           |
| 3    | Back-street and seaside arcade as shop kinds, with change machine and prize wall                                          | S    | First playable link. Uses the layout as it is                   |
| 4    | `SEATS`: guests sit and stand at machines and tables                                                                       | M    | Makes it alive. Also good for bars and cafes                    |
| 5    | Slot hall (casino 2), and slots in pubs, bars and shops                                                                    | S    | Same boxes, other colours                                       |
| 6    | `venuesOf` and `machinesOf`, with a test that all 60 are somewhere in 200 cities                                          | M    | The promise of row 72                                           |
| 7    | City casino: half circle, roulette, craps, poker, wheel, pit, cage. Only in `casino` buildings                             | M    | Row 71. The building is there                                   |
| 8    | Night club 2 and dive bar 1: stage, pole, dancer, DJ, neon legs. Shop part in `night-club`                                | M    | Row 71                                                          |
| 9    | Mall arcade, arcade bar, game tower on one floor, and the other machines                                                  | M    | Completes the 60                                                |
| 10   | Opening hours and a night look                                                                                             | S    | Useful for all shops                                            |
| 11   | Back room casino, and the door man with a password                                                                         | S    | Small room, strong mood                                         |
| 12   | Smart club, and signature neon on roofs, flyers, list on the map                                                          | M    | The search becomes a game                                       |
| 13   | Grand resort: new building, big room, fountain, high room                                                                  | L    | The best one, but needs a new plot and the biggest room so far  |
| 14   | Game tower with more floors                                                                                                | M    | Mall floors can do this                                         |
| 15   | The games. In this order: coin pusher, air hockey, claw, wheel, slot, blackjack, roulette, pinball                         | L    | L5 and L6. The first four are clear from straight above         |

**Leave out for now:** bets on sports, lotteries, bumper cars, real lanes in the bowling hall.

## Open points

Questions for the owner, all GAME:

1. **Rating.** Since 22 September 2024 Australia gives games with simulated gambling at least R 18+ (S H1). In
   Europe PEGI gives 18 for games that teach or glorify gambling (S H2). Only placing machines is something else than playing
   them. Is 18+ fine for the whole game? Advice: yes, and **never sell chips or tokens for real money**.
2. **Can the players win in the long run?** Advice: no at slots, nearly even at blackjack, and a real chance
   at skill games such as air hockey against each other.
3. **Dancers of every gender?** Advice: yes, mixed in every club.
4. **Is Fold & Sons a front** for our laundromat Spotless Record? It would give the back room a reason.

**Not found or not sure:**

- Real sizes for about 33 of the 60 machines, 3 of them our own inventions. An empty cell says so. Ours are
  estimates there.
- The size of a mechanical derby, a two-up ring, a photo booth and a jackpot ring.
- House edge of pachinko, British fruit machines, Australian pokies and linked jackpots.
- Prize counter size, where change machines stand, staff numbers of arcades and clubs, guards in casinos.
- Most sizes come from shops that sell or rent machines (S), not from a standard.
- The Dutch, Nevada and Las Vegas numbers come from search summaries. Several pages were closed to me.
- The three plans were checked by a script for equal lines and a way of 1.5 m from the front door to the
  till and the back door (M). The other levels have no drawing.
- The speed of a room with 130 machines, and how large our `casino` plots really are, were not measured.

## Sources

**A, arcades:** A1 S [Innaloo](https://www.timezonegames.com/en-au/venues/wa/timezone-innaloo/) and
[Surfers Paradise](https://www.timezonegames.com/en-au/venues/qld/timezone-surfers-paradise/) ·
A2 V [Top Ryde](https://www.timezonegames.com/en-au/venues/nsw/timezone-top-ryde/) ·
A3 S [arcade bar in New York](https://p2bars.com/bars-near-me/barcade-on-cortlandt-street/),
[the chain](https://barcade.com/about), [Austin](https://austinot.com/best-arcades-in-austin-tx),
[its name](https://en.wikipedia.org/wiki/Barcade) ·
A4 V [Amsterdam, rules](https://lokaleregelgeving.overheid.nl/CVDR673991) ·
A5 S [Beverwijk](https://lokaleregelgeving.overheid.nl/CVDR756205/1),
[Stadskanaal, 18+](https://lokaleregelgeving.overheid.nl/CVDR7816/1),
[Aalsmeer, 21+](https://lokaleregelgeving.overheid.nl/CVDR320266) ·
A6 V [guide for arcades in hotels, scanned, before 2008](https://static1.squarespace.com/static/5b8e87271137a686c1065e1a/t/5b914007f950b77166c9996a/1536245771029/Everything+You+Need+To+Know+About+Coin+Operated+Games+In+Hotel+Indoor+Waterparks.pdf) ·
A7 V [GOV.UK, amusement arcades](https://www.gov.uk/guidance/rating-manual-section-6-part-3-valuation-of-all-property-classes/section-923-amusement-arcades) ·
A8 S [2p machines](https://slotmachines.uk.com/guides/arcade-2p-and-10p-machines/) ·
A9 V [Japanese game centers, a travel guide](https://japan-pop-now.com/the-complete-guide-to-japanese-game-centers-arcades-2026-crane-games-rhythm-games-more/) ·
A10 S [three-shop system](https://localsidejapan.com/pachinko-explained-three-shop-system-japan/) ·
A11 S [where ticket machines go](https://arcadecraftstudio.com/where-to-put-a-ticket-redemption-machine/).

**B, machines:** B1 V [sizes of pinball and cabinets](https://pinballvauls.com/pinball-machine-dimensions-and-weight/) ·
B2 S [cabinets](https://www.jvl.ca/en/blog-and-news/home-arcade-room-planning-guide),
[four players](https://retrofieldguide.com/guides/arcade-machine-dimensions/) ·
B3 S [dance stage](https://www.highwaygames.com/arcade-machines/dancing-stage-6125/) ·
B4 S [drums](https://www.highwaygames.com/arcade-machines/taiko-no-tatsujin-14-arcade-machine-11073/) ·
B5 S [motorbike](https://primetimeamusements.com/product/manx-tt-super-bikes/) ·
B6 S [light gun](https://gameroomsolutions.com/shop/full-size-2-player-shooter-arcade-cabinet-action-cinema-series-light-gun-arcade/),
[booth](https://www.skyfungame.com/skyfun-65-inch-motion-gun-shooting-arcade-machine.html) ·
B7 S [hammer game](https://mpamusement.com/products/whac-a-mole-se-ticket-arcade-game),
[alley roller](https://milehigharcade.com/product/skeeball/) ·
B8 S [wheels](https://www.bmigaming.com/games-arcade-wheelgames-pz.htm),
[ball drop](https://mpamusement.com/products/quik-drop-arcade-ticket-game),
[stacker, manual](https://primetimeamusements.com/wp-content/uploads/2015/05/StackerClubOperationManual.pdf) ·
B9 S [horse race](https://m.coinopexpress.com/products/product.html?id=11654) ·
B10 V [claw machine, manual](https://www.neofuns.com/fronts/uploads/2017/09/31-Single-Claw-Crane-Machine-V4.3-003-Manual.pdf) ·
B11 S [double claw, manual](https://segaretro.org/images/9/92/SegaUFOCatcher_Manual.pdf) ·
B12 S [pusher for 6](https://www.betson.com/amusement-products/emerald-city-coin-pusher-6-player/) ·
B13 V [coin pusher](https://en.wikipedia.org/wiki/Coin_pusher) ·
B14 S [air hockey](https://www.dinibao.com/article/optimize-game-zone-arcade-machine-floor-space/) ·
B15 S [pool table](https://shopping.spark.co.uk/1074926/) ·
B16 S [love tester](https://www.gameroomshow.com/product/penny-arcade-machines/test-your-personality-love-tester/),
[change machine](https://www.made-in-china.com/showroom/game001/product-detailXoZEHKOGSBUv/China-Arcade-Game-Room-Coin-Change-Machine.html),
[darts](https://funspace.en.made-in-china.com/product/mdkfbgODrytj/China-Indoor-Amusement-Park-Equipment-Coin-Operated-Sport-Shooting-Target-Board-Gaming-Arcade-Game-Machine-Electronic-Dart.html) ·
B17 S [duckpin lanes](https://www.flyingbowling.com/duckpin-bowling-lane-size-explained-flying.html) ·
B18 S [value of a ticket](https://www.palm-fun.com/blog/redemption-game-roi-strategy.html) ·
B19 S [prizes in Japan](https://everythingtokyo.jp/arcades-in-tokyo/).

**C, casinos:** C1 S [Nevada law](https://www.leg.state.nv.us/nrs/nrs-463.html) ·
C2 V [New South Wales, hours](https://www.nsw.gov.au/business-and-economy/liquor-and-gaming/gaming/gaming-machines/shutdown-periods) ·
C3 S [New South Wales, numbers](https://www.audit.nsw.gov.au/our-work/reports/regulation-of-gaming-machines) ·
C4 V [Britain](https://www.gamblingcommission.gov.uk/licensees-and-businesses/licences-and-fees/non-remote-2005-act-casino-operating-licence) ·
C5 S [Breda](https://www.casinonieuws.nl/features/het-grootste-casino-van-nederland-staat-in-breda/),
[hours](https://www.onkpoker.nl/kennisbank/poker-locaties/holland-casino) ·
C6 S [Crown](https://casinosafetyinfo.com/venues/best-casino-in-melbourne/),
[lists of the largest](https://playtoday.co/blog/guides/largest-casinos-in-the-world/) ·
C7 S [space per slot](https://ggbmagazine.com/articles/the-evolving-floor/) ·
C8 V [New Jersey](https://www.law.cornell.edu/regulations/new-jersey/N-J-A-C-13-69E-1-27) ·
C9 V [Massachusetts, staff](https://www.law.cornell.edu/regulations/massachusetts/205-CMR-138-11).

**D, tables:** D1 V [house edge of all games](https://wizardofodds.com/gambling/house-edge/) ·
D2 S [sizes, a rental company](https://sacramentocasinoparties.com/blog/full-size-casino-table-equipment-glossary),
[a maker](https://www.macaumr.com/collections/casino-game-table/) ·
D3 V [roulette](https://wizardofodds.com/games/roulette/basics/) ·
D4 S [poker table](https://automaticpoker.com/poker-basics/poker-table-sizes/),
[other tables](https://itsadealcasino.com/casino-tables/),
[wheel](https://delawarecasinoparties.com/casino-games/) ·
D5 S [rake](https://en.wikipedia.org/wiki/Rake_(poker)) and
[a weak source for the percentage](https://hr99nhacai.com/invisible-tax-poker-rake-house-fees-true-roi/) ·
D6 S [sic bo](https://www.macaumr.com/product/customizable-standard-manual-casino-sic-bo-table-with-felt/),
[robot roulette](https://alfastreet.si/multi-station-cabinets/r8) ·
D7 V [dragon tiger](https://wizardofodds.com/games/dragon-tiger/) ·
D8 V [two-up](https://wizardofodds.com/games/two-up/).

**E, slots:** E1 V [Nevada, 2025](https://getvegasedge.com/casino/slot-hold-tracker) ·
E2 S [cabinets](https://www.mgmt-tech.com/slot-machine-cabinet-formats-upright-slant-top-slim-and-bar-top-compared),
[reel slot](https://www.usedslotshop.com/blog/red-white-and-blue-slot-machine-for-sale),
[low ones](https://dimensionzguide.com/slot-machine-dimensions-what-to-know-before-adding-one-to-a-home-game-room/) ·
E3 S [pachinko](https://www.pachinkovillage.com/diary_2/?blog=22&id=83261).

**F, clubs:** F1 V [strip club, first part of the page](https://en.wikipedia.org/wiki/Strip_club) ·
F2 S [stages](https://www.alibaba.com/product-insights/strip-club-stages.html),
[poles](https://www.spinningwild.com/equipment/size-of-stripper-dance-pole/),
[fees](https://dnglosangeles.com/how-strip-club-house-fees-and-tip-outs-work-behind-the-scenes/) ·
F3 S [largest](https://en.wikipedia.org/wiki/Sapphire_Gentlemen%27s_Club),
[another](https://thepepperminthippo.com/las-vegas) ·
F4 S [a designer](https://www.raymondhaldeman.com/gentlemens-club),
[distance, weak](https://grokipedia.com/page/Strip_club).

**G, flashing:** G1 V [MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Seizure_disorders).

**H, rating:** H1 S [Australia](https://www.classification.gov.au/classification-ratings/new-classifications-for-gambling-content-video-games),
the page did not load for me, a law firm says the same: [Corrs](https://www.corrs.com.au/insights/mandatory-minimum-classifications-for-computer-games-with-gambling-like-content) ·
H2 S [PEGI, second hand](https://cogconnected.com/2026/11/why-some-video-games-are-age-rated-for-gambling/).

**Our own code:** `shops/kinds.ts`, `special.ts`, `chains.ts`, `variant.ts`, `layout.ts`, `inside.ts`, `units.ts`, `mall.ts`,
`draw/shopthings.ts`, `room.ts`, `signs.ts`, `solids.ts`, `props-fun.ts`, `map/designs.ts`, `themes.ts`.
