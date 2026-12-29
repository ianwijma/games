# Research 52: how boats really move

For row 465: boats that feel like boats. Two pages go with it, published with `pa`:

- "How boats really move", page `908gu27y`: this research with graphs.
- "Boat yard", page `o1ojcy9z`: sail the same boat in four ways, with votes. Read those with `pa data o1ojcy9z list --json`.

## What makes a boat a boat

1. **The engine steers.** It pushes at the stern and turns with the wheel, so the stern swings out. Without gas hardly anything is left
   of the steering. The boat turns round a point at about a third from the bow.
2. **It climbs over its own wave.** Speed in the water stops at about 1.34 times the root of its length in feet, in knots. Around half
   the root of g times its length (14 km/h for a Splashback) the bow is up and it is hard work. Above that it planes.
3. **No brakes.** Only the engine the other way, with about half of its force.
4. **It holds on sideways much more than forwards,** and in Vice City just so: per step it keeps 70 to 90% of its speed sideways and
   99.8% of that forwards.
5. **Water pushes back.** On the plane only a short flat piece touches the water, so a short wave is a ramp. A wake is highest when the
   boat is on its hump, and not at full speed.

## Numbers from real boats

| What                                | Found                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| On the plane                        | 3.5 to 4 s (5.5 to 7.3 m), 5 to 10 s for a cruiser of 10 m                   |
| From nothing to 48 km/h             | 7, 9.2 and 10.2 s for the same three small ones                              |
| Turning with the engine at 30°      | 22 to 25 degrees a second at 3 to 9 m/s, for a rubber boat of 4.6 m          |
| Reverse                             | 60 to 80% of the push forwards for ships. We take 45% for an outboard        |
| Waves in a bay of 2 km              | 6 cm at wind force 2, 15 cm at 4, 28 cm at 6. Ours are higher, or nobody sees them |
| Wake of a ski boat at 35 to 39 km/h | 18 cm high at 30 m away                                                      |
| Slamming                            | Up to 4 times the weight of the boat, on a small passenger boat              |

**Not found:** how far boats of this size glide, how much speed a hard turn costs, and a timed test of a dinghy. Those are estimates.

## Other games

- **Vice City** does all of the above in a few lines, and it is the closest to what we want. We learned from how it is built, and copied
  nothing.
- **Riptide GP:** the makers began with a real simulation, called it too realistic, and made the water softer.
- **Wave Race 64** is praised for its waves, and everybody says that it takes getting used to.
- **Complaints that come back:** too slippery, too slow to turn, open water is boring, and getting stuck at a shore.
- Nothing useful was found on Far Cry, Watch Dogs, and the boats of Chinatown Wars.

## The prototype

`~/.t3/userdata/crime-or-die-boats`: `src/boat.ts` has the boat, `measure.mts`, `rough.mts` and `wake.mjs` sail it through tests, `look.mjs`
and `spots.mjs` try the page.

| Way           | What it is                                                     | 50 km/h after | Glides | Turning back takes |
| ------------- | -------------------------------------------------------------- | ------------- | ------ | ------------------ |
| Today         | `paddle` of the game, on flat water                            | 2.3 s         | 87 m   | 45 m               |
| **Speedboat** | In between: 1.7 times the push, twice the grip, and some help  | 3.5 s         | 107 m  | 61 m               |
| Real          | The numbers of real boats, and nothing that helps              | 6.3 s         | 215 m  | 89 m               |
| Arcade        | 3.2 times the push, four times the grip, turns nearly by itself | 2 s           | 38 m   | 48 m               |

All with the Splashback. Advice: Speedboat (question 255).

## For the game, after the choice

- `boat.ts` in place of `paddle`. For the rest of the game a boat stays a loose car.
- Waves follow from the weather and the clock of the room, so every page has the same ones without anything over the wire.
- Wakes are only on your own page, but they push every boat there. Two pages can differ by a few centimetres.
- The police boats steer with the same boat, so they need more room to turn. Test that they still get round a pier.
- A boat that sails its round becomes a loose one when somebody takes it, as a car in traffic does.
