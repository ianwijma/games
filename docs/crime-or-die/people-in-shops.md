# People in shops

Who is in a shop, how they come and go, and what they do when something bangs or burns (feedback 342, rows 514 to 517).
It works everywhere with a door on the street: shops, malls, casinos, arcades, banks, hotels and hospitals.

## On an ordinary day

- A shop has a few places for customers. For each of them somebody walks in, looks round, and leaves again. A while later
  there is another one, with a face of their own.
- **You see them on the street.** Some come walking up from further away, others walk by and turn to the door. In the shop they
  wear the same clothes, so you can follow somebody in. When they leave they walk on along the pavement.
- How busy it is follows the clock:

| Kind of place                 | Busiest              | Quietest |
| ----------------------------- | -------------------- | -------- |
| Most shops, and banks         | 11:00 to 17:00       | At night |
| Where you eat                 | At noon and at 19:00 | At night |
| Bars, clubs, casinos, arcades | From 20:00 to 1:00   | At 6:00  |
| Hotels and hospitals          | By day               | Never    |

- Who works there stays. Who sits at a table stays about twice as long as who only looks round.

## Free samples (row 581)

In the two warehouse clubs, **Costcon** and **Pallet Cleanser**, stand two to five tables with somebody in a white hat behind them
(feedback 358). You see FREE in yellow light on the floor before each.

- **Walk up to one** and press "Take", as at a till. It costs nothing.
- **It helps a little:** 8 health, as the cheapest snack. Every table has something else.
- **One each.** At the same table there is another one after a minute. The next table does not know that.
- **Customers like it too:** a few of them stand there more often than anywhere else.
- **Nobody calm behind it, nothing to take:** they ran, froze, hit back or lie on the floor. The same when the table broke.

## When something happens

