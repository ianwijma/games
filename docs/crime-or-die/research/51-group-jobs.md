# 51. Group jobs

Study for the game, 2026-12-26. For rows 210 to 213 of [feedback.md](../feedback.md). Nothing here is decided or built.

## In short

1. **Build these three first:** Slow Money (rob a cash van), Snow Day (the drug warehouse) and Swing Shift (the crane).
2. **Ship Happens comes fourth.** It is the biggest moment, but no container ship sails yet and nobody can steer a boat.
3. **There are 19 jobs, made of 15 parts.** Slow Money alone gives us six of those parts, and 11 jobs use "a thing you carry".
4. **A job is three short acts** of 2 to 3 minutes: get there, take it, get away. It lasts 5 to 11 minutes.
5. **Nobody waits more than 20 seconds.** Waiting is what spoils the lowest heist on Kotaku's list of GTA Online.
6. **Every job has a safe part and a greedy part.** "Enough" is about four sevenths. The rest is one more trip, and trouble.
7. **From 2 to 8 players.** More players means more guards and more loot, never a door that needs exactly four.
8. **Somebody leaves? The job goes on** and gets a bit easier. In GTA Online it ends for everybody.
9. **Pay is a part of today's quota:** 25 to 45% for a quick job, 40 to 70% for a medium one, 55 to 95% for a big one.
10. **Equal parts** for everybody who helped, as row 143 says.
11. **An app on the phone** shows three jobs every morning. It replaces the crew job of row 153, and works in Free roam too.

**Marks.** V = read in the source, with its link. S = only seen in a search summary, check it first. M = read or worked out from
our own code and docs. I = my own idea or first guess. All jobs, names, seconds and amounts for our game are I, unless marked.

## 1. What is there already (M)

| What is there                                                     | File                                                             | What a job can do with it                       |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------- |
| A patrol car with two officers who drive, get out, run and shoot  | `play/patrol.ts`, `play/chase.ts`, `traffic/ways.ts`             | Guards, and rivals who chase you in a car       |
| People who fight back, some with a gun                            | `traffic/temper.ts`                                              | How well a guard aims, and how much a hit costs |
| Guards at the gates of the harbour                                | `traffic/works.ts`                                               | They stand there already, and do nothing        |
| Somebody who calls the police, and who saw what                   | `rules-calls.ts` and `rules-eyes.ts` in `features/police/`       | The alarm of a job                              |
| A closed bridge and spike strips                                  | `features/police/rules-blocks.ts`                                | Toll Free, and a harder way home                |
| The helicopter with its light                                     | `features/helicopters/`                                          | Comes by itself from heat 4 on                  |
| Bags with cash that anybody can pick up                           | `features/finds/`                                                | The start of every thing you carry              |
| Cranes, forklifts and the Boxgrabber lift cars and containers     | `player.ts` and `rules.ts` in `features/docks/`                  | Swing Shift                                     |
| Buyers with a mat: ship crane, press, shed, 60 to 70 chop shops   | `play/dealers.ts`, `play/chops.ts`                               | The drop-off                                    |
| Lorries that go in and out of the harbour                         | `traffic/freight.ts`                                             | A way in that looks normal                      |
| Trailers: box, container, tank, cars, low loader, logs, livestock | `drive/vehicles.ts`, `drive/car.ts`                              | Heavy loads                                     |
| Fuel trucks with a very big bang, and the fire brigade            | `drive/vehicles.ts`, `traffic/brigade.ts`                        | Fuelish Behaviour                               |
| The Leapfrog, a truck with a ramp you can jump off                | `drive/vehicles.ts`, `play/town.ts`                              | Mind the Ramp                                   |
| Car parks you drive into, up to the roof                          | `play/garages.ts`, `draw/garage.ts`                              | The pattern for a warehouse you drive into      |
| Storm channels, where patrol cars do not see you                  | `traffic/hollows.ts`                                             | A way for a slow load                           |
| Highways on legs with a height above the road                     | `traffic/overpasses.ts`                                          | A load that is too high                         |
| Banks with a vault, a second way out, and tellers                 | `shops/bank.ts`, `shops/bankplans.ts`                            | Interest Free. The vault stays shut now         |
| Police stations with cells, armoury and evidence room             | `shops/stationplans.ts`, `shops/stationkit.ts`, `shops/shift.ts` | Guilty Pleasure                                 |
| Hospitals with lifts, a morgue and a golden bed                   | `shops/hospitaltower*.ts`                                        | Get Well Soon                                   |
| Hotels with floors, a lift and a piano                            | `shops/hotel.ts`                                                 | Suite Dreams                                    |
| A casino floor with tables, slots and a cage                      | `shops/casino.ts`                                                | House Money                                     |
| Trams, trains, metro and buses by a timetable                     | `features/transit/rules.ts`, `rules-plan.ts`                     | Fare Play                                       |
| Planes that land, taxi, park and leave                            | `traffic/planes.ts`                                              | Baggage Claim                                   |

**And what is not there, though you might expect it:**

| What you would expect               | How it is now                                                                                              | File                |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------- |
| Container ships that sail           | None. Six kinds of boat sail: speedboat, sailboat, trawler, ferry, barge and tug. The longest is 38 m      | `traffic/rounds.ts` |
| A container ship                    | 106 m long, lies at the quay or waits in the bay. You cannot walk on it                                    | `map/harbour.ts`    |
| Boats you steer                     | None. Boats follow the clock, and nobody can touch them                                                    | `traffic/rounds.ts` |
| Warehouses you can enter            | The buildings are there: `warehouse`, `warehouse-row`, `distribution-hall`, `factory`. You cannot drive in | `map/designs.ts`    |
| Guards inside a building            | People inside live on every page by themselves. The town knows no rooms                                    | `into-the-game.md`  |
| A thing in your hands               | A bag becomes a number as soon as you pick it up                                                           | `features/finds/`   |
| Loads that stay on a truck          | A container trailer is one drawing. I found nothing that holds a box on a flatbed                          | `drive/car.ts`      |
| Jobs, a hit list, holding up a shop | Nothing of it is built                                                                                     | -                   |

## 2. What others do

### GTA Online: the kinds

| Kind                    | Players              | How it is built up                                                      | For us                               |
| ----------------------- | -------------------- | ----------------------------------------------------------------------- | ------------------------------------ |
| Contact missions        | Mostly 1 to 4        | One short job from one phone call                                       | The size of a quick job              |
| The first heists (2015) | Exactly 4, one for 2 | 26 jobs with the finales. Fixed roles. Fails when somebody leaves       | Never ask for an exact number        |
| Doomsday                | 2 to 4               | 3 acts, 29 jobs, preparation in the open city                           | Acts are good. Hours are not         |
| Diamond Casino          | 2 to 4               | You choose one of 3 ways in. Optional preparation. A clock in the vault | Two ways in for every job            |
| Cayo Perico             | 1 to 4               | One main target, and as much on top as fits in your bag                 | Safe part and greedy part            |
| Auto Shop contracts     | 1 to 4               | Two preparations and a finale, 10 to 30 minutes                         | The best form for a short job        |
| Salvage Yard robberies  | 1 to 4               | Look, plan, prepare, do it. Some steps only make it easier              | Optional help, never a must          |
| Cluckin' Bell raid      | 1 to 4               | Six missions. More targets with more players                            | Two things at once from 3 players on |
| Selling goods           | 1 and more           | More stock is more slow vehicles, also when you are alone               | Vehicles follow the players          |
| Survival                | 1 to 4               | 10 waves with 20 seconds between them                                   | Waves with a rest                    |
| Freemode events         | 3 and more           | They start by themselves, without a loading screen                      | No loading, no lobby                 |

