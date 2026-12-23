# 43. Planes that move

Looked up on 2026-12-24 for feedback 100: nothing moved at an airport. Research 25 has the airports themselves.

## What real ones do

| Part                | How long or how fast                                         | Source                      |
| ------------------- | ------------------------------------------------------------ | --------------------------- |
| Touchdown to taxi   | About 26 s of braking, from 250 km/h to 55 km/h (737)        | Log of a flight simulator   |
| Off the runway      | 20 km/h round a right-angled corner, 75 to 90 at a fast exit | Wikipedia, Brake to Vacate  |
| Taxi                | 33 km/h, and 22 in corners. 2 to 20 minutes                  | The same log, ZeroTurb      |
| Pushed back         | 5 to 10 minutes from ready to rolling on its own             | A trade article, HappyFares |
| Run before lift-off | 30 to 40 s for an A320 or 737, which lifts off at 270 km/h   | HappyFares                  |

How long a plane stands at the gate was not in what we found. Nothing about where they wait before the runway
either.

Sources: [Virginia Tech](https://atsl.cee.vt.edu/content/dam/atsl_cee_vt_edu/redim/Flight_Simulation_of_High_Speed_Runway_Exits.pdf),
[Brake to Vacate](https://en.wikipedia.org/wiki/Brake_to_Vacate),
[pushback](https://www-static.allthingsontimeperformance.com/wp-content/uploads/2019/06/112_FLTOPS.pdf),
[HappyFares](https://www.happyfares.in/blog/how-airplane-takeoff-works/),
[ZeroTurb](https://zeroturb.com/blog/flight-phases-explained).

## What we build

Every airport keeps one to three stands free for planes that come and go. All other planes stay parked.

1. A tug pushes the plane back, and it turns.
2. It taxis over the real taxiways of the plan, waits a moment, takes off and climbs away.
3. 22 to 55 seconds nothing happens.
4. Another plane lands, brakes, taxis to the same stand and parks. It stays there until its turn comes again.

Only one moves at a time, so they never meet. A round takes 6 to 22 minutes. Runways are shorter than real
ones, so everything goes a bit quicker: lift-off at 245 km/h, taxi at 40.

Where a plane is follows from the clock alone, as with the herds of animals. So every player sees the same,
and an airport nobody looks at costs nothing. The ways are made with the map, in `map/airroutes.ts`.

A plane on the ground is in your way, and one that rolls throws you aside. You walk and drive below the wings.
