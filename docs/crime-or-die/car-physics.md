# Crime or Die: cars with real weight

Cars lean on their springs, fly off ramps, are thrown over by a blast, and can end up on their roof. It goes into the
game with the ragdolls (row 289).

The research behind it, with pictures and a yard to drive in, is on two private pages of the owner:
[Cars with real weight](https://artifact.wijma.cloud/page/fg1j46lf) and
[Car physics yard](https://artifact.wijma.cloud/page/dubbn51p). An older one shows the driving itself:
[How our cars drive](https://artifact.wijma.cloud/page/3jctx8ux). The other pages are in [ragdolls.md](ragdolls.md#see-it-move).

## The one rule

**On its wheels a car drives exactly as before.** The driving is `drive()` in `drive/car.ts`, and nothing there
changed. The springs only show what it does: they never touch where a car goes or how it turns. A test drives every
vehicle for 15 seconds with and without springs, and both must end up in exactly the same spot.

Why not real tyres and real tipping: our tyres hold about twice the weight of the car, and a real car tips over at
about 1.4 times. Then 16 of the 17 kinds that were measured would roll over in a normal corner. So how far a corner
leans a car has a limit, at 55% of what it takes to tip.

## What the owner chose

| Question                | Choice (2026-12-25)                                                              |
| ----------------------- | -------------------------------------------------------------------------------- |
| Explosions              | Some cars flip: the ones close by. Further off they hop                          |
| On your roof            | Steer to roll back, or get out. After 6 seconds it catches fire                  |
| Help in the air         | Enough to land a straight jump on the wheels. With one side on the ramp you roll |
| Rolling over in a crash | Only high vehicles, and only in a hard crash                                     |

## What happens when

| What                       | What you see                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------- |
| A corner, gas, the brake   | The body leans, at most about 8 degrees                                             |
| A ramp, a kerb, a slope    | It follows the ground with four wheels                                              |
| A jump                     | It flies on as it left the ramp, turns a little towards the ground below, and lands |
| A blast close by           | The near side goes up first, and the car goes over. A bus only rocks                |
| A fuel truck that blows up | The same, from much further away                                                    |
| Hit hard from the side     | From 1.7 m high, and from 6.5 m/s (23 km/h) sideways, it can go over                |
| On its side or its roof    | It slides on with sparks. The screen says "Upside down", and how to get back        |
| Rolling back               | Steer to a side. A bus takes longer than a car                                      |
| Its body hits the street   | Damage, broken glass and a shaking picture, by how hard it hits                     |

Water, hooks, lifts and car parks work as before.

## How it works

| File                    | What                                                                            |
| ----------------------- | ------------------------------------------------------------------------------- |
| `drive/heft.ts`         | All of the physics. Knows nothing of the game or the screen                     |
| `play/town.ts`          | Loose cars, damage, blasts and crashes. `Loose.heft` is null for a flat car     |
| `play/world.ts`         | The car you drive: rolling back, and the fire after 6 seconds                   |
| `room/wire.ts`          | How a car is turned, for the other pages                                        |
| `draw/solids.ts` and up | Boxes that are turned in space, with a light side, a dark side and a dark belly |

1. **Springs.** Four wheels, each with a spring and a damper. They push the body up and down and lean it.
2. **On two wheels or more** `drive()` moves the car. What that changes in its speed leans the body.
3. **In the air** only gravity and its own spin move it, plus the help towards the ground.
4. **On its body** the 8 corners of its box hit and scrape over the street.
5. **Standing still** on its wheels it loses its springs again, and costs nothing.

**Size and weight** follow from what every vehicle already had: length, width, height, mass and axles. No vehicle
needed new numbers.

**With more players** whoever drives a car works it out, as before, and the owner's device does the loose ones. The
others hear how it is turned: 1 byte more for a flat car, 5 for one that leans or lies. In between they slide from
one to the next. Who decides what in a crash is in [ragdolls.md](ragdolls.md), "With more players".

A page from before this change cannot read the cars of a page from after it. The version in `room/game.ts` stayed the
same: that one is about saves, and those did not change.

## What it costs

Measured in the real game in Chrome, per picture, with cars that a blast has just thrown. A picture has 16.7 ms.

| Cars at once | Desktop | The same, slowed down 6 times |
| ------------ | ------- | ----------------------------- |
| 1            | 0.10 ms | 0.15 ms                       |
| 8            | 0.21 ms | 0.90 ms, at worst 3.1 ms      |
| 16           | 0.24 ms | 1.3 ms, at worst 4.1 ms       |

**Not measured yet: a real phone.** Slowing down a desktop is only a stand-in for one.

## Not built yet

- **Trailers, motorbikes, scooters, trams and tracked machines** stay flat, as before. A truck with a trailer too.
- **A save** does not remember that a car lies on its roof. It stands on its wheels again.
- **Sparks** of a scraping car only show on the page of whoever drives it, or in a game alone.
- **Cars do not lie on each other.** They push each other away flat, also upside down.
- **Traffic on its rails** is flat until something hits it.

## Numbers to tune by playing

All in `drive/heft.ts`, unless it says otherwise.

| What                                | Where                            |
| ----------------------------------- | -------------------------------- |
| How far a corner leans a car        | `LEAN`, 0.55. 1 is where it tips |
| How much help it gets in the air    | `HELP`                           |
| How high and how hard a blast flips | `STEEP`, `TWIST` and `FASTEST`   |
| Which ones go over in a crash       | `HIGH` and `TIPS`                |
| How fast it rolls back              | `rate` in `rollBack`             |
| How far it slides on its roof       | `GRINDS`                         |
| When it catches fire                | `BURNS_AFTER` in `play/world.ts` |
| What a hit of its body costs        | `heave` in `play/town.ts`        |