Sources (V): [missions][g-missions], [heists][g-heists], [casino][g-casino], [Cayo Perico][g-cayo], [Auto Shop][g-auto],
[Salvage Yard][g-salvage], [Cluckin' Bell][g-bell], [selling][g-sell], [Survival][g-survival], [events][g-events].

**How the big ones work (V)**

- **Roles.** The bank heist has two who watch the hostages, one hacker and one with the explosives. In the end all four
  carry cash ([wiki][g-pacific]).
- **The loot suffers.** Hits on the money bags cost cash. But the pay "can not fall under 55% of taken money"
  ([wiki][g-pacific]). We take that floor: never under half.
- **Greed is a bag.** In Cayo Perico one bag holds 1.5 stacks of gold, 2 of cocaine or 4 of cash. The best loot lies behind a
  lock for two people ([GTA BOOM][g-cayo]).
- **A choice early, an effect late.** In the Cluckin' Bell raid three things you do in mission 5 decide whether the finale is
  quiet ([GTA Boss][g-bell]).
- **The split.** The leader pays the start and picks the parts, at least 15% for each ([GTA Top][g-top]).
- **Harder pays more.** Hard gives 25% more than normal in the first heists ([GTA Top][g-top]).
- **Lives.** The team shares 2 lives on easy, 1 on normal and none on hard (S, [NamuWiki][s-namu]). I could not open that page.
- **There is a cargo ship job.** There you steal one car out of a container on a ship, with a helicopter ([wiki][g-ship]). We
  steal the ship itself, and the fun is in steering it.

**What players like and dislike (V)**

| What                                     | What players or writers say                                                 | What we do                                 |
| ---------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------ |
| Liked: two who need each other           | The two-player bank job is number 1 for Kotaku: they "really work together" | Every step has work for two                |
| Liked: choice                            | The casino feels like "three different heists in one location"              | Quiet or loud, near or far                 |
| Liked: something silly                   | Stealing a garbage truck is "silly but fun"                                 | Every job has one silly thing              |
| Disliked: waiting                        | In the prison job two fly round "waiting, unable to help"                   | Nobody waits more than 20 seconds          |
| Disliked: weak stealth that starts again | The "stealth mechanics are terrible"                                        | Seen means loud, never start again         |
| Disliked: a forced vehicle               | The motorcycles are "the worst part of the heist"                           | Any car will do, except the van of the job |
| Disliked: the leader gets it all         | A helper gets $50,000, the leader $150,000 or more                          | Equal parts                                |
| Disliked: slow trucks, alone             | A full sale can mean 3 or 4 slow vans for one player                        | Never more vehicles than drivers           |
| Disliked: one who leaves                 | It ends the job for the other three                                         | The job goes on, and gets easier           |

The first six come from one writer, at [Kotaku][g-kotaku]. The others: [GTA Boss][g-auto], [players on Steam][g-vans] and the
[wiki][g-heists]. I found no large poll of players.

**With 2, 3 or 4 people (V)**

- **2** works best: Fleeca was made for two, and the casino can be done by two who know each other ([SixCentral][g-six]).
- **3** is the forgotten number. The first heists do not take three at all ([Timesaver][g-time]).
- **4** gives everybody a role, but "losing one available player can stall the group" ([SixCentral][g-six]).
- **5 to 8** hardly exists. A few motorcycle club contracts take up to 8 ([wiki][g-missions]). So there is little to copy.

### Other games (V)

| Game                | What makes it work                                                                                | What we take                                     |
| ------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Payday 2            | Quiet until the alarm, then waves. You carry the loot to a drop-off. Going loud can add an escape | The alarm turns the job over. It does not end it |
| Payday 3            | After the alarm three stages: search, talk, attack. Hostages buy time                             | A short rest between alarm and attack            |
| Red Dead Online     | Short robberies. A critic calls them "brief, uneventful missions"                                 | Short is fine. Without a surprise it is dull     |
| Lethal Company      | A quota, a clock, and a ship that leaves without you. One can stay behind as the eyes             | The clock is a thing you see coming              |
| R.E.P.O.            | You carry things by hand. Every bump costs value                                                  | Loot you see, and that suffers                   |
| Deep Rock Galactic  | When the work is done you have 3 to 5 minutes to get out. Everybody gets the full reward          | The way out is an act of its own                 |
| Sea of Thieves      | Who steers cannot see past the sail. The map lies below deck                                      | Who steers our ship sees only containers         |
| Monaco              | Seen from above, 4 players, coins refill your tools. Nobody finishes while a friend is down       | It works from above                              |
| Left 4 Dead         | A director measures how hard it is, and gives 30 to 45 seconds of rest                            | Waves with a rest                                |
| Overcooked          | It asks for "a team's ability to communicate". Every level is tested with 1, 2, 3 and 4 players   | Test every job with 2, 3, 4 and 8                |
| Helldivers 2        | Friendly fire stays on, for the "chuckles". Places where everybody has to come together           | The van is that place                            |
| Spaceteam           | Your order is on somebody else's phone, so you shout. 2 to 8 players, one phone each              | Clues spread over the phones                     |
| The Cycle: Frontier | Squads take loot and have to get out with it. Stopped in 2023                                     | Nothing we do not have already                   |

Sources, in the same order: [1][o-pd2], [2][o-pd3], [3][o-rdo], [4][o-lethal], [5][o-repo], [6][o-drg], [7][o-sot],
[8][o-monaco], [9][o-l4d], [10][o-cook], [11][o-hell], [12][o-space], [13][o-cycle].

### What makes a group laugh and talk

- **Things that go wrong.** "Failing is the funny part", says the art director of Peak. Nearly every item there "is meant to be
  tempting to use in a way that's dumb" (V, [Game Developer][o-social]).
- **Something you carry together.** A study of R.E.P.O. and Lethal Company says these games work because of rules that "hinder
  efficiency", such as loose physics (V, [paper][o-paper]).
- **Knowing half of it.** The sail in the way of the helm is there "so that you need to communicate" (V, [MCV][o-sot]).
- **Hitting your friends.** By accident, with a big bang (V, [PlayStation Blog][o-hell]). We have friendly fire already.
- **Saving somebody.** "Players really enjoy helping each other" (V, [Valve][o-l4dcoop]).
- **Shared things** came up behind the laughter in a study with 60 players (S, [paper][s-coop]). I could not open that paper.

### What makes somebody sit and wait

- **A role without work:** the pilot of the prison job (V, [Kotaku][g-kotaku]).
- **Being dead.** Weaker players "will die often and get bored" (V, [Bigosaur][o-dead]). In Survival you watch until the next
  wave (V, [wiki][g-survival]). Our 45 seconds and then the hospital is short enough, if you have something to do after it.
- **Doing the same beside each other** is "single player with a witness" (V, [essay][o-essay]).
- **An exact number of people** (V, [SixCentral][g-six]).
- **Never a rest, or always one.** "Constant, unchanging combat is fatiguing. Long periods of inactivity are boring"
  (V, [Valve][o-l4dcoop]).

### On a phone, in 5 to 10 minutes

- **Sessions are short.** In the middle one of all phone games a session is 3.1 to 3.5 minutes. In the top 10% it is just over 8
  (V, [GameAnalytics][o-phone]). So an act is 2 to 3 minutes, and every act is worth something by itself.
- **One phone each is a strength.** Spaceteam lives from it, with 2 to 8 people in one room (V, [Wikipedia][o-space]).
- **Who comes in late** gets "a role that does not require context" (V, [essay][o-essay]). One line: "Stand by the van and shoot
  who comes".
- **Late is not bad for the others.** In Deep Rock Galactic everybody who is there at the end gets the full reward
  (V, [players on Steam][o-late]).
- **A phone that gets a call is gone for a while** (M, [limitations](../../limitations.md)). That is normal, not a mistake.
- **Two thumbs, one screen.** Every action of a job is "walk there" or "hold one button". No menus, no code to type.
- **We have no voice in the game.** Friends sit together or call. For the rest four calls on the action wheel are enough:
  Here, Go, Wait, Help.

## 3. Rules for every job

**One form.** Get there, take it, get away:

1. **Get there** (about 2 minutes). Everybody comes in their own way. There are two things to prepare, for who is early.
2. **Take it** (2 to 4 minutes). Quiet or loud. After the alarm a clock starts.
3. **Get away** (2 to 3 minutes). To the drop-off, with somebody behind you.

**Rules**

- **Two ways in, always:** a quiet one and a loud one. Who is seen goes loud. Nobody ever has to start again.
- **An alarm is a call you cannot stop.** The police come and look, as with every call. Only what they see gives heat (row 324).
- **You pick the end yourself.** "Enough" shows as a green line. From there on it is greed, and the team has to agree. By voice.
- **Loot is real.** It lies there, somebody carries it, it falls when they fall, and it can be hurt. Never under half its value.
- **Who carries walks at 4 m/s** and holds no gun. That is walking speed now (M). So a carrier needs a friend with one.
- **No job needs two people when only one is left.** With two it is twice as fast.
- **Shooting at you:** as the police do it. At most two at the same person, and they miss a lot (M, `play/law.ts`).

**More players.** The numbers count who is in the job when the first guard sees somebody. After that they only go down.

| Players | Guards in all | At once | Rivals in a wave | Sacks in the warehouse | "Enough" |
| ------- | ------------- | ------- | ---------------- | ---------------------- | -------- |
| 2       | 6             | 3       | 2                | 14                     | 8        |
| 3       | 8             | 4       | 2                | 18                     | 10       |
| 4       | 10            | 5       | 3                | 22                     | 13       |
| 5       | 12            | 5       | 3                | 26                     | 15       |
| 6       | 13            | 6       | 4                | 30                     | 17       |
| 8       | 15            | 6       | 4                | 38                     | 22       |

From the sixth player on each one adds fewer guards than the ones before. Full Metal Furies found the same: a second player "did not make it
twice as easy" (V, [its makers][o-scale]). In Deep Rock Galactic normal enemies do not get tougher with more players, only more of them
come (V, [wiki][o-drgscale]).

**Harder.** Row 53 says that the difficulty only changes the quota. So by itself a harder world only pays more here. My advice is to
let it change the guards too: one fewer in every group on easy, one more on hard. The setting of the police changes who comes
after the alarm, as it does now. That needs a yes from the owner.

**Who drops out**

| Who                      | What happens                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| Loses the connection     | Stays there, nobody shoots at them, their loot falls. They keep their part when they come back |
| Leaves on purpose        | No part. The others share the same amount                                                      |
| Comes in halfway         | One line that says what to do. A full part, until the loot reaches the drop-off                |
| The owner of the room    | Everybody waits, as always (row 84). The job is in the save, so a reload goes on with it       |
| All of them down at once | The job is over. It costs nothing but time                                                     |

## 4. All 19 jobs

**Loud:** 0 nobody notices, 1 only the guards do, 2 the police come, 3 all of the police come.

**Work:** small = only rules, on top of what is there. Medium = one or two new parts. Large = a new way to move, or a new kind of
place. The last column is what is left when the first three jobs are built.

| #   | Job               | In one line                                       | Minutes | Loud       | Pay    | Work now | Work after the first three |
| --- | ----------------- | ------------------------------------------------- | ------- | ---------- | ------ | -------- | -------------------------- |
| 1   | Ship Happens      | Take over a container ship and park it            | 9 to 11 | 1, later 2 | Big    | Large    | Large                      |
| 2   | Snow Day          | Empty a drug warehouse with a van                 | 7 to 9  | 2          | Medium | Medium   | Built                      |
| 3   | Slow Money        | Rob a cash van that drives 30                     | 5 to 6  | 2          | Quick  | Medium   | Built                      |
| 4   | Swing Shift       | Find the right container and lift it              | 6 to 8  | 1          | Medium | Medium   | Built                      |
| 5   | Guilty Pleasure   | Get caught to steal the evidence                  | 7 to 9  | 3          | Medium | Medium   | Medium                     |
| 6   | Get Well Soon     | Steal a patient, bed included                     | 7 to 9  | 1          | Medium | Medium   | Medium                     |
| 7   | Fare Play         | Empty the fare boxes of a tram that does not wait | 5 to 6  | 0          | Quick  | Medium   | Small                      |
| 8   | Baggage Claim     | Twelve suitcases, one ticks                       | 6 to 7  | 2          | Medium | Medium   | Medium                     |
| 9   | Piece of Cake     | Bring a wedding cake through a chase              | 5 to 6  | 1          | Quick  | Medium   | Small                      |
| 10  | Mind the Ramp     | Drive stolen cars onto a moving truck             | 6 to 8  | 2          | Medium | Medium   | Small                      |
| 11  | Interest Free     | Two keys, one vault, one count to three           | 6 to 8  | 2          | Medium | Large    | Large                      |
| 12  | Head of State     | Steal the statue of the founder, in parts         | 8 to 9  | 2          | Medium | Medium   | Small                      |
| 13  | House Money       | Walk out of a casino, rattling                    | 5 to 7  | 0          | Quick  | Medium   | Medium                     |
| 14  | Suite Dreams      | Carry a piano out of a hotel                      | 6 to 8  | 0          | Medium | Medium   | Medium                     |
| 15  | Meals on Wheels   | Cook hot sauce in a moving truck                  | 5 to 7  | 1          | Quick  | Medium   | Medium                     |
| 16  | Toll Free         | Close a bridge and ask money for it               | 5 to 6  | 1, later 3 | Quick  | Small    | Small                      |
| 17  | Reality Check     | Film your friend while the police chase them      | 5       | 3          | Quick  | Small    | Small                      |
| 18  | Fuelish Behaviour | Sell stolen petrol while you are on fire          | 5 to 7  | 1, later 3 | Quick  | Small    | Small                      |
| 19  | Compact Cars      | Crush the cars of the gang next door              | 5 to 6  | 1          | Quick  | Small    | Small                      |

## 5. The two of the owner, worked out

### 1. Ship Happens

_The "Unsinkable Debt" has sailed round the island for three weeks, because nobody paid the harbour. We offer it a new home._

**Before.** Two or three container ships sail far out round the island. All of them are 106 m long. One is the target. Every phone
in the team shows one other clue: the colour of the hull, the colour of the front containers, the name on the back.

| Step             | About | What happens                                                                                                 |
| ---------------- | ----- | ------------------------------------------------------------------------------------------------------------ |
| 1. A boat        | 1:30  | An old speedboat of the job lies at the closest pier, for four. From 5 players on there are two              |
| 2. The right one | 1:00  | Put the clues together. Come from behind: at the bow they see you from 90 m, at the back from 30 m           |
| 3. On board      | 0:20  | Two ladders at the back. "Tie up" keeps the boat there by itself, so nobody has to stay in it                |
| 4. The deck      | 2:00  | Containers make lanes. Guards at the back, in the middle and at the bow. A last group stands before the door |
| 5. The bridge    | 0:20  | Hold the door open: 8 seconds, or 4 with two. The captain resigns, and leaves in a dinghy with his cat       |
| 6. The wheel     | 2:30  | The ship answers two seconds late. Who steers sees only containers. Somebody at the bow has to call it       |
| 7. Boarders      | -     | In that time two boats with rivals come alongside. They use the same ladders as you did                      |
| 8. Parking       | 0:40  | Into the marked water, slower than walking. Too fast, and the quay gets your containers for free             |

**The greedy choice is made with the wheel.** Turn left for the old pier: close by, and it pays the safe part. Turn right for the
shipyard: twice as far, under the bridge, past the beach where people call the police, with one more boat of rivals. It pays
all of it. There is no question on the screen. Whoever steers decides, and hears about it.

**Loot.** Every marked container on deck is a part of the pay: 6, and one more for each player. A hard bump loses the closest one.

**Who does what**

- **2:** one drives the boat, one shoots. On board both fight. Then one steers, and the other one is at the bow and at the ladders.
- **3:** the third one has the ladders for themselves.
- **4:** two at the ladders, one on each side.
- **5 to 8:** two boats that come from both sides. Later one team at the back and one at the bow. One can go to the quay by car: rivals
  wait there too.

**Funny.** "Left!" "Your left or my left?" Rivals who climb up while a container slides down. A lifebuoy that hits the wrong head. A
106 m ship that takes the pier along.

**Police.** Quiet at sea. Nobody calls there. On the long way, and with every bump against the quay, they come: on the shore, where
you have to get off.

**When it goes wrong**

| What goes wrong                                         | What happens                                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Your small boat sinks before you are on board           | You swim, and swimming (1.7 m/s) never catches a ship (4.6 m/s). A second boat lies at the same pier. When that sinks too, the job is over |
| It was a boat somebody bought                           | It is repaired at night for the fixed fee (row 143). The job lends you its own boat first, so nobody has to risk theirs                    |
| Your small boat sinks after that                        | No matter. The ship has a lifeboat                                                                                                         |
| Whoever steers the small boat goes down or drops out    | The next one in it can take the wheel after a second, as in a car now                                                                      |
| Whoever steers the ship goes down or drops out          | The ship keeps its course and slows down to walking pace. Everybody sees "Nobody is steering". Anybody can take the wheel                  |
| Somebody falls overboard                                | They swim. A friend throws the lifebuoy from the rail, and they climb up the ladder again. Or they swim to shore and clear the quay        |
| Somebody is down                                        | The usual 45 seconds. When nobody comes they wake up in hospital, and get the card "Clear the quay"                                        |
| Everybody on board is down                              | The guards have their ship back, and it sails on. The job is over, and comes back another day                                              |
| The ship hits a quay, a bridge or a sandbank            | It loses containers, the closest ones first. It never sinks from one blow                                                                  |
| The ship sinks: no containers left, or too many rockets | It leans over for 60 seconds. Off with the lifeboat, and take the safe of the captain: 15% of the pay                                      |
| Somebody loses the connection                           | They stay on deck, sail along, and nobody shoots at them. Back in time, they get their part                                                |
| Somebody leaves on purpose                              | No part for them. The next wave is smaller, the pay of the job stays the same                                                              |
| The owner of the room drops out                         | The game waits for everybody, as always (row 84). After a reload the ship, its containers and its guards are where they were               |
| One player is left                                      | They can finish it. The wheel stays where you put it for 10 seconds                                                                        |
| The day ends                                            | What is not at the drop-off is lost, as all cash (row 30)                                                                                  |

**Scales.** Guards by the table in section 3. On easy one boat of rivals, on normal two, on hard three.

**What is missing, in this order**

1. **Boats you steer** (large). Rows 24 and 133 need them anyway. For now a boat is a drawing that follows the clock (M).
2. **A ship at anchor that you can walk on** (medium). The map lays one in the bay now and then (M, `map/harbour.ts`). With guards on
   it that is a job already: climb on board, open containers, leave. A good first version.
3. **The ship sails with people on it** (large). Everybody's place counts from the middle of the ship, or the 0.14 seconds between two
   pages push you overboard.
4. **Ships that sail from the start** (small). One more round in `traffic/rounds.ts`. Its loops keep 34 m from what is built in the water,
   which is made for boats of 38 m. A ship of 106 m needs wider bends.

### 2. Snow Day

_Somebody keeps forty sacks of "washing powder" in a shed without a washing machine. He says it is for a friend._

| Step            | About | What happens                                                                                                   |
| --------------- | ----- | -------------------------------------------------------------------------------------------------------------- |
| 1. The van      | 1:00  | The van of the job waits within 400 m: "Flaky Bakery" on its side, engine on. From 5 players on there are two  |
| 2. The drive    | 1:30  | To the industry, 1 to 1.5 km. The others come in their own cars. The phone shows the plan with its two doors   |
| 3. The yard     | 0:40  | A gate and 2 or 3 guards outside. Fists and the bat are quiet. Who is seen for two seconds goes loud           |
| 4. The shootout | 1:15  | The others stand behind racks inside. They come in two groups                                                  |
| 5. The big door | 0:10  | It opens from inside. Hold the chain: 8 seconds, or 4 with two. It screams like a cat. **Now the alarm is on** |
| 6. The van in   | 0:10  | Backwards, on to the stripes. That is harder than it sounds                                                    |
| 7. Loading      | 2:30  | One sack at a time, 8 to 20 m from the van. Every 40 seconds a car with rivals comes. A clock shows the boss   |
| 8. The way out  | 1:30  | With one or two cars behind you, and maybe the police                                                          |
| 9. The drop-off | 0:20  | A launderette: "Clean Getaway". It counts the sacks one by one, out loud                                       |

**How long loading takes (M, worked out).** A trip is about 7 seconds. Four players with three who carry have all 22 sacks in 51
seconds. Two players with one who carries need 98 seconds for 14. So all of it is possible, but only when nobody stops to shoot.

**More greed, more danger**

- **The sacks close to the door are "enough".** The rest lies further back, up a ramp, and in the office of the boss.
- **With more than "enough" the back doors do not shut.** Every sharp corner loses a sack. They leave a white trail, and that shows
  where you are.
- **At 0:00 the boss comes** in a long car, very disappointed, with a shotgun. You can still load. It is only a bad idea.
- **A full van is slow:** 10% less for every 8 sacks.

**Who does what**

- **2:** one drives and later carries, one shoots. They swap when somebody is hurt.
- **3:** two carry and one shoots. The driver is one of the carriers.
- **4:** two carry, one shoots inside, one keeps the yard free.
- **5 to 8:** two vans and two doors. One team inside, one in the yard. Whoever has nothing to do drives ahead and clears the way.

**Funny.** A shot through a sack makes a white cloud, and nobody sees anything for three seconds. Whoever stands in it runs faster for
ten seconds, and zigzags. The driver leaves with the doors open and a friend still in the back.

**Police.** The big door is the alarm: a call you cannot stop. A patrol car looks round after about a minute. When it sees you shoot
you have heat 2, as always.

**When it goes wrong**

| What goes wrong                         | What happens                                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| The van is a wreck before you loaded it | Another one stands where the first stood, once                                                            |
| The van is a wreck with sacks in it     | The sacks lie on the road, and some burst. Every car takes 4 of them, a van or truck all                  |
| The van ends up in the water            | Those sacks are gone. What you brought before counts                                                      |
| Somebody is down with a sack            | The sack falls beside them. The usual 45 seconds to help them up                                          |
| Everybody is down                       | The job is over. Sacks that lie outside stay there for 60 seconds                                         |
| Somebody is arrested                    | As always. Their sack falls                                                                               |
| The driver drops out                    | Whoever sits beside them takes the wheel. With nobody there the van stands still                          |
| Somebody else drops out                 | They stand still and nobody shoots at them. Their sack falls after 5 seconds. The next wave is smaller    |
| Somebody leaves on purpose              | No part for them. The others share the same amount                                                        |
| Somebody joins halfway                  | They get one line: "Stand by the van and shoot who comes". From the drop-off on it is too late for a part |
| The owner of the room drops out         | The game waits. After a reload the job goes on from the last copy, at most a few seconds back             |
| Nobody goes in                          | After 10 minutes the job goes back to the board                                                           |
| One player is left                      | They can finish it. The door only takes longer                                                            |

**Scales.** Guards and sacks by the table in section 3. On hard the first wave comes 10 seconds earlier.

**The most important choice: build the warehouse like a car park, not like a shop.** A shop is a room that every page plays by itself.
There two friends would shoot at two different guards. A car park building (`play/garages.ts`) is a part of the street: cars drive
in, and everybody sees the same. So guards, bullets, sacks and the van all work there from the first day.

**Missing.** A hall you drive into with a roof that goes away (medium). A guard, a sack, a van that holds sacks (Slow Money gives
those). A door you hold, the alarm and the waves (small). The first version has one plan for a hall. Later more plans, and feedback
213: all warehouses open.

## 6. The other 17

### 3. Slow Money

_The cash van drives 30 all day. The driver is paid by the hour._

1. The van goes round past the banks. Everybody sees it on the map.
2. Stop it: a car before it and one behind it, or close the street. Do not blow it up. Paper burns.
3. Two guards get out and shoot. The driver locks himself in and turns up the radio.
4. Hold the back door: 8 seconds, or 4 with two. Take the sacks out, or bang on the window until he gives you the whole van.
5. To the drop-off, with the police behind you.

- **Players.** 2: one blocks and shoots, one opens. 3: one more car blocks from behind. 4: one keeps the street free. 5 to 8: a second
  van drives the same round the other way.
- **Goes wrong.** The back doors do not shut any more. Every corner loses a sack, and half the street runs after it. So do you.
- **Greed.** Four or five sacks, and gone within a minute. Or the whole van, at 30, with all of them behind you.
- **Police.** 2. The van calls them itself, after 10 seconds.
- **Scales.** 5 sacks and one more for each player. Guards: 2 for two players, up to 5. On hard a patrol car drives behind it.
- **Uses** the officers and driving of `patrol.ts`, `ways.ts`, `chase.ts`. **Missing:** the board, a guard, a sack, the drop-off, a look for
  the van. **Medium.** This was "Cash van" in row 153.

### 4. Swing Shift

_One of four hundred containers is full of fake designer shoes. Nobody knows which. You do, a quarter each._

1. Bring a lorry with an empty low loader. Or take one of the harbour.
2. Every phone shows another clue: the colour, the row, the word on its side, what stands next to it.
3. One climbs into the harbour crane, or takes the Boxgrabber. It has to come down on the lorry.
4. Out by the gate, and to the buyer.

- **Players.** 2: one in the crane, one drives and gives directions. 3: one more looks for the container and keeps the guards busy.
  4: one at the gate. 5 to 8: two containers, two lorries, one crane. They will not agree on who goes first.
- **Goes wrong.** Who works the crane sees the roof of a container, and not the friend below it. That friend had a nice car.
- **Greed.** One container is enough. A second and a third stand higher and further away. Every fall costs a fifth of the value.
- **Police.** 1. Guards come to look at every loud bang. After the third one they call.
- **Scales.** More stacks to search and more clues. One guard for each player, and one more on hard.
- **Uses** `features/docks/player.ts`, containers that come loose, trailers, the gates of `freight.ts`. **Missing:** clues on phones, a box that stays on a
  truck. That can be simple: a box that comes down on an empty low loader turns it into a container trailer. **Medium.**

### 5. Guilty Pleasure

_The evidence against our buyer lies in the evidence room. Beside it lies the sergeant's birthday cake. Bring both._

1. One of you gets arrested. On purpose, for once. They wake up in a cell in the station, in an orange suit.
2. The others make a scene at the front desk. The officers go and look.
3. The one in orange walks to the evidence room and opens it from inside.
4. Carry the boxes to the garage. Take a patrol car, or your own.

- **Players.** 2: one inside, one at the desk and then at the wheel. 3: one holds the garage door. 4: one more carries. 5 to 8: two
  prisoners, and scenes at two entrances.
- **Goes wrong.** Whoever has to be caught runs away, out of habit. Or all of you get caught. Then it is a very full cell.
- **Greed.** One box is ours. The other boxes are of people who pay well too.
- **Police.** 3. You are in their house. Officers have to see it, so a good scene keeps it at 1 for a while.
- **Scales.** 4 boxes and one for each player. The district station for 2 to 4, headquarters for more. On hard one officer stays.
- **Uses** the arrest, the cells, the racks and the people of the stations. **Missing:** boxes you carry inside, a door from one side only.
  **Medium.** Now your own page plays the officers who chase you (M). That works, but a friend beside you does not see it.

### 6. Get Well Soon

_The patient in the golden bed of Saint Relapse feels fine. His doctors feel rich. He wants out, and the bed comes along._

1. Bring an ambulance to the hall where they come in.
2. Take white coats from the changing room, on the first floor. Without a coat they stop you.
3. Push the bed from the second floor to the ambulance. One pushes, one steers.
4. Drive him home. Every bump makes his monitor beep, and a beep costs money.

- **Players.** 2: push and steer, then drive and calm him down. 3: one goes ahead and opens doors. 4: one keeps the doctors talking.
  5 to 8: the cook and the pianist beside his bed want to come too.
- **Goes wrong.** The lift goes up with the bed in it, and with nobody else. On a slope the bed does not need you.
- **Greed.** Him alone is enough. The cook, the pianist and the piano pay extra, and none of them walks fast.
- **Police.** 1. With a coat nobody calls. With a gun everybody does.
- **Scales.** More who want to come along. On hard the lift is broken on one floor.
- **Uses** the tower with its lift and its people, the ambulance. **Missing:** a bed you push, coats that count. **Medium.** Only where a
  city has a tower. Else the long ward of the park.

### 7. Fare Play

_The fare boxes of the tram are emptied once a day. The tram does not wait. Neither do we._

1. One gets on with the key. Between two stops they open one box.
2. At every stop somebody stands on the platform and takes the box, in the few seconds that it stands there.
3. The others race ahead by car to the next stop.
4. At the end of the line: everything into one car, and to the buyer.

- **Players.** 2: one on board, one drives. 3: two take turns with the stops. 4: one keeps cars off the road. 5 to 8: two trams, in both
  directions.
- **Goes wrong.** The right stop, the wrong platform. A missed box stays on board until the next round, and rides past your house.
- **Greed.** Four boxes are enough. Stay on until the last stop, and the inspector gets on.
- **Police.** 0, or 2 when the inspector sees a box. He counts slowly.
- **Scales.** 4 stops and one for each player. On hard the inspector gets on halfway.
- **Uses** the timetable and the boards. Without trams in a city: the express, the metro or a bus. **Missing:** a box you hand over, an
  inspector. **Medium**, and **small** once you can carry things. No weapon needed, and none works on a tram.

### 8. Baggage Claim

_Twelve suitcases look the same. Three are worth a house. One ticks._

1. Get on to the field, through the gate or the fence, with a Snaketrain and its wagons.
2. The plane lands and parks. Its hold is open for two minutes.
3. Suitcases on the wagons. Which three? Each phone knows one sticker.
4. Off the field. The short way is over the runway.

- **Players.** 2: one throws them out, one stacks and drives. 3: one with a gun. 4: one at the gate with a car. 5 to 8: two trains.
- **Goes wrong.** Wagons lose suitcases in corners. One of those ticks.
- **Greed.** All twelve pay something. After two minutes the hold shuts. Whoever is still in it wakes up in hospital, with a tan.
- **Police.** 2. The runway raises heat (row 91).
- **Scales.** 10 suitcases and one more for each player. On hard two of them tick.
- **Uses** `planes.ts`, the Snaketrain, bangs. **Missing:** a hold that opens, a plane that is on time for you. It follows the clock now, so the job
  has to start by that clock. **Medium.** Only on the island with the airport.

### 9. Piece of Cake

_A wedding cake with five floors. The ring in it is worth more than the groom._

1. Pick up the cake at the back door of the restaurant. Two carry it, one opens doors.
2. Put it on a flatbed. One stays beside it and leans against every corner.
3. The family finds out. They drive well, and they are armed.
4. Bring it to the buyer. Every floor that still stands pays.

- **Players.** 2: one drives, one leans and shoots with the other hand. 3: one leans, one shoots. 4: one car drives ahead. 5 to 8: two
  cakes. One is fake.
- **Goes wrong.** Brake hard, and the top floor goes on alone. It lands on somebody, who then earns you $30.
- **Greed.** The ring is in the lowest floor. Fast and flat pays enough. Whole pays all of it. On the way two parties buy slices.
- **Police.** 1. A cake is legal. What the family does is not.
- **Scales.** One car of the family for two players, up to four. On hard the cake is higher.
- **Uses** cars with weight that lean, chase driving. **Missing:** a stack that wobbles, rivals in cars. **Medium**, and **small** after Snow Day and
  Swing Shift.

### 10. Mind the Ramp

_The Leapfrog has no brakes any more, so it does not stop. That is fine. You load it while it drives._

1. One steals the Leapfrog, a truck with a ramp at its back.
2. The others each steal a car from the list.
3. Drive up the ramp while the truck goes on. A little faster than the truck, not a lot.
4. To the harbour, all of them at once.

- **Players.** 2: truck and car. Then the second car: the truck goes round the block. 3 and 4: two or three cars come at once. 5 to 8: a
  second Leapfrog, or somebody who holds up the traffic.
- **Goes wrong.** Too fast, and you fly over the cab. That still pays the jump.
- **Greed.** Two cars fit. The third hangs over the edge, and drags.
- **Police.** 2. Everybody on the street sees this, and films it.
- **Scales.** 2 to 4 cars on the list. On hard they are fast and rare, and worth more.
- **Uses** the ramp truck, stealing cars, the crane in the harbour that buys them. **Missing:** cars that stay on a truck. **Medium**, and **small** after
  Swing Shift. This was "Two cars" in row 153.

### 11. Interest Free

_The bank charges for everything. Today you charge the bank._

1. Walk in as a customer, without heat. Nobody looks at you.
2. The vault has two locks, far apart. Two of you turn them at the same moment. Count to three.
3. 90 seconds in the vault. Sacks first, then the small boxes.
4. Out by the second door, into a car.

- **Players.** 2: a lock each, then one carries and one watches the hall. 3: one watches all the time. 4: a driver at the side door.
  5 to 8: noise at another bank, so the patrol cars are there.
- **Goes wrong.** On three, or after three? A miss locks both for 10 seconds, and rings a small bell.
- **Greed.** Sacks are enough. A small box takes 5 seconds, and has a diamond in it. Or somebody's teeth.
- **Police.** 0 until the first gun, and then 2. Everybody in the hall calls, unless somebody watches them.
- **Scales.** The four banks have other sizes. More players get a bigger one. On hard somebody in the hall is an officer on their day off.
- **Uses** the plans of the banks, with the vault and the second way out. **Missing:** a vault that opens, holding up people (row 63), and the
  same people for everybody. **Large.** This was "Big robbery" in row 153.

### 12. Head of State

_The founder of the city stands in the park, four metres high. His horse is worth more than he is._

1. Bring a lorry with a low loader.
2. Cut: the head, the rider, the horse. Each takes 8 seconds and a lot of sparks.
3. Lift them with a forklift.
4. Drive to the collector. The load is too high for the road under the highway. Find another way, or go through the storm channel.

- **Players.** 2: cut and lift, then drive and shoot. 3: one looks for the way. 4: one holds up the traffic. 5 to 8: two trucks.
- **Goes wrong.** The horse sticks out. It takes every lamp on the way along, and that pays too.
- **Greed.** The head fits in the back of any car, and looks out of the window. The rider needs a van. The horse needs the lorry.
- **Police.** 2. In the storm channel they do not see you, only the helicopter does.
- **Scales.** More parts: a sword, a dog, a second horse. On hard two bridges on the way are closed.
- **Uses** statues, forklifts, trailers, `hollows.ts`, `overpasses.ts`. **Missing:** a load that is too high, a statue in parts. **Medium**, and
  **small** after Swing Shift.

### 13. House Money

_The casino always wins. So does whoever walks out with the chips._

1. Everybody walks in without a weapon.
2. One makes a scene: the loudest winner of the evening.
3. The others fill their pockets at the tables.
4. Walk out. Do not run. Chips rattle.

- **Players.** 2: one scene, one thief, and then the other way round. 3 and 4: more thieves at more tables. 5 to 8: a second scene, louder
  than the first.
- **Goes wrong.** Somebody runs. Chips roll through the whole hall, and all guests help to pick them up. They do not give them back.
- **Greed.** Every handful rattles louder. With 4 you can walk past a guard. With 8 you have to go round.
- **Police.** 0. When a guard hears you: 2, and everybody runs.
- **Scales.** One guard for each player. On hard they stand at the doors.
- **Uses** the casino floor. **Missing:** guards who listen, a meter for the noise. **Medium.** Each page can play its own guards, as in a
  police station now.

### 14. Suite Dreams

_A rock star left the hotel. His piano did not. It is on the top floor._

1. Find the room. The desk does not say, but the bar knows.
2. Lift the piano: two carry it, three carry it faster.
3. The lift, or the stairs. In the lift there is room for a piano and one person.
4. Into a van, and to the old people's home. They play on it at once.

- **Players.** 2: both carry, and put it down for every door. 3: one opens doors. 4: one talks to the night manager. 5 to 8: he left
  his bath as well.
- **Goes wrong.** Every bump plays a note. Who carries at the back sees nothing, and goes down the stairs first.
- **Greed.** The piano alone is enough. The bath, the minibar and the chandelier are extra trips.
- **Police.** 0. Too many notes, and the manager calls: 1.
- **Scales.** The hotel gets higher. On hard the lift stops at every floor, with guests.
- **Uses** hotels with floors, a lift and a piano. **Missing:** a thing that two people carry, also inside. **Medium.**

### 15. Meals on Wheels

_Illegal hot sauce. Only fresh is good. So the kitchen drives._

1. Everybody gets into the Breadbox.
2. The recipe is on one phone. The pots are on the others. "Stir the red one!" "Which red one?"
3. The driver goes to the customers. Smoothly, please.
4. A pot that boils over smells. The police know that smell.

- **Players.** 2: the driver reads the recipe, the other one cooks. 3: two cook. 4: one watches the fire. 5 to 8: a second truck, and
  the same customers. Who is first?
- **Goes wrong.** Somebody uses the handbrake. All pots are on the ceiling now.
- **Greed.** Three customers are enough. "Extra hot" pays double, and may explode.
- **Police.** 1. They follow the smell, not you.
- **Scales.** 3 customers and one more for each player. On hard two recipes at once.
- **Uses** cars with four people, Navigate. **Missing:** a small screen to cook on. **Medium.** Nobody shoots, and nobody has to be good at
  games. Best for who sits in one room.

### 16. Toll Free

_The bridge is free. That is a gap in the market._

1. Get two patrol cars. Clothes from the kit room of a station help.
2. Put them across a bridge.
3. Walk to every window and hold out your hand for two seconds. They pay.
4. After a while a real patrol car joins the queue. Be gone.

- **Players.** 2: a lane each. 3: one watches the road. 4: one turns away who has no money. 5 to 8: both ends of the bridge.
- **Goes wrong.** A driver wants a receipt. Another one pays in coins. Behind them forty cars use their horn.
- **Greed.** The longer the queue, the more they pay to get out of it. And the more people call.
- **Police.** 1 at first, 3 at the end. In clothes of the police it takes them twice as long.
- **Scales.** Cars that pay: 6 for each player. On hard the real ones come sooner.
- **Uses** closing a bridge as in `features/police/rules-blocks.ts`, traffic that waits, patrol cars you steal. **Missing:** cars that pay, and a meter. **Small.**

### 17. Reality Check

_A TV station has no money for special effects. It has you._

1. One is the star, and gets heat 3.
2. The others follow in the camera van. One drives and one films.
3. Keep the star in the picture. Every second pays, and more with heat, jumps and explosions.
4. After three minutes the tape is full. Lose the police, and bring the tape to the studio.

- **Players.** 2: the star, and a van with the camera fixed at its front. 3: a driver, a camera and a star. 4: two stars. Together in the
  picture they pay double. 5 to 8: the van of the other channel.
- **Goes wrong.** The best explosion of the day, and the camera was on a dog.
- **Greed.** Film on, and every minute pays a quarter more than the one before. When the star is down the tape stops.
- **Police.** 3. That is the job.
- **Scales.** Two stars from 4 players on. The setting of the police makes it harder by itself.
- **Uses** all of the police, heat 1 to 5. **Missing:** a cone for the camera and a score. **Small.** With the police off this job is not there.

### 18. Fuelish Behaviour

_A tanker full of petrol, four petrol stations that do not ask, and a city full of people who smoke._

1. Steal a tanker.
2. Bring petrol to the stations, in any order. Hold the hose for 10 seconds at each.
3. The other firm hears of it, and shoots at the tank.
4. Every hole leaves a trail on the road. A trail burns, and it burns towards you.

- **Players.** 2: one drives, one shoots and holds the hose. 3: one car behind the tanker. 4: one in front. 5 to 8: a second tanker. Not
  close to the first one.
- **Goes wrong.** Once. Everybody within 30 metres remembers it.
- **Greed.** Two stations are enough. The third and the fourth pay more, and by then you leak.
- **Police.** 1, and 3 after a bang.
- **Scales.** 2 stations and one more for every second player. On hard the tank leaks from the start.
- **Uses** tankers, petrol stations, fire, the fire brigade. **Missing:** a hose and a trail that burns. **Small.** Rivals in cars can come later.

### 19. Compact Cars

_The gang next door parked six fine cars in a row. The press is open until six._

1. Drive one of their cars out of the yard, quietly.
2. On to the mat of the press. It comes out as a cube.
3. Go back for the next one. They begin to count.
4. The last car is the one of their boss. He sleeps in it.

- **Players.** 2: both drive. 3: one keeps watch. 4: one brings the others back to the yard. 5 to 8: two yards.
- **Goes wrong.** The press takes what stands on the mat. Also the car you wanted to go home in.
- **Greed.** Three cubes are enough for two players. After every car one more of them wakes up.
- **Police.** 1. The gang does not call the police. It would be hard to explain.
- **Scales.** 4 cars and one more for each player. On hard a dog wakes them.
- **Uses** the press and its cubes, stealing cars. **Missing:** guards who wake up. **Small.**

## 7. What all jobs share

A job is a list of steps. Every step has a place, a thing to do, and what makes it fail. So a new job is mostly a page of data.

| Part                                      | Jobs that use it                             | Grows from                                | Work   | Built with    |
| ----------------------------------------- | -------------------------------------------- | ----------------------------------------- | ------ | ------------- |
| A. Board, steps, marker and clock         | All 19                                       | `room/run.ts`, `room/apps.tsx`            | Medium | Slow Money    |
| B. Drop-off and equal split               | All 19                                       | The mats of `play/dealers.ts`             | Small  | Slow Money    |
| C. A guard who shoots                     | 1, 2, 3, 4, 8, 19                            | The officers of `play/patrol.ts`          | Medium | Slow Money    |
| D. A thing you carry, that can lose value | 2, 3, 5, 6, 7, 8, 9, 11, 12, 13, 14          | The bags of `features/finds/`             | Medium | Slow Money    |
| E. A vehicle that holds those things      | 2, 3, 5, 6, 7, 8, 11, 14                     | `Loose` in `play/world.ts`                | Small  | Slow Money    |
| F. Hold a button: a door, a lock, a hose  | 1, 2, 3, 5, 11, 12, 18                       | Helping a friend up, `play/health.ts`     | Small  | Slow Money    |
| G. An alarm that slowly fills             | 2, 3, 4, 5, 6, 8, 11, 12, 13, 14, 15, 16, 19 | The caller in `features/police/`          | Small  | Snow Day      |
| H. Waves with a rest                      | 1, 2                                         | How patrol cars leave, `play/patrol.ts`   | Small  | Snow Day      |
| I. Rivals in cars                         | 2, 9, 18                                     | `play/chase.ts`                           | Small  | Snow Day      |
| J. A hall you drive into                  | 2                                            | `play/garages.ts`                         | Medium | Snow Day      |
| K. Another clue on every phone            | 1, 4, 15, 17                                 | `near` in `room/wire.ts`                  | Small  | Swing Shift   |
| L. A load that stays on a truck           | 4, 9, 10, 12                                 | `carry` in `features/docks/player.ts`     | Medium | Swing Shift   |
| M. Boats you steer                        | 1                                            | `drive/car.ts`, `traffic/rounds.ts`       | Large  | Boats         |
| N. A ship you walk on while it sails      | 1                                            | `play/height.ts`, riding a tram           | Large  | Ship Happens  |
| O. The same people inside for everybody   | 11, and better for 5 and 13                  | `shops/shift.ts`                          | Large  | Interest Free |

**First A, B, D and E.** With those four you can carry something from here to there and get paid. Then C, and it is a job.

**Things to know for who builds it (M)**

- **The owner's device runs the job**, as it runs the police. Pages only show it. The state is small: which step, the clock, who is in
  it, and how much is loaded. It goes in the save, beside the run.
- **Loot is a drop with a number**, like a bag. What is new is that it stays a thing while somebody carries it.
- **A guard looks like anybody who fights.** So a guard costs nothing new on the wire, as the officers do now.
- **What is close to one player has room for about 2 KB.** 38 sacks in one hall need one line for a pile, not 38 lines.
- **Loose cars:** at most 24 for each player. A job must keep its own van out of that count, or it is cleaned up.

**Waves** go up, hold for 3 to 5 seconds, and then leave 20 to 30 seconds of rest. Valve uses 30 to 45 seconds (V,
[Valve][o-l4d]), but our jobs are shorter. The rest is when people laugh about what just happened.

## 8. How you get a job

1. **An app on the phone: "Odd Jobs".** Three cards, each with a drawing, one line, the minutes, how loud, and the pay for enough and
   for all of it.
2. **Somebody taps one.** Everybody else sees "Join?" at the top of the screen, for 20 seconds. Nobody has to.
3. **It starts when two said yes.** Others can still join until the loot is at the drop-off.
4. **A marker** shows on both maps, and Navigate leads you there. One line says what to do now, and it is never more than 8 words.
5. **At the end** a short card: what you brought, everybody's part, and one worst award. "Most sacks lost: 7".

| Topic            | Quota                                                 | Free roam                                            |
| ---------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Is it there      | Yes                                                   | Yes                                                  |
| New jobs         | Three every morning: a quick, a medium and a big one  | Three at Start. A new one for every one you did      |
| How many         | Two a day. The second pays 60%                        | As many as you like. The same one not twice in a row |
| Pay              | A part of the quota of today                          | The same, as if it were day 1                        |
| A job that fails | Is gone for today                                     | Comes back after 5 minutes                           |
| Too late         | A job is not offered when the day is too short for it | Never                                                |

**It replaces the crew job.** Row 127 says one a day, and row 153 names three. All three live on:

| Idea of the README (row 153) | Becomes       |
| ---------------------------- | ------------- |
| Big robbery                  | Interest Free |
| Cash van                     | Slow Money    |
| Two cars                     | Mind the Ramp |

- **The hit list stays.** That is for you alone. While friends do a group job, you can go on with it.
- **Alone in the city** the app shows no group jobs, as row 127 says. It says "Bring a friend".
- **A big job fits a day of 15 minutes only when you start early.** So the ship is something for the morning.

## 9. Pay

The rule: **a job pays a part of today's quota.** The quota grows with the players and the days, so the pay does too. One rule, and
nothing to tune twice. It assumes that a normal team just makes its quota in a normal day. Only playing can show that.

| Pay    | Minutes | Safe part | All of it | The same minutes of a normal day |
| ------ | ------- | --------- | --------- | -------------------------------- |
| Quick  | 5 to 6  | 25%       | 45%       | 37%                              |
| Medium | 7 to 9  | 40%       | 70%       | 53%                              |
| Big    | 9 to 11 | 55%       | 95%       | 67%                              |

- **The safe part** pays about three quarters of what the same minutes bring on a normal day. But you also keep what you wreck
  on the way.
- **All of it** pays 1.2 to 1.4 times as much as those minutes.
- **Never the whole quota.** Even the perfect ship leaves something to do.

On normal, with the same step every day (M, worked out from `quotaOf` in `room/run.ts`). For the whole team together:

| Players and day   | Quota   | Quick: safe, all | Medium: safe, all | Big: safe, all   |
| ----------------- | ------- | ---------------- | ----------------- | ---------------- |
| 2 players, day 1  | $6,250  | $1,560, $2,810   | $2,500, $4,380    | $3,440, $5,940   |
| 4 players, day 1  | $8,750  | $2,190, $3,940   | $3,500, $6,130    | $4,810, $8,310   |
| 4 players, day 5  | $15,750 | $3,940, $7,090   | $6,300, $11,030   | $8,660, $14,960  |
| 4 players, day 10 | $24,500 | $6,130, $11,030  | $9,800, $17,150   | $13,480, $23,280 |
| 8 players, day 1  | $13,750 | $3,440, $6,190   | $5,500, $9,630    | $7,560, $13,060  |

- **Against the README:** a crew job pays "about 3 normal jobs", so $1,500 to $3,000. When each of four players gets that, it is up to
  $12,000 together, on a quota of $8,750. Too much. When the team has to share it, it is too little. A part of the quota solves both.
- **Against a stolen car:** the README says $1,500 to $3,000. In the game a chop shop now pays $140 to $840 (M, `play/dealers.ts`). So first look at
  that, or everybody only does jobs.
- **The split:** equal parts, as carried cash (row 51). Each part is in its own bag at the drop-off. Bags wait for who is not there. And yes,
  a friend can take yours.
- **Heat at the drop-off:** the buyer pays 10% less for every light of whoever brings it. So lose the police first, or do not. Both work.
- **It still has to go to the bank.** With heat the door stays shut (row 295). That last trip is the real end of the job.

## 10. Ranking

| Place | Job               | Why here                                                                                                                           |
| ----- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Slow Money        | All of it happens on the street, where everything works already. It gives us six parts. The cash van was decided already (row 153) |
| 2     | Snow Day          | The owner's own idea. Adds the hall, the alarm and the waves. The best "one more sack" of all                                      |
| 3     | Swing Shift       | Cranes and containers work already. Most to talk about, and least shooting. Its clues and its containers come back on the ship     |
| 4     | Ship Happens      | The owner's own idea, and the biggest moment. Waits for boats you steer, which row 133 needs too                                   |
| 5     | Reality Check     | Small. Turns the police we have into a job                                                                                         |
| 6     | Toll Free         | Small. I read about nothing like it in the other games                                                                             |
| 7     | Fuelish Behaviour | Small. Uses the biggest explosion of the game                                                                                      |

- **These three are three kinds of fun:** a chase, a shootout with greed, and a puzzle where you shout.
- **Boats can be built beside them.** They stand on their own, and the hit list wants them too.
- **Want something to play sooner?** Reality Check needs only the board and the drop-off. It can go before Snow Day.
- **Test each with 2, 3, 4 and 8** before the next one. And once with somebody who closes the browser halfway.

## 11. What I could not check

- **Team lives in GTA Online** (2, 1 and 0). Only in a search summary. The pages did not open.
- **How much one hit costs** in the GTA bank heist. No source gives an amount, only the floor of 55%.
- **What most players like best.** I found one writer and guide sites. The pages with lists by players did not open.
- **Payouts of GTA Online.** Guides differ, because the amounts changed in July 2026. So I use only how they relate.
- **How slow a loot bag makes you in Payday 2.** Only a summary: 25 to 75% of your speed for heavy ones ([guide][s-bags]).
- **The study with 60 players** about laughing together. Two pages with it did not open.
- **Trader deliveries of Red Dead Online.** Nothing I opened says how they work.
- **5 to 8 players.** Hardly any of these games has it. All I write about it is my own idea.
- **Our own numbers.** Nobody played any of this. The seconds are worked out from walking speed and distance.

## 12. Questions for the owner

1. Do group jobs replace the one crew job a day (row 127)? My advice: yes, three on the board and two a day.
2. May the difficulty also change the number of guards? Row 53 says it only changes the quota. My advice: yes.
3. Is there a group job for who plays alone? My advice: no, as row 127 says.
4. Boats: may you steal every boat you see, or only buy one (question 141)? It decides how the ship job begins.
5. Do we call it cocaine, or "washing powder" with a wink? My advice: the wink.
6. Heat at the drop-off: 10% less for each light, or no deal before the police are gone? My advice: 10% less.

## Sources

All opened on 2026-12-26, except the three marked S.

[g-missions]: https://gta.wiki/w/Missions_in_GTA_Online
[g-heists]: https://gta.wiki/w/Heists_in_GTA_Online
[g-casino]: https://www.slashskill.com/gta-online-diamond-casino-heist-guide-best-approach-every-vault-target-max-payout/
[g-cayo]: https://www.gtaboom.com/cayo-perico-heist-payout-list-cooldowns-bonus-payouts-and-all-targets-035d
[g-auto]: https://www.gtaboss.gg/gta-5-online/guides/all-about-auto-shops
[g-salvage]: https://gta-top.com/en/guides/gta-online-salvage-yard
[g-bell]: https://www.gtaboss.gg/gta-5-online/guides/how-to-complete-the-cluckin-bell-farm-raid-in-gta-online
[g-sell]: https://www.gtaboss.gg/gta-5-online/businesses/special-cargo-warehouses
[g-survival]: https://gta.wiki/w/Survival
[g-events]: https://gta.wiki/w/Freemode_Events
[g-pacific]: https://gta.wiki/w/The_Pacific_Standard_Job
[g-top]: https://gta-top.com/en/gta-online/heists
[g-ship]: https://gta.wiki/w/The_Cargo_Ship_Robbery
[g-kotaku]: https://kotaku.com/gta-online-heists-ranked-1843398762
[g-vans]: https://steamcommunity.com/app/271590/discussions/0/3196994590372118306/
[g-six]: https://sixcentral.co.uk/guides/heists-compared
[g-time]: https://timesaver.gg/blog/gta-online-best-heists-ranked-2026
[o-pd2]: https://en.wikipedia.org/wiki/Payday_2
[o-pd3]: https://www.theaureview.com/games/game-review-payday-3/
[o-rdo]: https://screenrant.com/red-dead-online-blood-money-opportunities-missions-bad/
[o-lethal]: https://en.wikipedia.org/wiki/Lethal_Company
[o-repo]: https://en.wikipedia.org/wiki/R.E.P.O.
[o-drg]: https://deeprockgalactic.wiki.gg/wiki/Missions
[o-drgscale]: https://deeprockgalactic.wiki.gg/wiki/Difficulty_Scaling
[o-sot]: https://mcvuk.com/development-news/when-we-made-sea-of-thieves/
[o-monaco]: https://en.wikipedia.org/wiki/Monaco:_What%27s_Yours_Is_Mine
[o-l4d]: https://steamcdn-a.akamaihd.net/apps/valve/2009/GDC2009_ReplayableCooperativeGameDesign_Left4Dead.pdf
[o-l4dcoop]: https://steamcdn-a.akamaihd.net/apps/valve/2009/GDC2009_ReplayableCooperativeGameDesign_Left4Dead.pdf
[o-cook]: https://www.pushsquare.com/news/2018/08/interview_chewing_the_fat_with_overcooked_2_developer_ghost_town_games
[o-hell]: https://blog.playstation.com/2024/03/12/helldivers-2-how-arrowhead-turned-the-twin-stick-shooter-original-into-a-bombastic-ps5-sequel/
[o-space]: https://en.wikipedia.org/wiki/Spaceteam
[o-cycle]: https://en.wikipedia.org/wiki/The_Cycle:_Frontier
[o-social]: https://www.gamedeveloper.com/design/what-developers-can-learn-from-the-indie-social-co-op-games-topping-the-steam-charts
[o-paper]: https://journal.binus.ac.id/index.php/jggag/article/view/14384/5832
[o-dead]: https://bigosaur.com/blog/165-soaw-death
[o-essay]: https://experimental-gameplay.org/blog/co-op-design-harder-than-competitive
[o-phone]: https://www.gameanalytics.com/reports/2026-mobile-pc-gaming-benchmarks
[o-late]: https://steamcommunity.com/app/548430/discussions/1/3874841853286181098/
[o-scale]: https://www.gamedeveloper.com/game-platforms/making-a-better-single-player-and-co-op-experience
[s-namu]: https://en.namu.wiki/w/Grand%20Theft%20Auto%20Online/%EC%8A%B5%EA%B2%A9
[s-coop]: https://www.researchgate.net/publication/221516170_Understanding_and_evaluating_cooperative_games
[s-bags]: https://steamcommunity.com/sharedfiles/filedetails/?id=515185411
