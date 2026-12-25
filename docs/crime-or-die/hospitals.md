# Hospitals

You wake up in a hospital when nobody helped you, you can walk into every room of it, and the people there do their work. The
rules come from rows 307 to 310 and 316 to 319, the plans from [research 48](research/48-inside-a-full-hospital.md).

## The hospitals

| Plan                         | Its building                | Floors        | Rooms | People at 14:00 and 03:00 | State |
| ---------------------------- | --------------------------- | ------------- | ----- | ------------------------- | ----- |
| The park: Back Again General | `hospital-park`, 61 to 89 m | Ground, first | 40    | 96 and 50                 | Open  |
| The cross                    | `hospital-cross`            | -             | -     | -                         | Shut  |
| The tower                    | `hospital-tower`            | -             | -     | -                         | Shut  |
| The small ones               | `hospital`, without a block | -             | -     | -                         | Shut  |

There is one park in every city: in all 25 maps that were counted. The others come next, in this order (row 316).

## What happens to you

| What            | How                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| You wake up     | In one of eight beds with a green blanket, in a gown and without your cash (rows 307 and 308). No two friends in one bed |
| You get up      | Walk, or press "Get up". The green line on the floor goes to the street                                                  |
| You go outside  | On foot, or at once with the button "Go outside". Outside you have your own clothes again                                |
| You are hurt    | At a free bed, or at a turquoise counter, "Patched up" costs $40 (row 309). You lie still for 10 seconds                 |
| You get up soon | Then you are only as much better as the time you lay there                                                               |
| You find one    | "Go to" has a group "Hospitals", and the map of the phone a ring at its door                                             |

As long as not every hospital is open, you wake up in the closest one on your island that is. On an island without one you
stand before the door of the closest, as before.

## What there is

| Floor  | At the back                                                                              | At the front                                                                                              |
| ------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Ground | Kitchen, laundry, pharmacy with a robot, X-ray and CT with a control room, waste, morgue | The long ward, main hall, toilets, emergency with four bays, resuscitation, ambulance hall, a glass porch |
| First  | Operating room, sterile department in three parts, a second operating room, laboratory   | Two wards, New Faces (row 317), a day room, three rooms of intensive care                                 |

- **No two operating rooms look the same (row 318).** In the first you see as much blood as with the guns, and it goes on day
  and night. In the second, by day only, there is a green cloth and no wound. The one with a small red spot comes in the cross.
- **Whoever walks in on an operation gets a long look:** hands in the air, five seconds, and then they go on (row 319).
- Two flights of stairs and a lift join the floors.

## Who is there

- Everybody has a round by the clock of the room, as in a [police station](stations.md). So they are at the same place for all
  players.
- Every job has a colour you can tell from above: nurses teal, support workers lilac, surgeons green, doctors white, porters
  grey, the crew of the ambulance orange. Patients wear a pale blue gown.
- A doctor goes past the beds with three students. A porter pushes somebody to X-ray. Three cooks stand at the line with
  trays. One drawer in the morgue snores.
- Who works there gets up after a blow and goes on. Visitors run when something bangs. Patients stay in bed.

## How it is made

| File                                         | What                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `shops/hospitalplans.ts`                     | What the signs of a plan mean, and the list of hospitals                                      |
| `shops/hospitalpark.ts`, `hospitalparkup.ts` | The two floors of the park: the drawing, the rooms, the lines on the floor and all the rounds |
| `shops/hospitalkit.ts`                       | What every sign stands for                                                                    |
| `draw/hospitalthings.ts`                     | The 31 new things                                                                             |
| `play/indoors.ts`, "Hospitals"               | The bed, the gown, being patched up, and the way outside                                      |
| `shops/jobs.ts`, `draw/folk.ts`              | What everybody wears, how somebody lies in a bed or on a table, and what a porter pushes      |

- **The rest is shared with the police stations:** see [how those are made](stations.md#how-it-is-made).
- **A hospital is drawn whole, and never stretches or turns round.** The porch and the ambulance hall are part of the drawing,
  and a space is outside. In a smaller or bigger building every sign is 0.8 to 1.17 m.
- **Others see you in your gown** without a word more over the wire than "in bed" or "in a gown".
- **To look at one:** the map maker, "Buildings", "Hospital park", "Inside".
- **Tests** walk through the hospitals of five cities, look whether every bed is free, and play a visit.
