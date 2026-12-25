# Police stations

You walk into a police station and into every room of it, on two floors, and the people there do their work. The rules come
from rows 310 to 315, the plans from [research 49](research/49-inside-a-full-police-station.md). The police as an opponent
come later: in here nobody does anything back.

## Which are open

| Plan         | Size of the building        | Floors                     | State |
| ------------ | --------------------------- | -------------------------- | ----- |
| District     | From 32 x 29 m to 50 m wide | Ground, first              | Built |
| Headquarters | From 49 m wide              | Ground, first and a cellar | Next  |
| Post         | From 25 x 21 m              | Ground                     | Next  |

A building that has no plan yet stays shut, and has no sign over its door.

## What you can do

| What           | How                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| Walk in        | At the front, by a side door, by the garage, or out over the steel stairs upstairs. It is always open           |
| See where      | The label says "District Police" and the room. The floor too: grey is public, blue police, yellow prisoners     |
| Take           | Stand at the racks of the armoury or the evidence. All is free, as much as you can carry (row 312)              |
| Hit an officer | They fall, get up and go on with their work (row 313). Visitors run when something bangs, officers only look up |
| Find one       | "Go to" has a group "Police stations", the closest first                                                        |

## Who is there

- **Everybody has a round:** a list of places on the plan, with what they do there and for how long. Where they are follows
  from the clock of the game, so it is the same on every device, without a word over the wire.
- **When you stand in their way** they wait three seconds, squeeze past, and catch up.
- **Every 280 seconds somebody is brought in:** out of the car, to the desk, fingerprints, photo, a cell, and out by the
  release door. The officer, the prisoner and the sergeant play it together.
- **By day about 50 people** on the two floors, at night about 23. Around 08:00, 16:00 and 23:00 the shift sits in the
  briefing, and at noon the chief says nothing to four reporters.
- People in the cells wear orange (row 314).

## How it is made

| File                                  | What                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `shops/stationplans.ts`               | The plans as text, the names of the rooms, and the rounds                                     |
| `shops/stationkit.ts`                 | What every sign of a plan stands for, and what lies in the racks                              |
| `shops/civicsite.ts`                  | Which plan fits a building, on which side the garage lies, and the porch                      |
| `shops/civic.ts`, `civicplace.ts`     | From a plan to a room with walls, furniture, stairs and people                                |
| `shops/civicwalk.ts`, `civicwalls.ts` | The way on foot over a plan, and walls thinner than their signs                               |
| `shops/duty.ts`, `shift.ts`           | A round by the clock, and what happens when somebody disturbs it                              |
| `draw/policethings.ts`                | The 20 new things: bars, the custody desk, boards, screens, racks, patrol cars standing still |

- **Everything but the plans, the kit and the drawings is for any building where people work.** The hospital comes next.
- **A plan is 1 m for every character, and at most 1.13 m.** A building that is bigger still gets more floor. What is left of
  a very deep one lies dark behind it.
- **All floors stretch together,** so the stairs stay above each other. The left and the right half stretch apart from each
  other, so the front door stays under the porch.
- **To look at one:** the map maker, "Buildings", "Police station", "Inside".
- **Tests** walk through every station of four cities: every room, every way out and every round.
