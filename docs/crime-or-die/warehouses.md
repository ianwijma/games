# Crime or Die: warehouses

Feedback 213 (P44): you can go into the warehouses of the industrial area. They are also the place for the drug warehouse of
feedback 212: see [jobs.md](jobs.md).

## What there is

- **Dozens in every city:** every distribution hall in an industrial area that is at least 48 metres wide, has level ground, and
  lies on a street. Eight firms own them, such as Lost in Transit ("It was fine when it left") and Dead Stock.
- **One big hall** of up to 46 by 32 metres, right behind the front: high racks in rows, a lane for a van with a yellow box to
  load in, a forklift, pallets that nobody put away, and an office in a corner with the boss.
- **Two or three ways in:** the small door, the big door, and in some of them a steel door at the side.
- **"Closest warehouses"** is a group in "Go to" on the phone.

## The big door

| Way              | What happens                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| **From inside**  | Stand by the chain beside it and press "Open the big door". Up it goes, for everybody. It costs nothing |
| **From outside** | It does not open. Go in by the small door first, or let a friend do it                                  |
| **With a car**   | Through it from 29 km/h, a lorry from half of that. It costs a crash, as a wall does (row 374)          |
| **The setting**  | "Only through windows and doors" counts it as a door. With "Off" it always holds                        |
| **How long**     | It stays open until the next day, also after a reload. Without days it stays open                       |

- **Open, the hall is a part of the street,** as a shop that somebody drove into: cars drive in and out, bullets fly both ways,
  and from 7 metres you look right in. See [driving-in.md](driving-in.md).
- **Everything in there breaks** as in a shop, and pays as much.

## For who builds on it

- `shops/warehouse.ts` finds the halls and furnishes them. `depot` in the room has the big door, the chain, the lane and the place
  for a van, so a job knows where everything is.
- The hall works like the ground floor of a mall, as a bank does: see `towerOf` in `shops/floors.ts`.
- `features/warehouses/` has what somebody does there: the chain of the big door, and supplies out of a yard onto a truck. See
  [day.md](day.md#supplies-and-machines). The building itself is not in there, because the jobs and the drawing use it too.
- `liftGate` in `rules.ts` of that folder opens the door: every piece of it goes into the list of what is gone, with the names
  `lift:` and `front:` of that hall. A page asks for it with the report `gate`.
- `draw/depot.ts` draws the door from both sides, and the walls of the office.
