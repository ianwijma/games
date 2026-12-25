# Hospitals

You wake up in a hospital when nobody helped you, you can walk into every room of it, and the people there do their work. The
rules come from rows 307 to 310 and 316 to 319, the plans from [research 48](research/48-inside-a-full-hospital.md).

## The hospitals

| Plan                         | Its building                 | Floors        | Rooms | People at 14:00 and 03:00 | State |
| ---------------------------- | ---------------------------- | ------------- | ----- | ------------------------- | ----- |
| The park: Back Again General | `hospital-park`, 61 to 89 m  | Ground, first | 40    | 96 and 50                 | Open  |
| The cross: Crossed Fingers   | `hospital-cross`, 62 to 90 m | Ground, first | 57    | 137 and 71                | Open  |
| The tower                    | `hospital-tower`             | -             | -     | -                         | Shut  |
| The small ones               | `hospital`, without a block  | -             | -     | -                         | Shut  |

In 25 maps that were counted there is one park in every city, and one to three crosses. Two of those 56 crosses stand on ground
that climbs more than 0.8 m, and stay shut. The others come next, in this order (row 316).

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

**The park.** One long building with a porch.

| Floor  | At the back                                                                              | At the front                                                                                              |
| ------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Ground | Kitchen, laundry, pharmacy with a robot, X-ray and CT with a control room, waste, morgue | The long ward, main hall, toilets, emergency with four bays, resuscitation, ambulance hall, a glass porch |
| First  | Operating room, sterile department in three parts, a second operating room, laboratory   | Two wards, New Faces (row 317), a day room, three rooms of intensive care                                 |

**The cross.** Four arms round a hall with a round desk. Upstairs there is a hole in the floor, and you look down on that desk.

| Arm             | Ground                                                                                     | First                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Back            | Kitchen, laundry, waste, stores, morgue                                                    | Six rooms of intensive care, round a desk with screens                                            |
| Towards garden  | Two doctors, the ward where you wake up, with doors to the garden                          | Four wards, the sleep clinic, nurses                                                              |
| Towards the bay | Emergency with six bays, medicine, resuscitation with two tables, a hall for the ambulance | Two operating rooms, a room for after it, the sterile department                                  |
| Front           | Chemist, café, gift shop, CT, X-ray, security, toilets                                     | Laboratory, pharmacy with a robot, lecture room, staff room, changing room, on call, the director |

- **No two operating rooms look the same (row 318).**

| Operating room | What you see on the table                                                                 | When          |
| -------------- | ----------------------------------------------------------------------------------------- | ------------- |
| Park, 1        | As much blood as with the guns                                                            | Day and night |
| Park, 2        | A green cloth and no wound                                                                | By day        |
| Cross, 1       | A green cloth with a small red spot                                                       | Day and night |
| Cross, 2       | Nobody. They are done, but one tool is gone, so they count them again and look in the bin | Day and night |

- **Whoever walks in on an operation gets a long look:** hands in the air, five seconds, and then they go on (row 319).
- Two flights of stairs and a lift join the floors.

## Who is there

- Everybody has a round by the clock of the room, as in a [police station](stations.md). So they are at the same place for all
  players.
- Every job has a colour you can tell from above: nurses teal, support workers lilac, surgeons green, doctors white, porters
  grey, the crew of the ambulance orange. Patients wear a pale blue gown.
- A doctor goes past the beds with three students. A porter pushes somebody to X-ray. Three cooks stand at the line with
  trays. One drawer in the morgue snores.
- Only in the cross: a clown with balloons, somebody with a traffic cone on their head, a volunteer at the piano who knows one
  song, a lecture with a skeleton, a doctor who sleeps in the sleep clinic while the patients cannot, and doctors on call who
  jump out of bed and run.
- Who works there gets up after a blow and goes on. Visitors run when something bangs. Patients stay in bed.

## How it is made

| File                                           | What                                                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `shops/hospitalplans.ts`                       | What the signs of a plan mean, and the list of hospitals                                      |
| `shops/hospitalpark.ts`, `hospitalparkup.ts`   | The two floors of the park: the drawing, the rooms, the lines on the floor and all the rounds |
| `shops/hospitalcross.ts`, `hospitalcrossup.ts` | The same for the cross                                                                        |
| `shops/hospitalscenes.ts`                      | What people do in more than one hospital, such as an operation                                |
| `shops/hospitalkit.ts`                         | What every sign stands for                                                                    |
| `draw/hospitalthings.ts`                       | The 34 things that only stand in a hospital                                                   |
| `play/indoors.ts`, "Hospitals"                 | The bed, the gown, being patched up, and the way outside                                      |
| `shops/jobs.ts`, `draw/folk.ts`                | What everybody wears, how somebody lies in a bed or on a table, and what a porter pushes      |

- **The rest is shared with the police stations:** see [how those are made](stations.md#how-it-is-made).
- **A hospital is drawn whole, and never stretches or turns round.** The porch and the ambulance hall are part of the drawing,
  and a space is outside. In a smaller or bigger building every sign is 0.8 to 1.17 m.
- **The hole in the floor is a painting** of the desk below it, smaller because it is further away. The two who sit there move,
  but they are not the real ones.
- **Others see you in your gown** without a word more over the wire than "in bed" or "in a gown".
- **To look at one:** the map maker, "Buildings", "Hospital park" or "Hospital cross", "Inside".
- **Tests** walk through the hospitals of five cities, look whether every bed is free, and play a visit to each kind.