Only who is close enough notices it, and not everybody runs (rows 560 and 561). Who does what follows from who they are, as
[on the street](weapons.md#people-hit-back-as-built).

| What happens                         | Who notices it                                      |
| ------------------------------------ | --------------------------------------------------- |
| Something breaks, or somebody is hit | Who sees it within 7 metres. The others go on       |
| You point a gun at who works there   | Who sees it within 11 metres                        |
| Somebody dies                        | Who sees it within 12 metres                        |
| A shot, or a car that drives in      | Who sees it within 36 metres, or hears it within 16 |
| An explosion, and a fire             | Everybody                                           |

| What they do             | How                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| Run                      | As below. From an explosion and a fire everybody does                                            |
| Keep still               | They make themselves small and do not dare to move for 4 to 9 seconds. Then customers leave      |
| Look                     | They stop, look at it for a few seconds, and go on with what they did                            |
| Hit back                 | Who was hit, or who has a gun when somebody shoots. After you for 9 to 15 seconds, only in there |
| Come and look, not angry | A guard who did not see it, or else one of who works there, within 16 metres                     |

Where they run to:

| Who                        | A shot, a bang or a gun before their nose                                   | Fire      |
| -------------------------- | --------------------------------------------------------------------------- | --------- |
| Customers                  | Out to the street. To the back room when the one with the gun is in between | Outside   |
| Who works there            | To the back room. Behind the counter when there is none, as in a mall       | Outside   |
| Visitors of a hospital     | Out of the door, or as far away as they can                                 | Outside   |
| Who works in a hospital    | As far away as they can, and back to work after 18 seconds                  | Outside   |
| In a police station        | See [in a station](police.md#in-a-station-row-322)                          | The same  |
| Patients, guards, officers | They stay                                                                   | They stay |

- **"In between"** means: closer to the door than they are, or right on their way to it. With several doors they take one that
  is free. In a big hall they run past somebody who is more than 9 metres away.
- **Never to the back room** when its door is closer to the one with the gun than they are themselves.
- A shot from the street counts too: into a shop, or within 10 metres of its walls. So does a window that breaks, and an
  explosion close by.
- Who hides makes themselves small for about 25 seconds. Then customers leave, and who works there goes back to work.
- A fire right in the only door keeps them in. Nobody runs through it.
- **On the street** they run on, away from you. The first one out stops after a moment and calls the police, as in
  [somebody calls](police.md#somebody-calls-row-324). Stop that one, and nobody comes. In a hold-up nobody of them calls, because
  who stands at the till does that already.
- After a shot, an explosion or a fire nobody comes in for 90 seconds.
- For a thing that breaks nobody calls the police.

## The guards of a casino and a bank

| Where              | How many                                  | What they do                                                                                        |
| ------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A casino (row 562) | 1 to 4, by how big it is                  | See you break or hit something: they come with a stick. You shoot or kill somebody: they take a gun |
| A bank (row 563)   | As many as its plan says                  | Nothing, whatever your heat is. Until you shoot in there, or the police shoot at you: they do too   |
| A hospital         | See [the guards](hospitals.md#the-guards) | A stick, more of them, and then the police                                                          |

- A guard sees you from 18 metres, never through a wall. A shot they always hear.
- A stick costs 10 of your 100, a shot 9. They take turns, so two of them do not hit at the same moment.
- They stop when you are outside, and forget it 12 seconds after they saw you last. Outside nobody comes after you.
- A guard you hit always hits back, also in a bank.

## How it is built

- `shops/inside.ts`: the class `Inside`, one for every shop that somebody is in or close to. Who is in there, one step of all of them, and
  how you get through between them. Its other subjects are functions in `shops/inside/`:

| File          | What                                                                             |
| ------------- | -------------------------------------------------------------------------------- |
| `violence.ts` | Who goes down, lies there and gets up again, who hears it, and who ran out       |
| `holdup.ts`   | Who works at a till, and their hands in the air                                  |
| `station.ts`  | Officers who go after you, hold on to you or shoot                               |
| `guards.ts`   | The guards of a hospital                                                         |
| `breaks.ts`   | What is broken, burned or open to the street, and what still stands              |
| `where.ts`    | Where somebody is: at a till, a rack or a door, in a lift, in a hole in the wall |
| `shop.ts`     | What all of these may ask of the shop                                            |

- `shops/visits.ts`: who is there now, out of the clock of the game and the number of the shop. So every page has the same
  people without a word over the wire.
- `shops/comings.ts`: the doors, coming in and leaving, and where everybody goes when something happens.
- `shops/nerves.ts`: who notices something, and who keeps still, looks, or fights. Also the guards of a casino and a bank.
- `play/scuffles.ts`: what a blow or a shot of theirs costs you.
- `features/callers/`: the street. Only the owner's device lets people walk in and out there.
- `shops/samples.ts`: where the tables with free samples stand: beside the way from the door to the back, before the racks take that
  room. `play/samples.ts` is taking one, and only the page of who plays knows of it.

| What goes over the wire             | From               | Why                                                      |
| ----------------------------------- | ------------------ | -------------------------------------------------------- |
| `leaves`: somebody is out of a door | A page             | Only pages know where everybody in a shop stands         |
| `caller`: somebody walks in         | The owner's device | So they wear the same clothes in there                   |
| `fled`: 4 in 10 of them ran out     | The owner's device | So the shop is empty too for who comes along a bit later |

## Known limits

- Every page lets its own people fight. A friend sees somebody go for you, but not always at the very same spot.
- In a station of the metro or the train people run, keep still or look, but nobody there hits back.
- On another floor of a mall or a hotel they run to the escalator or the lift, and are gone there. They do not come out of the
  door downstairs.
- Nobody gets into the storerooms behind the shops of a mall, so who works there ducks behind the counter.
- About one in sixteen doors has no pavement close by, most of them in an alley. Nobody walks in there from the street.
- In a shop without anybody close to it nothing moves. When you come in, everybody is where they should be by then.
