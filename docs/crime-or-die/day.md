# Crime or Die: two modes, the day and the quota (chunk 7)

What makes it a game with an end: days, an amount the team has to bring to the bank, and a run that is over when
that fails. Beside it a mode without any of that (rows 290 to 292). The rules come from the [design](README.md) and
its rows in [decisions.md](decisions.md).

## Slices

| #   | Slice             | What you get                                                                                | State        |
| --- | ----------------- | ------------------------------------------------------------------------------------------- | ------------ |
| 7A  | Two modes         | Free roam or Quota, picked in the lobby. The saved game keeps it                            | Built        |
| 7B  | The day           | A clock that runs out, the quota at the top of the screen, a warning, and ending it early   | Built        |
| 7C  | The night         | How the day went, everybody ready, a city that is whole again. Or the end of the run        | Built        |
| 7D  | The bank          | Walk in, and hand your cash to a teller. Four kinds of bank, by the part of town            | Built        |
| 7E  | Selling cars      | Chop shops all over the city, beside the buyers in the harbour (feedback 148)               | Built        |
| 7F  | Random            | Another city every day, or every time you start in Free roam (row 300)                      | Built        |
| 7G  | The morning       | The whole city from above, and a vote about the safehouse. Free roam: say where you come in | Built        |
| -   | Hospitals, police | Going into them too: [hospitals](hospitals.md), [police stations](stations.md)              | Built        |
| -   | Safehouses        | A place you walk around in, also at night: [inside a safehouse](safehouses.md)              | Part 1 built |

## Two modes

| Topic               | Free roam                    | Quota                                                  |
| ------------------- | ---------------------------- | ------------------------------------------------------ |
| What you have to do | Nothing                      | Bring enough cash to the bank, every day               |
| You begin with      | $250, fists and a bat        | $0, fists and a bat (row 54)                           |
| The clock           | The time in the city         | How long the day still lasts                           |
| What you break      | Stays broken                 | Is whole again the next morning (row 19)               |
| It ends             | When the owner ends the game | When the quota is missed. That saved game is over then |

- **The mode belongs to the saved game** (row 290). The lobby of a saved game shows it, and nothing there can change
  it. The list of saved games says it too.
- **For another mode in the same city:** a new game with the same city and the same seed.

## A day

The rules are without a screen and with tests: how a day goes on is in `room/run.ts`, and what others may ask of it in `play/run.ts`. What
somebody sees, hears and does of it is in `features/day/`: the morning, the app, what comes up by itself, the two sounds, the night and its
report.

| What          | How it works                                                                                               | Rows     |
| ------------- | ---------------------------------------------------------------------------------------------------------- | -------- |
| How long      | 5, 10, 15, 20 or 30 minutes. In the city it is always from 8:00 to 23:00                                   | 16, 296  |
| It begins     | When the first one goes out of the safehouse. Until then the clock stands still, and it stays 8:00         | 444      |
| The first day | The vote waits until everybody's device has the city, a minute at most                                     | -        |
| The quota     | $5,000 for one player, and a quarter of that more for every other. Who is there when the day begins counts | 82, 101  |
| It grows      | 10, 20 or 30% of the first day, every day. Or on top of the day before                                     | 53, 115  |
| What counts   | Only what is in the bank that day. More than the quota does not count for tomorrow                         | 15, 18   |
| Two minutes   | Everybody hears that the day is almost over, and the clock turns red                                       | 84       |
| End it early  | Once the quota is there: see below. Everybody who is connected has to agree                                | 113, 128 |
| At the end    | What you still have on you is gone                                                                         | 30       |
| Leaving       | Whoever leaves the game in the middle of a day leaves their cash behind. A lost connection costs nothing   | 84, 107  |

**The quota is hit** (feedback 278, row 445). Then the phone says so by itself: it shakes, and a card of the app "Today" comes out
from under the clock.

| The card says        | When                                                  | You answer                 |
| -------------------- | ----------------------------------------------------- | -------------------------- |
| "Quota hit!"         | A moment after the cash is in the bank, for everybody | End the day, or keep going |
| "Ann calls it a day" | A friend wants to go to the next day                  | Me too, or not yet         |
| "You call it a day"  | You said yes, and it says who still has to            | Not yet after all          |
| "Call it a day?"     | You stand on NEXT DAY in the safehouse by day         | Stay there for 3 seconds   |

