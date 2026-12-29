# Crime or Die: container ships

Feedback 211 (P42), rows 393 to 395: container ships that sail round the islands. You climb on board, walk over the deck while
it sails, and take the wheel. The job on top of it is [Ship Happens](jobs.md#ship-happens).

## What there is

- **About ten of them** on one big round outside all islands, 340 metres from the outermost shores. There they meet no bridge, no
  quay and no pier. The map on the phone shows every one of them.
- **106 metres long, 22 wide.** At the stern a tower with the bridge on top, then four rows of containers, and an open bow.
- **They sail at 17 km/h,** all in the same direction. That is slower than every [boat](boats.md), and much faster than you swim.

## On board

| What                  | How                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| **Climb up**          | A yellow ladder on both sides, close to the stern. From a boat beside it, or out of the water           |
| **Walk**              | Between the containers are lanes, along the railing is a path. The ship takes you along                 |
| **Fight**             | A container stops bullets. Down a lane they fly from the tower to the bow                               |
| **Fall off**          | The railing holds you. Only at the ladders it is open: there you step off into the water                |
| **Take the wheel**    | At the door of the tower, on the yellow mat. One at a time. The others go on walking about              |
| **Steer**             | It answers after seconds, turns a quarter in half a minute, and does 27 km/h at most                    |
| **Let go**            | You stand on the mat again. Without anybody at the wheel it glides on, slower and slower                |
| **Run into the land** | The shore stops the whole length of it. A bump costs a ship nothing, but a small boat before it is gone |

- **Nobody steals it from you:** as long as somebody has the wheel, nobody else can take it.
- **When nobody is close any more,** a ship that still keeps its course goes on with its round. One that you steered away and left
  is on its round again too.
- **After a reload of the owner's page** all ships are on their round. Who stood on one swims beside it.

## Not there yet

- **A crew.** Only the ship of the job has guards on board. On all others there is nobody.
- **Containers that open.** In the job they go one by one, and cost or pay something.
- **Going into the tower.** It has a door, and no inside.
- **Other ships** you can walk on, such as the ferry and the tanker.
- **The police at sea:** see [boats.md](boats.md).
- **A small shift between two screens:** on the screen of who steers, friends on deck stand up to two metres behind where they are,
  because the news is on its way.

## For who builds on it

- `play/vessel.ts` has the plan in metres of the ship itself: `a` along it to the bow, `b` to the right. `toMap` and `toShip` turn
  one into the other. The picture in `draw/ship.ts` follows the same plan.
- `play/ships.ts` keeps them. Far away a ship is only a picture on its round (`traffic/rounds.ts`), that follows from the clock.
  From 190 metres it is a loose car of the family `boat` that steers itself, and it goes back at 430 metres.
- **The deck** is a flat ramp at 6 metres in `Floors`, so walking, falling and landing work as everywhere. Containers and railings
  are walls at that height in `Stands.floating`, that move along with every step.
- **Who goes along:** whoever plays does that on their own page (`World.carried`). Everybody else, bags and blood are moved by
  `Ships.drags`.
- A name such as `back:field:...` in the list of what is gone says that something is not gone any more.
