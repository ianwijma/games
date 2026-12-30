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
- **Nobody behind it, nothing to take:** after a shot, a fire or a punch. The same when the table broke.

## When something happens

| Who                        | A shot, a bang or a gun before their nose                                   | Fire      |
| -------------------------- | --------------------------------------------------------------------------- | --------- |
| Customers                  | Out to the street. To the back room when the one with the gun is in between | Outside   |
| Who works there            | To the back room. Behind the counter when there is none, as in a mall       | Outside   |
| Visitors of a hospital     | Out of the door, or as far away as they can                                 | Outside   |
| Who works in a hospital    | As far away as they can, and back to work after 18 seconds                  | Outside   |
| Patients, guards, officers | They stay                                                                   | They stay |

- **"In between"** means: closer to the door than they are, or right on their way to it. With several doors they take one that
  is free.
- A shot from the street counts too: into a shop, or within 10 metres of its walls. So does a window that breaks, and an
  explosion close by.
- Who hides makes themselves small for about 25 seconds. Then customers leave, and who works there goes back to work.
- A fire right in the only door keeps them in. Nobody runs through it.
- **On the street** they run on, away from you. The first one out stops after a moment and calls the police, as in
  [somebody calls](police.md#somebody-calls-row-324). Stop that one, and nobody comes. In a hold-up nobody of them calls, because
  who stands at the till does that already.
- After that nobody comes in for 90 seconds.

## How it is built

- `shops/visits.ts`: who is there now, out of the clock of the game and the number of the shop. So every page has the same
  people without a word over the wire.
- `shops/comings.ts`: the doors, coming in and leaving, and where everybody goes when something happens.
- `play/callers.ts`: the street. Only the owner's device lets people walk in and out there.
- `shops/samples.ts`: where the tables with free samples stand: beside the way from the door to the back, before the racks take that
  room. `play/samples.ts` is taking one, and only the page of who plays knows of it.

| What goes over the wire             | From               | Why                                                      |
| ----------------------------------- | ------------------ | -------------------------------------------------------- |
| `leaves`: somebody is out of a door | A page             | Only pages know where everybody in a shop stands         |
| `caller`: somebody walks in         | The owner's device | So they wear the same clothes in there                   |
| `fled`: everybody runs out          | The owner's device | So the shop is empty too for who comes along a bit later |

## Known limits

- On another floor of a mall or a hotel they run to the escalator or the lift, and are gone there. They do not come out of the
  door downstairs.
- Nobody gets into the storerooms behind the shops of a mall, so who works there ducks behind the counter.
- About one in sixteen doors has no pavement close by, most of them in an alley. Nobody walks in there from the street.
- In a shop without anybody close to it nothing moves. When you come in, everybody is where they should be by then.