- **It warns** when you still have cash on you, because that is lost.
- **After 24 seconds** it goes away. The 1 on the app "Today" stays until you looked at it, and there you can do the same.
- **On NEXT DAY** you say yes by standing still, and take it back by walking off. Before the quota it says how much is still to go.
- **How:** what it says is `room/card.ts`, when it comes `room/buzz.tsx`, the card itself `features/day/hud-message.tsx`, and who stands
  there `room/standers.ts`.

## A night

- **Everybody stands in the safehouse** and shops with the money of the team. The door stays shut. See
  [At night](safehouses.md#at-night) (rows 396 and 397).
- **The report** is at mission control there: what is in the bank against the quota, over the day as a line, what
  everybody earned, and who did best and worst. Cash counts for who earned it, not for who brought it to the bank (row 135).
- **Below that line** are the police lights: for every half minute the most that anybody of you had (row 75). A day without any
  heat has none.
- **Everybody on NEXT DAY**, and the next day begins. After a minute the owner can go on without the others (row 84).
- **The next morning** everybody stands at the safehouse they picked, healthy, on foot and with $0. Armour, weapons,
  bullets and clothes stay.
- **Buyers in the harbour** want a bit more again of what they had enough of (row 143).
- **Missed the quota:** "Lights out", with the days, the total and a highlight for everybody. The saved game is marked
  as ended (rows 95 and 292).

## Where you begin

The whole city from above, with a number at every safehouse: one on each island, two on the biggest. Tap one for its
part of town, and how far the closest bank and chop shop are. Drawn first, and the owner chose
[option B](mockups/morning.webp).

| Topic           | Quota (rows 55, 135 and 305)                                      | Free roam (row 306)                              |
| --------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| When            | Before every day, also the first                                  | At every Start, and for whoever joins later      |
| Who says it     | The team. Most votes win, and the owner's counts when it is a tie | Everybody for themselves, with "Begin here"      |
| The clock       | 15 seconds, and 2 once everybody voted. None for who plays alone  | None                                             |
| Nobody says it  | The safehouse of yesterday, or the first one                      | You are not in the city yet, and nobody sees you |
| Friends         | A dot in their colour on what they voted for                      | Where they are on the map                        |
| Whoever is late | Begins at the safehouse of today (row 56)                         | Picks one                                        |
| After a reload  | The day goes on where it was                                      | You are where you were                           |

- **On the line** a safehouse is only a number: every device finds the same ones in the same order (`play/homes.ts`).
- **Before the first day** the vote waits for a device that still makes the city, at most a minute.
- **What you can do in a safehouse** is in [a page of its own](safehouses.md).

## Random

A switch in the World part of the lobby, for a new world only (rows 300 and 304). Without it a world keeps its city.

| Topic            | Free roam                                           | Quota                                                   |
| ---------------- | --------------------------------------------------- | ------------------------------------------------------- |
| Another city     | At every Start                                      | Every morning                                           |
| What comes along | Money, weapons, bullets, armour and clothes         | The same, and what the team has. Cash is gone as always |
| What does not    | Cars, what you broke, and what buyers had enough of | The same                                                |
| In the lobby     | The city of the next Start                          | The city of this day, or at night the one of tomorrow   |
| A reload         | The same city                                       | The same city                                           |

- **Which city it is** follows from the seed that was picked and a number (`room/cities.ts`). So nobody can throw again
  until they like it, and the seed of a day can be typed for a world of its own.
- **At night** the owner's device makes the next city a part at a time (`travel` in `room/game.ts`), so it goes on
  meanwhile. Then every page makes it too, while they are in the safehouse. The next day waits for that.
- **What is still on its way** from the last city does not count: a page says which city it is in (`Controls.city`), and
  a page skips what is older than `Head.since`.

## The bank

You walk in, stand at a teller, and hand over all you have on you with one button (key R). Rows 293 to 295, and the
plans come from [research 46](research/46-banks-and-police-stations.md).

| Bank              | Where                                      | What it is like                                      |
| ----------------- | ------------------------------------------ | ---------------------------------------------------- |
| Shortfall Savings | The poor side and the industry             | Two tellers behind glass, and hardly a chair         |
| Mutual Distrust   | Suburbs, the coast and everywhere else     | Two loose desks on a wooden floor, without any glass |
| Overdraft         | Downtown                                   | Five tellers in a row behind glass, and many desks   |
| Old Money Trust   | The rich side, and the first bank of a map | Six windows with brass round a vault, and red sofas  |

- **A teller is never more than 12 metres from the door,** so you see one when you come in, also on a phone. The queue
  is only there to look at: nobody has to wait.
- **Nearly every bank has a second way out**, at the side or the back. The vault and the offices stay shut: you may look.
- **A few stay shut** (2 of the 57 in three cities): they stand on a hillside, where a flat floor would stick out. They
  have no door and no sign, and no list or map shows them.
- **With heat you walk in as always, but no teller takes your cash** (row 519), and it says so when you stand there. How you
  get heat and lose it again is in [the police](police.md).
- **In Free roam** you can walk in and look round. Nobody there asks for your cash.
- **To find one:** green on both maps, and "Closest banks" is the first group of "Go to".
- **The drawings are text**, one character for every metre (`shops/bankplans.ts`), and they stretch to the building.
  Hospitals and police stations can use the same reader (`shops/plan.ts`).

### Cash that shows

With $2,000 or more on you the bag does not close any more: it is on your back with notes flying out, and everybody sees it (rows
84 and 131). Only in Quota, because in Free roam there is no bank to bring it to.

| On foot with a full bag | How it is                                                    |
| ----------------------- | ------------------------------------------------------------ |
| The police              | See you from half as far again: 82 m from a car, 48 on foot  |
| Somebody on the street  | Always calls, whatever the setting says, and in 2 seconds    |
| Your friends            | See the bag on your back too                                 |
| You                     | Have an eye and an orange edge on your cash, and one warning |

- **In a car nobody sees it.** So drive, go to the bank more often, or let a friend carry a part.
- **A bigger bag** is for sale in a safehouse: [upgrades](safehouses.md#upgrades).
- **How it works:** `showsFrom` in `play/upgrades.ts`, `spies` in `features/police/rules-eyes.ts` and `witness` in
  `features/police/rules-calls.ts`.

## Selling cars

You drive on to the mat before a garage door, stand still and sell with one button (key R). The door swallows the car.

| Chop shop          | Where                                      | Word on the roof |
| ------------------ | ------------------------------------------ | ---------------- |
| Spare Me           | Sheds, factories and tyre shops            | PARTS            |
| Dad's Other Garage | Houses in the suburbs and the country      | DAD'S            |
| Valet Parking      | The rich side, downtown and the good coast | VALET            |

- **How many:** 60 to 70 in a city, at least 600 metres apart. Half of all buildings are within 300 metres of one.
- **The map does not know them** (`play/chops.ts`). Every device looks for walls without a door or a shop window, with a
  free way straight back to the street. What stands on that way, such as a lamp or a parked car, is taken away.
- **They pay 70% of the harbour**, and less again for the same car. Nothing longer than 8.5 metres fits through the
  door: that goes to the shed in the harbour. A wreck goes to the press.
- **To find one:** orange on both maps. On the minimap only while you drive. "Sell what you stole" in "Go to" has the
  closest one.
- **Every buyer has one car at a time**, but two buyers can work at once.

### Supplies and machines

Building sites, yards and factories are full of things that nobody counts (L7, question 238).

| What                                             | How                                                                     | Pays             |
| ------------------------------------------------ | ----------------------------------------------------------------------- | ---------------- |
| Pallets, crates, barrels, cable drums, old tyres | Stop a truck within 14 metres, stand beside one of them, and tap "Load" | $80 for each     |
| A digger, a forklift, a lorry with a trailer     | Drive it away, to the shed in the harbour ("Fell Off a Lorry Ltd")      | What it is worth |

- **What fits:** 8 on a flatbed, where you see it lie. 6 in a closed truck, 4 in a van and 3 on a pickup.
- **Selling:** at the shed in the harbour, or for 70% of that at a chop shop. First what is on it, and then you can still sell the
  truck. So a truck of your own does not have to go.
- **Nobody calls the police for a pallet,** but when they see it themselves it is theft (heat 1).
- **With the truck it is gone,** when that burns or sinks. After the owner reloads it is gone too: a save does not know of it.
- **How it works:** loading is in `features/warehouses/`, and the owner's device counts (`loadsUp` in `rules.ts` there). What the load
  pays, and who sells it, is in `features/dealers/` (`loadOf` and `unloads` in `rules.ts`).

### Wanted cars

Every morning somebody wants three to five models (rows 74, 135, 143 and 410). They pay 3 to 13 times what a chop shop gives
for the same car on another day: the cheap ones gain the most.

| Topic             | How it is                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| What they pay     | $1,500 to $3,000 for one without a scratch, by how special it is. Every dent costs something            |
| Too dented        | With 40% left or less nobody takes it, as with every other car                                          |
| How often         | Once per model and day, for the whole team. After that it is a car like any other                       |
| Where to bring it | Every chop shop, the garage of a safehouse, and the crane in the harbour                                |
| Where to find it  | One of each is parked in a green circle on the big map, 90 metres wide each way. You have to look there |
| Any other one     | Of the same model counts as well, also out of the traffic                                               |
| A new list        | Every morning. In Free roam a minute after the last one is sold                                         |

- **The app "Wanted"** has a picture of every car from above in its real colour, the price, the part of town, and a button that
  leads the way.
- **Close by it has a green ring** (34 metres). While you drive one, the price is under your health.
- **At least one on every island,** as long as the list is long enough (row 143). Expensive ones stand where the money lives.
- **Burned out or sunk before anybody sold it?** Then another one is hidden somewhere else (row 135).
- **Everybody hears of it** when somebody sells one.
- **How it works:** all of it is in `features/dealers/`, with who buys everything else. `rules-wanted.ts` has the rules, and the owner's
  device makes the list (`round.ts`) and hides the cars (`hides` in `room/city.ts`). The pages only know the circles. The saved game keeps
  the list.
- **What others ask stays outside of that folder:** a mat and who it is of in `play/pads.ts`, the models that can be on a list in
  `play/models.ts`, and what a wanted car is called in the town in `play/wished.ts`.

### Store hold-ups

Stand at a till with a gun in your hands, and hold the button (rows 20, 63, 126 and 135). The clerk puts their hands up, and
your bag fills for as long as you hold it.

| Topic          | How it is                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------- |
| How long       | 8 seconds for the whole till, and 4.5 with a friend in the shop                                   |
| Let go sooner  | What is in the bag by then is yours                                                               |
| What it pays   | $250 to $750, by the part of town (row 63), and 15% more or less by how busy the shop is          |
| Best and worst | The rich side and downtown pay most, the countryside and the poor side least                      |
| After that     | The shop is closed for the rest of the day (row 63), also when you let go at once                 |
| In a mall      | Every shop in there closes after the first one. Who is busy at another till can still finish that |
| In Free roam   | A shop opens again after ten minutes                                                              |
| Which shops    | Every shop on the street and in a mall that sells something. Not gun shops: those have more guns  |
| Where not      | Banks, hotels, casinos, hospitals, police stations, warehouses and safehouses                     |

- **The clerk calls the police** after 3 seconds. They come to the door and look for you for a minute, within 90 metres. Whoever
  they see there has heat 2. Whoever is gone by then has nothing (row 324).
- **Of the others in the shop some run,** and [some do not dare to move](people-in-shops.md#when-something-happens). Without
  anybody behind the till there is nothing to hold up.
- **You stand still** while you do it, and cannot shoot. Going down or being arrested ends it, and then you get nothing.
- **It is cash on you,** as everything else you earn, and it counts for you in the report of the day.
- **How it works:** `features/holdups/`. The page counts the seconds and shows what is in the bag. The owner's device checks that
  they stand there with a gun, that it is open, and that nobody was faster than they can be, and pays. A closed shop is one more
  name in the list of what is gone, `shut:<shop>`, so everybody knows it, it is in a save, and it is over the next morning.

### The hit list

Three jobs a day, only for you (rows 50, 62, 110, 126, 129, 133, 135 and 143). Three different kinds of these six:

| Job              | What you do                                                                              | Pays         |
| ---------------- | ---------------------------------------------------------------------------------------- | ------------ |
| Wreck a car      | It is parked on a spot you can see on the map. How you do it is up to you                | $500 to $650 |
| A parcel in time | Pick it up at a door, and be at another door before the clock runs out. 500 to 1,500 m   | $500 to $750 |
| By boat          | Pick it up at a pier, and sail it to another one, on another island when there is one    | $650 to $900 |
| Hold up a shop   | One with a name. Empty at least half of the till yourself. What is in there is yours too | $500 to $600 |
| Four lights      | Have the police after you with heat 4, and lose all of them on your feet                 | $1,000       |
| A coffee shop    | Bring it what it sells, and that is not coffee. One police light, and you throw it away  | $700 to $950 |

- **A coffee shop** (L1, question 237) of the other kind, such as "High Court". There is no clock, so you can take the quiet way.
  Nobody hands you anything while the police are after you.
- **Only what you can do:** no shop as long as you have no gun, and no escape or coffee shop when the police are off.
- **Where:** on the island where your day begins. The last one of the three is sometimes on another one.
- **On the maps** each of them is a red crosshair, and only yours. In the street there is a red ring round the car, the parcel, the
  shop door or the spot where it goes.
- **A parcel starts the clock** when you stop at it. Then the pink line leads to where it goes. Driving past that door is enough.
- **In a boat** there is no pink line, because no street leads there. The pin at the edge of the minimap says which way.
- **Too late, on the ground or arrested?** It lies where it was, and you can try again as often as you like.
- **Somebody else was first,** or a fire was? Then there is another one on your list (row 135).
- **New ones** every morning. In Free roam a minute after you did all three.
- **The app "Hit List"** has the three cards. As long as you are in the middle of one, a line at the top says what to do and how long
  you still have. The report of the day knows who ran the most errands.
- **How it works:** all of it is in `features/hitlist/`. The rules are in `rules.ts`, without the city. The owner's device finds the places
  (`host.ts`) and looks ten times a second how it stands (`round.ts`). For a boat it looks for a way over the water first
  (`play/sailing.ts`): not every lake leads to the sea. The saved game keeps the lists, but not what you had with you.

### What damage pays

Everything you break and everybody you knock over pays something (rows 18, 41, 80, 81, 123 and 135). The amount floats up from
where it happened. What it comes to depends on five things:

| What             | For whom | How it works                                                                                          |
| ---------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| Combo            | You      | Something else within 4 seconds makes it a quarter more, up to ×3. The same thing only keeps it alive |
| Boring           | You      | The same thing again pays 15% less every time, down to a quarter. After a minute it is as new         |
| Heat             | You      | Every light adds 20%, so at heat 5 everything pays twice                                              |
| A tired district | The team | After $2,500 in one part of town it pays a quarter less there. It gets over $150 of that a minute     |
| The same car     | The team | A wreck of the same model again pays 20% less, down to a third. One is forgotten every four minutes   |

- **The badge on your cash** says how much a combo is. It runs empty until the next hit.
- **Different things** are: somebody on foot, a dent in a car, a wreck, a small thing on the street, a lamp post, a fence, a food
  cart, a window, a wall, furniture, a front, an explosion and a jump.
- **What breaks at once** is one amount, with one step of the combo for every sort of thing. So a rocket into a shop can be at
  ×1.75 already: the front, a window, a wall and what stands there.
- **An explosion** pays $25 for everybody it knocks out, on the street and behind the windows of the shops (feedback 274). One that
  sets off the next is still one amount, at the end. Measured in the five busiest shopping streets: a car $400 to $1,000, and a
  tanker with all it sets off $4,500 to $8,900. Before that it was $370 to $740, and $1,650 to $2,800.
- **A wreck** adds a step to a combo, but does not pay more because of it. Otherwise two wrecks beat a stolen car (row 143).
- **A jump** pays $20 for every half second without a wheel on the ground, from half a second on, and is a step of the combo.
- **Grey amounts** are of things you did too often.
- **The report of the day** has the best combo and the longest jump.
- **How it works:** the rules are in `play/combo.ts`, and only the owner's device counts. A page hears what every hit came to
  (`gain` in `room/wire/events.ts`), and `room/gains.tsx` lets it float.

## How it fits in

| Question                | Who says so                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| How the day stands      | The owner's device. The whole state of the run goes to everybody whenever anything about it changes         |
| How much time is left   | Every page works it out from the clock of the city. So nothing goes over the line for it                    |
| Somebody banks          | Their page reports it. The owner's device checks that they are inside, close to a bank, and moves the money |
| Another day began       | Every page sees that the number of the day went up. So who was away at that moment does it as well          |
| The city is whole again | The owner's device makes a new town (`LiveCity.dawn`), as after a load. A page puts everything back itself  |
| A reload by day         | Goes on where it was (row 291): the run is in the save, and it goes by the clock of the city                |

- **The hour:** every morning the clock is put ahead to 8:00 (`Head.later`). Trams, traffic and tractors go on as they
  were, so no timetable jumps.
- **A quota game always has a clock** that goes from morning to evening in one day, whatever the preset of the map
  says. A day of 15 minutes is one hour a minute.
- **The rules belong to the world** (row 297): mode, difficulty, growth and length are in the save, and the lobby of a
  saved game cannot change them.
- **What somebody did today** is counted on the owner's device (`Tally`), and is in the save too.

## For testing

In the app Cheats, only in previews: "Bank $5,000", "2:10 left", "15 seconds left" and "One more heat". "Go to" puts
you before the door of every bank.
