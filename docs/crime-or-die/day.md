# Crime or Die: two modes, the day and the quota (chunk 7)

What makes it a game with an end: days, an amount the team has to bring to the bank, and a run that is over when
that fails. Beside it a mode without any of that (rows 290 to 292). The rules come from the [design](README.md) and
its rows in [decisions.md](decisions.md).

## Slices

| #   | Slice             | What you get                                                                                   | State           |
| --- | ----------------- | ---------------------------------------------------------------------------------------------- | --------------- |
| 7A  | Two modes         | Free roam or Quota, picked in the lobby. The saved game keeps it                               | Built           |
| 7B  | The day           | A clock that runs out, the quota at the top of the screen, a warning, and ending it early      | Built           |
| 7C  | The night         | How the day went, everybody ready, a city that is whole again. Or the end of the run           | Built           |
| 7D  | The bank          | Walk in, and hand your cash to a teller. Four kinds of bank, by the part of town               | Built           |
| 7E  | Selling cars      | Chop shops all over the city, beside the buyers in the harbour (feedback 148)                  | Not begun       |
| -   | Hospitals, police | Going into them too. The research is there: [46 and 47](research/README.md) (feedback 146)     | Later           |
| -   | Safehouses        | The owner has ideas of their own for them (feedback 147). Upgrades and the night shop go there | Waits for those |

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

All of it is in `room/run.ts`, without a screen and with tests.

| What          | How it works                                                                                               | Rows     |
| ------------- | ---------------------------------------------------------------------------------------------------------- | -------- |
| How long      | 15 minutes, from 8:00 to 23:00 in the city                                                                 | 16       |
| The first day | Begins when everybody's device has the city, or after a minute                                             | -        |
| The quota     | $5,000 for one player, and a quarter of that more for every other. Who is there when the day begins counts | 82, 101  |
| It grows      | 10, 20 or 30% of the first day, every day. Or on top of the day before                                     | 53, 115  |
| What counts   | Only what is in the bank that day. More than the quota does not count for tomorrow                         | 15, 18   |
| Two minutes   | Everybody hears that the day is almost over, and the clock turns red                                       | 84       |
| End it early  | In the app "Today", once the quota is there. Everybody who is connected has to agree                       | 113, 128 |
| At the end    | What you still have on you is gone                                                                         | 30       |
| Leaving       | Whoever leaves the game in the middle of a day leaves their cash behind. A lost connection costs nothing   | 84, 107  |

## A night

- **The report:** what is in the bank against the quota, over the day as a line, what everybody earned, and who did
  best and worst. Cash counts for who earned it, not for who brought it to the bank (row 135).
- **Not in it yet:** heat over time, because there are no police, and the longest jump. No made-up numbers (row 278).
- **Everybody ready**, and the next day begins. After a minute the owner can go on without the others (row 84).
- **The next morning** everybody stands where they began, healthy, on foot and with $0. Armour, weapons, bullets and
  clothes stay. The picking of a safehouse (row 55) waits for what safehouses become.
- **Buyers in the harbour** want a bit more again of what they had enough of (row 143).
- **Missed the quota:** "Lights out", with the days, the total and a highlight for everybody. The saved game is marked
  as ended (rows 95 and 292).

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
- **With heat the door stays shut**, and it says why (row 295). Who is inside already can always get out, but no teller
  helps them. There are no police yet, so `World.heat` is always 0. The cheat "Heat on or off" shows how it feels.
- **In Free roam** you can walk in and look round. Nobody there asks for your cash.
- **To find one:** green on both maps, and "Closest banks" is the first group of "Go to".
- **The drawings are text**, one character for every metre (`shops/bankplans.ts`), and they stretch to the building.
  Hospitals and police stations can use the same reader (`shops/plan.ts`).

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
- **A quota game always has a clock** of one hour a minute, whatever the preset of the map says.
- **What somebody did today** is counted on the owner's device (`Tally`), and is in the save too.

## For testing

In the app Cheats, only in previews: "Bank $5,000", "2:10 left", "15 seconds left" and "Heat on or off". "Go to" puts
you before the door of every bank.
