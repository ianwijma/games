# Police stations

You walk into a police station and into every room of it, and the people there do their work. The rules come from rows 310 to
315, the plans from [research 49](research/49-inside-a-full-police-station.md). Since [the police](police.md) are there, they
do something back (row 322).

## The stations

| Plan         | Size of the building | Floors                     | Rooms | People at 14:00 and 03:00 |
| ------------ | -------------------- | -------------------------- | ----- | ------------------------- |
| Headquarters | From 46 x 32 m       | Ground, first and a cellar | 48    | 84 and 34                 |
| District     | From 32 x 29 m       | Ground, first              | 30    | 48 and 23                 |
| Wide post    | From 34 x 20 m       | Ground                     | 14    | 14 and 8                  |
| Post         | From 24 x 20 m       | Ground                     | 10    | 9 and 6                   |

The biggest one that fits is taken. In a building that is up to a third wider than its plan, both ends lie dark. Smaller than a
post, and the building stays shut, without a sign over its door: 3 of 24 stations on eight maps. The wide post is not in the
study. Many buildings are long but not deep, and the post looked empty in them.

## What you can do

| What           | How                                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Walk in        | At the front, by a side door or by the garage. It is always open                                                 |
| Get out        | By the same doors. Upstairs over steel stairs along the wall, and out of the cellar by two doors in the ground   |
| See where      | A small label with the name of every room. The floor too: grey is public, blue police, yellow prisoners          |
| Take           | Stand at the racks: armoury, evidence, kit room, special unit, lost property. As much as you can carry (row 312) |
| Hit an officer | Heat 2, and every officer who saw it comes after you (row 322). Taking something in front of one does the same   |
| Get caught     | An officer holds on to you for a second, and you wake up in a cell here, in an orange suit (row 321)             |
| Find one       | "Go to" has a group "Police stations", the closest first                                                         |

## Who is there

- **Everybody has a round:** a list of places on the plan, with what they do there and for how long. Where they are follows
  from the clock of the room, so it is the same on every device, without a word over the wire.
- **When you stand in their way** they wait three seconds, squeeze past, and catch up.
- **Every 260 to 300 seconds somebody is brought in:** out of the car, to the desk, fingerprints, photo, a cell, and out by
  the release door. The officer, the prisoner and the sergeant play it together.
- In the two big ones the shift sits in the briefing around 08:00, 16:00 and 23:00, and at noon the chief says nothing to the
  press.
- People in the cells wear orange (row 314).

## How it is made

| File                                  | What                                                                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| `shops/stationplans.ts`               | What the signs mean, and the District. The others: `stationbig.ts` and `stationsmall.ts`     |
| `shops/stationbigground.ts` and more  | Who is on that floor of the headquarters. Also `stationbigfirst.ts`, `stationbigcellar.ts`   |
| `shops/stationkit.ts`                 | What every sign of a plan stands for, and what lies in the racks                             |
| `shops/civicsite.ts`                  | Which plan fits a building, on which side the garage lies, and the porch                     |
| `shops/civic.ts`, `civicplace.ts`     | From a plan to a room with walls, furniture, stairs and people                               |
| `shops/civicwalk.ts`, `civicwalls.ts` | The way on foot over a plan, and walls thinner than their signs                              |
| `shops/duty.ts`, `shift.ts`           | A round by the clock, and what happens when somebody disturbs it                             |
| `draw/policethings.ts`                | The 23 new things: bars, the custody desk, boards, screens, racks, kennels, a shooting range |

- **Everything but the plans, the kit and the drawings is for any building where people work.** The
  [hospitals](hospitals.md) use it too.
- **A plan is 1 m for every character, and at most 1.13 m.** A building that is bigger still gets more floor. What is left of
  a very deep one lies dark behind it.
- **All floors stretch together,** so the stairs stay above each other. The left and the right half stretch apart from each
  other, so the front door stays under the porch.
- **A cellar has number -1.** It is the last floor in the list of a building, and the ground floor the first.
- **To look at one:** the map maker, "Buildings", "Police station", "Inside".
- **Tests** walk through every station of five cities: every room, every way out and every round.
