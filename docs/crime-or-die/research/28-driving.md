# 28. Driving: how cars should behave and feel

Base for the car model of Crime or Die. Decisions used: 12, 21, 38, 66, 135, 142 to 151.

## Recommendation

1. **Build a two-axle car**: one front tyre, one rear tyre, each with a grip limit. GTA 1 did the same. [V 1]
2. **Treat each axle as its own small mass.** The sums stay simple and stable, also at walking pace. (Section 4)
3. **Use game grip**: about 2 to 2.5 g for cars. Real tyres give 0.9 g. GTA V also uses 1.5 to 2.5. [V 22, 24, 25]
4. **The thumb points where the car must go. The game steers, and slows down for the corner.** With that help a sedan can
   take an 11 m street corner from 30 m/s. Without it the limit is 19 m/s. [M]
5. **Point the front wheels where the front axle must travel.** Countersteer then comes for free.
6. **Handbrake = less rear grip, only while held.** It fades by itself between 35 and 50 degrees of slide.
7. **Heavy vehicles do not drift.** They answer slowly, need room and stop late. That is their character.
8. **Traffic is cheap**: it follows its lane and becomes a real car only when hit. GTA 1 did this. [V 2]
9. **A trailer follows its hitch**, with one formula. Limit the steering so it cannot fold. Help with reversing.
10. **Glancing hits slide.** You lose the speed into the wall, plus some scraping.
11. **The camera looks ahead first and zooms second.** Not seeing it coming is a complaint that keeps coming back.
12. **Two steps of 1/60 s per game tick.** Host and phone run the same code with the same step.
13. **Core gap:** `predict` in `@games/realtime` returns only a point. A car also needs heading, speed and spin.

## How to read this

| Tag   | Meaning                                                                                       |
| ----- | --------------------------------------------------------------------------------------------- |
| **V** | Read on the source. Many web pages were read through a tool that pulls out the relevant part. |
| **M** | Measured or calculated by me, mostly with a throw-away prototype of the model in section 4.   |
| **I** | My own inference or proposal.                                                                 |
| **S** | Search summary only.                                                                          |

Numbers in `[ ]` point to the sources. 10 m/s = 36 km/h. 1 g = 9.8 m/s².
**Nobody has driven this model yet.** M means "the numbers work", not "it feels good".

## 1. Top-down driving games

| Game                   | Praised                                                                         | Hated                                                                                | Tag      |
| ---------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------- |
| **GTA 1**              | Zooms out with speed.                                                           | Crashes into things you could not see. "Cars turn like shopping trolleys."           | V 4, 5   |
| **GTA 2**              | Every car has its own 17 handling numbers.                                      | No good review of the driving found.                                                 | V 6, 7   |
| **Chinatown Wars**     | The car straightens itself along the street.                                    | "Seriously touchy" steering. Many crashes.                                           | V 8      |
| **Retro City Rampage** | Camera shifts ahead of the car. One reviewer loved steering by stick direction. | The same reviewer found car-relative steering "very awkward".                        | V 9, 10  |
| **Micro Machines V4**  | Pure arcade racing.                                                             | Camera hides sharp bends. The leader sees less road.                                 | V 11     |
| **Absolute Drift**     | A clean corner feels great. [S]                                                 | On phones nearly every tester blamed the controls: "sluggish", "fiddly", too drifty. | V 12     |
| **Art of Rally**       | "Being able to see everything". Made more predictable than Absolute Drift.      | The maker: fixing one handling value usually changes others.                         | V 13, 14 |
| **Circuit Superstars** | "Sheer amount of subtlety". Smooth driving wins.                                | One review calls it unpredictable. [S]                                               | V 15     |
| **Pako**               | Two touch zones. A slide works as a brake. [S]                                  | A small correction swerves you across the street.                                    | V 16     |
| **Reckless Getaway 2** | Simple arrows. [S]                                                              | Cars drift off a straight line, no throttle. [S]                                     | S        |
| **Geneshift**          | "Damn fun".                                                                     | No natural loss of grip. One player disliked steering by stick direction.            | V 17, 18 |
| **American Fugitive**  | Full speed is "incredibly satisfying".                                          | Fast cars "felt like jello". Trees and traffic show up too late.                     | V 19     |

For Hotline Miami I found nothing useful about driving. **Lessons (I):**

- **Sight is part of handling.** GTA 1, Micro Machines and American Fugitive all lose points on it.
- **Slippery plus touch is the worst mix.** See Absolute Drift and Pako.
- **Help quietly.** Dan Houser wanted Chinatown Wars "a little forgiving", without babying. [V 20]
- **Steering by stick direction splits people.** Row 21 makes it a setting. Good: keep both.

**What GTA 1 did.** An open project rebuilt it from the original program. [V 1, 2] It is GPL: learn from it, copy no code.

- A flat body with two tyres on the centre line. The handbrake lowers the rear side grip factor from 1.5 to 0.6.
- A car that goes straight on a road is quietly lined up with it.
- Traffic has no forces. A hit turns it into a real body. When nearly still, it turns back.
- Engine power drops after 25 of 100 damage. At 100 the car explodes.

**GTA 2 data** [V 7] (no known units): bus mass 30, top 0.215, rear stability 2.5. Taxi 14.5, 0.219, 1.0. Sports car GT-A1
14.5, 0.450, 1.25. Bug 6.3, 0.235, 1.5. So: big = heavy, slow and very stable. Fast cars go twice as fast as a taxi.

## 2. 3D open world cars

**GTA V `handling.meta`** [V 21, 22]

| Field                            | Meaning                                                    |
| -------------------------------- | ---------------------------------------------------------- |
| `fMass`                          | Kilos. Only matters in crashes, not for speed or handling. |
| `fInitialDriveForce`             | Pull. Times 10 is roughly m/s².                            |
| `fInitialDriveMaxFlatVel`        | Top speed of the engine, without drag.                     |
| `fBrakeForce`, `fHandBrakeForce` | Brake strength. The handbrake locks the rear wheels only.  |
| `fSteeringLock`                  | Largest wheel angle in degrees. Shrinks with speed.        |
| `fTractionCurveMax` / `Min`      | Grip before sliding / while sliding, roughly in g.         |
| `fTractionCurveLateral`          | Slip angle range in degrees.                               |
| `fDriveBiasFront`                | 0 = rear drive, 1 = front drive. [S]                       |

Real values, from a community copy of the stock file: [V 24]

| Vehicle            | Mass  | Drive force | Top | Grip max / min | Slip angle | Brake (front share) | Handbrake | Lock | Front drive |
| ------------------ | ----- | ----------- | --- | -------------- | ---------- | ------------------- | --------- | ---- | ----------- |
| Blista (hatch)     | 1200  | 0.23        | 135 | 2.05 / 1.75    | 21.5       | 0.6 (0.65)          | 0.4       | 36   | 1.0         |
| Banshee (sports)   | 1200  | 0.34        | 148 | 2.42 / 2.32    | 22.5       | 1.0 (0.55)          | 0.7       | 40   | 0           |
| Dominator (muscle) | 1600  | 0.29        | 145 | 2.25 / 1.80    | 22.5       | 0.8 (0.65)          | 0.8       | 40   | 0           |
| Baller (SUV)       | 2400  | 0.21        | 130 | 1.90 / 1.55    | 19         | 0.6 (0.65)          | 0.32      | 35   | 0.6         |
| Burrito (van)      | 2500  | 0.16        | 130 | 1.95 / 1.70    | 22         | 0.6 (0.64)          | 0.5       | 35   | 0           |
| Mule (box truck)   | 5500  | 0.11        | 100 | 1.50 / 1.30    | 16         | 0.25 (0.6)          | 0.2       | 37   | 0           |
| Bus                | 9000  | 0.12        | 100 | 1.45 / 1.35    | 15         | 0.35 (0.65)         | 0.4       | 35   | 0.5         |
| Phantom (lorry)    | 12000 | 0.21        | 123 | 1.65 / 1.55    | 20         | 0.8 (0.45)          | 0.15      | 40   | 0           |
| Police             | 1400  | 0.20        | 145 | 2.55 / 2.45    | 22.5       | 0.9 (0.53)          | 0.6       | 40   | 0           |
| PCJ (motorbike)    | 250   | 0.26        | 130 | 2.05 / 2.02    | 22.5       | 1.3 (0.6)           | 1.3       | 42   | 0           |

Sliding costs only 1 to 20% of the grip: a slide is soft, not a cliff. The muscle car loses the most. [M]
Vice City worked the same way: bus 5500 kg with grip 0.65, Cheetah 1200 kg with grip 1.3. [V 25b]

| Game               | Point                                                                                                               | Tag  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- | ---- |
| **GTA IV vs V**    | Fans of IV want weight; V is "super arcadey and twitchy". They admit IV has "chronic understeer". (A GTA IV forum.) | V 26 |
| **Driver**         | "Big tail-out slides", "soft suspension, too much power for the chassis".                                           | V 27 |
| **Mafia**          | You feel weight and differences between cars. But slow cars make flat chases.                                       | V 28 |
| **Saints Row**     | (2022) Handbrake so strong that any car drifts. Easy side swipe. Small bumps can launch you.                        | V 29 |
| **Burnout**        | A quick brake tap starts the drift.                                                                                 | S    |
| **NFS Heat**       | The throttle sets the drift angle. Older ones felt "on-rails".                                                      | V 30 |
| **Rocket League**  | No gearbox, a force curve, mass left out of driving, simple side grip, 120 fixed steps a second. "Start simple."    | V 31 |
| **Criterion talk** | Physics first, small help on top, the camera is part of handling.                                                   | S 32 |

**For us (I):** weight means slow to answer and slow to stop. It must not mean "does not turn". From above you cannot see a
car dive, so show weight with a small lean, tyre marks and sound.

## 3. Which physics model

| Model                       | How                                           | Good                                             | Bad                                                            | Use             |
| --------------------------- | --------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------- | --------------- |
| **A. On rails**             | A position along a lane                       | Almost free                                      | Cannot be pushed                                               | Traffic         |
| **B. Split speed**          | Sideways speed fades away                     | 20 lines                                         | No front and rear, no real countersteer                        | Old test car    |
| **C. Two axles, limited**   | Each axle stops its side slip, up to its grip | Drift and understeer come by themselves. Stable. | Needs tuning                                                   | **Player cars** |
| **D. Tyre curve**           | Force from a curve over the slip angle        | Realistic                                        | Divides by speed: shakes near standstill [V 33]. Many numbers. | No              |
| **E. Four wheels, springs** | Full 3D                                       | Real weight and jumps                            | Costly, and mostly invisible from above                        | No              |

- C is close to the well-known Box2D top-down tutorial: cancel side slip up to a maximum. Lower maximum = more skid. [V 34]
- **Friction circle:** `side² + along² <= limit²`. [V 36] We keep it: braking and power eat side grip.
- **Weight transfer:** the load moves by `h / L x m x a`. [V 35] Leave it out first. You barely see it from above. [I]

**The old test car** (model B), judged from its code. Numbers are M.

| Good: keep it                                      | Missing or wrong                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| Steering by thumb direction works and is short     | No handbrake, no clean reverse, no slowing for corners                    |
| Fixed steps of 1/120 s, so a drive can be repeated | One car. No classes, no mass.                                             |
| Slopes, jumps, water, tunnels and rain             | Turns like a toy: 39 m/s² (4 g) at 20 m/s                                 |
| Slides along walls. Camera looks ahead and zooms.  | A round body of 1.3 m. A bus does not fit, and a hit never turns the car. |

It reaches 46 m/s and stops in 36 m. Fun, but every vehicle would feel the same.

## 4. The model to build

**The trick.** Let `a` and `b` be the distance from the centre of mass to the front and rear axle, and `L = a + b`. Choose
the turning inertia as `I = m x a x b`. Then a push on one axle does not move the other. [M, from the formula] The car is
two point masses. All sums use speeds and accelerations, so **mass only matters in crashes**, as in GTA V.

- `u` = forward speed, `v` = sideways speed, `w` = spin. Front axle side speed: `v + a w`. Rear: `v - b w`.
- Tightest circle: `R = L / tan(lock)`. At speed: `R = u² / grip`. Most spin the tyres can hold: `grip / u`.
- Front wheel angle for a wanted spin `r`: `atan2(v + a r, u)`. If the tail slides out, `v` changes and the wheels
  countersteer by themselves.

```ts
const DT = 1 / 60; // two of these per game tick of 1/30 s
// car: x, y, h (heading), vx, vy, w, steer. p: the vehicle's numbers (section 7). GRIP: the surface (section 6).
function step(car, p, input, GRIP) {
  let u = car.vx * cos(car.h) + car.vy * sin(car.h);
  let v = -car.vx * sin(car.h) + car.vy * cos(car.h);
  const speed = hypot(u, v),
    au = max(abs(u), 1),
    H = car.h;
  const slide = u > 3 ? abs(atan2(v - p.b * car.w, u)) : 0;
  // 1. The handbrake fades in a big slide, and so does the gas.
  const hand = input.hand ? 1 - clamp((slide - 0.6) / 0.25, 0, 1) : 0;
  let gas = input.gas,
    brake = input.brake;
  if (slide > 0.5) gas *= 1 - 0.8 * clamp((slide - 0.5) / 0.35, 0, 1);
  // 2. The most spin allowed now.
  const grip = min(p.gripFront, p.gripRear) * GRIP;
  let most = min(au / p.minRadius, (0.95 * grip) / au);
  if (input.hand) most = min(au / p.minRadius, max(most, p.steerRate * 0.5));
  // 3. Thumb direction to wanted spin. Slow down when the corner is sharp.
  const off = turnTo(car.h, input.direction),
    sharp = abs(off);
  const spin = clamp(p.steerRate * off, -most, most);
  if (!input.hand && sharp > 0.35) {
    const corner = sqrt(0.9 * grip * p.minRadius * 1.6);
    const allowed = p.top + (corner - p.top) * sqrt(clamp((sharp - 0.35) / 0.9, 0, 1));
    if (u > allowed) {
      gas = 0;
      brake = max(brake, clamp((u - allowed) / 2, 0, 0.8));
    } else gas = min(gas, clamp((allowed - u) / 2, 0, 1));
  }
  // 4. Turn the front wheels. 0.9 is the countersteer help.
  const want = clamp(
    0.9 * atan2(v + p.a * spin, au) + 0.1 * atan2(p.L * spin, au),
    -p.lock,
    p.lock,
  );
  car.steer += clamp(want - car.steer, -p.steerRate * DT, p.steerRate * DT);
  // 5. Tyres: stop the side slip, never harder than the grip.
  let vf = v + p.a * car.w,
    vr = v - p.b * car.w;
  const bite = 1 - exp(-DT / p.bite);
  const curve = (s) => 1 - 0.2 * clamp((abs(s) / max(speed, 3) - 0.12) / 0.35, 0, 1); // a slide costs 20%
  const slipF = vf * cos(car.steer) - u * sin(car.steer);
  const useF = brake * 0.5,
    useR = max(useF, p.loose * gas * clamp(1 - u / p.top, 0, 1));
  const capF = p.gripFront * GRIP * DT * curve(slipF) * sqrt(1 - useF * useF);
  const capR =
    p.gripRear * GRIP * DT * curve(vr) * sqrt(1 - useR * useR) * (1 + (p.handGrip - 1) * hand);
  const jf = clamp(-slipF * bite, -capF, capF),
    jr = clamp(-vr * bite, -capR, capR);
  const before = u * u + v * v;
  vf += jf * cos(car.steer);
  vr += jr;
  u -= (jf * sin(car.steer) * p.b) / p.L;
  v = (vf * p.b + vr * p.a) / p.L;
  car.w = (vf - vr) / p.L;
  // 6. On the gas, give back half of the energy the bend ate.
  const after = u * u + v * v;
  if (gas > 0 && before > after && speed > 1) {
    const k = sqrt((after + before) / 2 / after);
    u *= k;
    v *= k;
  }
  // 7. Engine, brake, handbrake, rolling out. toward0 never passes zero.
  const goal = p.top * input.push; // thumb push, 0..1
  const pull = p.launch * gas * max(0, 1 - (max(u, 0) / (1.02 * p.top)) ** 2);
  if (gas > 0 && u < goal) u += min(goal - u, pull * DT);
  u = toward0(u, p.brake * (brake + 0.35 * hand) * GRIP * DT);
  if (gas === 0 && brake === 0) u = toward0(u, (1.5 + 0.06 * abs(u)) * DT);
  // 8. Move.
  car.vx = cos(H) * u - sin(H) * v;
  car.vy = sin(H) * u + cos(H) * v;
  car.h += car.w * DT;
  car.x += car.vx * DT;
  car.y += car.vy * DT;
}
```

Input: `minRadius = sqrt(R² - L²)` and `lock = asin(L / R)`, with `R` = half the turning circle minus half the width.
Not in the prototype: reverse, slopes, air, crashes. Take slopes and air from the old car. In the air tyres do nothing.

| Point       | Finding                                                                                                           | Tag  |
| ----------- | ----------------------------------------------------------------------------------------------------------------- | ---- |
| Cost        | About 160 ns a step on the dev machine. Finding walls will cost more than tyres. Phones not tested.               | M    |
| Step size   | A 6 s drive ended about 2 m apart at 1/60 and 1/120. At 1/30 it was 12 m off. Never mix steps.                    | M    |
| Same result | `sin`, `exp` and `atan2` may differ slightly between browsers. So predict and correct; never expect equal bits.   | S    |
| Today       | `@games/realtime`: 30 ticks and 15 snapshots a second. `predict` replays unhandled controls, but returns a point. | V 40 |
| Needed      | Own car in the snapshot: x, y, heading, vx, vy, spin, steer. Replay from there.                                   | I    |
| Correction  | Small error: fade the picture over 0.1 to 0.2 s. Big error or crash: jump.                                        | I    |
| Other cars  | Hard to predict, says Rocket League. [V 31] Show them a bit late. The host decides crashes.                       | V, I |

**Traffic (I):** rail (model A) until hit, shot or fleeing. Then loose (model C). Nearly still for 2 s near a lane: glide
back to the rail. Driver: San Francisco also took far cars out of the physics and placed them on their path. [V 3]

## 5. Feel

**Thumb to car** (all I; the first three are what the prototype does)

| Thumb                                                           | Car                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Push (dead zone 12%)                                            | Sets the wanted speed                                                                |
| Up to 20 degrees off                                            | Turns without slowing                                                                |
| 20 to 70 degrees off, or more                                   | Brakes to corner speed while turning                                                 |
| Almost straight back (over 165 degrees), moving                 | U-turn. Pick a side and keep it, or it flickers left and right.                      |
| Back at standstill (under 1.5 m/s, over 120 degrees)            | **Reverse** (row 151): the tail goes to the thumb                                    |
| While reversing                                                 | Stay in reverse until released, or until the thumb is under 60 degrees from the nose |
| Nose stuck: gas, under 0.5 m/s for 0.4 s, thumb 35+ degrees off | Reverse up to 1 s with opposite steering, then go. Only if it is free behind.        |

- Reverse is the same code with `off = turnTo(car.h + pi, direction)`, and the wheels the other way. Top 8 m/s, big ones 4.
- **Road help:** within 12 degrees of the street and with a calm thumb, line up gently. Chinatown Wars and GTA 1 did it.
  [V 1, 8] A setting. Off while the handbrake is held.
- **Keys:** car-relative. Ramp to full steering in 0.12 s, back in 0.08 s. The brake key reverses after 0.25 s of standing.
- **Pad:** both ways. Dead zone 0.15, curve power 1.5. Every input has the same grip and the same turning limit.

**Delay**

| Fact                                                                                                            | Tag  |
| --------------------------------------------------------------------------------------------------------------- | ---- |
| Racing study: 50 ms is hardly noticed, 100 ms is acceptable, 200 ms is clearly seen.                            | V 37 |
| Touch screens alone take 50 to 200 ms. While dragging, people can notice 11 ms.                                 | V 38 |
| Prototype following a line: under 0.5 m off in all vehicles with 200 ms. At 300 ms the muscle car weaves 1.1 m. | M    |

So the own car moves on the next frame, before the host answers. Add no smoothing filter: the steer rate is the smoothing. [I]

**Drift**

- **Start:** hold the handbrake and point. The rear keeps 20 to 60% of its grip. The nose swings to the thumb.
- **Hold:** the wheels countersteer. Gas keeps loose cars sliding.
- **Limit:** one guide fades the handbrake from 20 to 30 degrees, since its car spun at 35. [V 39] Ours fades from 35 to 50.
- **End:** let go. If the car snaps straight, bring the grip back over 0.15 s. [I]
- No drift by accident: in 10 minutes of random steering no vehicle slid more than 7 degrees. [M]

**Picture and sound (I)**

| Part            | Rule                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Speed-up        | Strong first, then fading. 90% of top speed in 3 to 9 s.                                        |
| Gears           | Sound only, 4 to 6 of them.                                                                     |
| Rolling out     | Slow: a sedan needs 13 s from top speed. [M]                                                    |
| Marks and smoke | When a tyre is at its limit. Smoke from the rear only, never hiding the road.                   |
| Shake           | On hits only. At most 0.3 m, gone in 0.2 s. Can be switched off.                                |
| Weight          | Body leans 0.1 to 0.2 m outwards, slower for big ones. Squeal starts just before the grip ends. |

**Camera.** Needed view ahead = half a second to react plus a full stop. [M]

| At         | Hatch | Van  | Sedan | Sports | Muscle | Bus  |
| ---------- | ----- | ---- | ----- | ------ | ------ | ---- |
| Top speed  | 30 m  | 35 m | 39 m  | 49 m   | 56 m   | 35 m |
| 60% of top | 14 m  | 16 m | 18 m  | 22 m   | 25 m   | 15 m |

- Look ahead 0.6 s of travel, at most 30% of the screen. Follow the **travel direction**, not the nose. [I]
- Short side of the screen: 60 m standing, 110 m at 20 m/s, 150 m at 38 m/s. Lorries 15% more. [I]
- Zoom out in 0.8 s, zoom in over 2 s, so short braking does not pump the view. [I]

## 6. Crashes and surfaces

**Walls.** Split the speed into `vn` (into the wall) and `vt` (along it). Bounce: `vn = -0.15 vn`. Scraping:
`vt -= min(0.25 x 1.15 vn, vt)`. Then turn the nose along the wall, at most 3 rad/s, so you can drive on.

| Angle at 20 m/s | 10 degrees | 20 degrees | 30 degrees | 45 degrees | 90 degrees |
| --------------- | ---------- | ---------- | ---------- | ---------- | ---------- |
| Speed kept [M]  | 94%        | 84%        | 73%        | 51%        | 15%, back  |

**Car against car.** Use boxes of the real size. Push at the contact point: `j = -(1 + e) vn / (1/m1 + 1/m2 + (r1 x n)²/I1 +
(r2 x n)²/I2)`, with `e = 0.15`. A hit off centre spins the car. Cap the spin at 6 rad/s. [I, standard formula]

| At 15 m/s into a parked... | Sedan into sedan | Bus into hatch | Hatch into bus | Fire engine into sedan | Sedan into motorbike |
| -------------------------- | ---------------- | -------------- | -------------- | ---------------------- | -------------------- |
| Hitter after [M]           | 6.4              | 13.6           | -0.8           | 13.3                   | 12.6                 |
| Other after [M]            | 8.6              | 15.8           | 1.4            | 15.5                   | 14.9                 |

Real masses already give the lorry its power. No trick needed.

| Thing (all I)         | What happens                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Fence, bin, lamp post | Fences and bins break: 5 to 10% speed lost. A lamp post breaks above 8 m/s (lorry 3 m/s): 25% lost. Slower: a wall. |
| Tree, pillar, tram    | A wall. A tram also pushes and never brakes (row 135).                                                              |
| Person                | Falls from 3 m/s. Costs 0.5 m/s. Never blocks the car.                                                              |
| Rider on a bike       | Flies off above 7 m/s of hit speed (row 135).                                                                       |
| Kerb                  | Never a wall. A thump, a tiny hop, 3% speed lost. Never turns the car.                                              |

**Damage (I):** `(hit speed - 4)² x 0.35 x other mass / both masses`, at most 90 per hit. A wall counts as share 1. So a
wall at 12 m/s costs 22, at 20 m/s 90. [M] One crash never kills a healthy car.

| Damage | 0 to 25 | 25 to 60                         | 60 to 85                              | 85 to 100                               | 100                              |
| ------ | ------- | -------------------------------- | ------------------------------------- | --------------------------------------- | -------------------------------- |
| State  | Dents   | Broken glass. Pull drops to 75%. | Grey smoke. Steers 3 degrees crooked. | Black smoke, then fire. 6 s to get out. | Explodes. Tanker: twice as wide. |

| Surface      | Game grip (I) | Extra drag (I) | Real peak grip [V 25] | Sedan, 90 degrees at 15 m/s [M] |
| ------------ | ------------- | -------------- | --------------------- | ------------------------------- |
| Dry road     | 1.0           | 0              | 0.8 to 0.9            | 14 m, 1.9 s                     |
| Wet road     | 0.7           | 0              | 0.5 to 0.7            | 18 m, 2.5 s                     |
| Dirt, gravel | 0.65          | 1 m/s²         | 0.6 to 0.68           | not run                         |
| Grass        | 0.5           | 2.5 m/s²       | not found             | 24 m, 3.4 s (without the drag)  |
| Sand         | 0.4           | 5 m/s²         | not found             | 30 m, 4.1 s (without the drag)  |
| Snow, ice    | 0.25          | 0              | 0.2, 0.1              | 47 m, 6.5 s                     |

Drag x 0.4 for SUV, pickup and tractor. Read the surface under each axle: rear on grass = the tail steps out. [I]

## 7. The vehicles

**Everything is my proposal (I), except the columns marked M.** M = result of the prototype. Real anchors: a VW Golf is
4.28 m long, 2.62 m between the axles, turning circle 10.9 m. [S] An Audi A4 turns in 11.6 m. In the EU, vehicles must turn
inside a ring of 12.5 m outer and 5.3 m inner radius. [V 41]

- **Axles** = distance between the axles (share of it in front of the centre of mass). **Circle** = turning circle, an input.
- **U-turn** = street width the whole body used at 4 m/s. **Stop** = from top speed. **Grip** and **pull / brake** in m/s².
- **Hand** = share of rear grip left with the handbrake on.
- **Bite** = seconds the tyres need to grab: the best knob for weight. **Rate** = steering speed. **Loose** = how much the gas
  eats rear grip: the muscle car knob.

| Vehicle       | Mass kg | Length x width | Axles       | Circle | Top m/s | 0-90% s (M) | Stop m (M) | U-turn m (M) | Grip front / rear | Hand | Pull / brake | Bite / rate / loose | Drift     | Feel                                             |
| ------------- | ------- | -------------- | ----------- | ------ | ------- | ----------- | ---------- | ------------ | ----------------- | ---- | ------------ | ------------------- | --------- | ------------------------------------------------ |
| Small hatch   | 1100    | 4.0 x 1.75     | 2.5 (0.42)  | 10.0   | 26      | 3.7         | 17         | 11.0         | 22 / 23           | 0.30 | 10 / 20      | 0.05 / 7 / 0        | Low       | Eager and nimble, never scary.                   |
| Sedan         | 1450    | 4.7 x 1.85     | 2.8 (0.46)  | 11.0   | 30      | 4.2         | 23         | 12.3         | 20 / 21           | 0.28 | 10 / 19      | 0.07 / 6 / 0.15     | Medium    | The honest one: does what you ask.               |
| Taxi          | 1600    | 4.9 x 1.9      | 2.9 (0.47)  | 10.5   | 29      | 4.3         | 23         | 11.9         | 19 / 19.5         | 0.25 | 9.5 / 18     | 0.09 / 6 / 0.15     | Medium    | Soft and worn, but turns tight.                  |
| Sports car    | 1350    | 4.4 x 1.9      | 2.55 (0.52) | 11.0   | 38      | 3.6         | 30         | 11.6         | 27 / 28           | 0.28 | 15 / 24      | 0.035 / 8 / 0.3     | On demand | Sharp: sticks until you pull the brake.          |
| Muscle car    | 1700    | 5.0 x 1.95     | 2.9 (0.48)  | 12.0   | 36      | 3.4         | 38         | 13.6         | 21 / 19           | 0.20 | 15 / 17      | 0.08 / 5.5 / 0.6    | High      | All engine: the tail wants to come round.        |
| SUV           | 2300    | 4.9 x 2.0      | 2.9 (0.49)  | 12.0   | 29      | 4.5         | 24         | 14.3         | 16 / 17.5         | 0.28 | 9 / 17       | 0.12 / 5 / 0.1      | Low       | A sofa that does not mind grass.                 |
| Pickup        | 2100    | 5.5 x 2.0      | 3.4 (0.46)  | 13.0   | 28      | 4.4         | 24         | 15.2         | 16.5 / 15         | 0.22 | 9 / 16       | 0.12 / 5 / 0.4      | Medium    | Light at the back, happy on dirt.                |
| Van           | 2400    | 5.8 x 2.05     | 3.5 (0.47)  | 13.0   | 25      | 5.4         | 22         | 15.4         | 14 / 15.5         | 0.28 | 6.5 / 14     | 0.14 / 4.5 / 0      | Very low  | Slow to answer, but carries the crew.            |
| Box truck     | 6500    | 7.5 x 2.4      | 4.2 (0.52)  | 16.5   | 22      | 6.9         | 22         | 19.8         | 11 / 12.5         | 0.40 | 4.5 / 11     | 0.18 / 3.2 / 0      | None      | Plan ahead, then push through.                   |
| Lorry, alone  | 8000    | 6.0 x 2.5      | 3.7 (0.35)  | 14.5   | 23      | 9.3         | 29         | 19.2         | 10 / 11.5         | 0.50 | 3.5 / 9      | 0.20 / 2.8 / 0      | None      | A short, angry brick.                            |
| + trailer (I) | 26000   | 16.5 x 2.55    | + 7.7       | 22     | 20      | about 13    | about 34   | about 22     | 10 / 11.5         | off  | 2.3 / 6      | 0.20 / 2.8 / 0      | Trailer   | A moving wall that needs two lanes.              |
| Tanker (I)    | 30000   | 15 x 2.55      | + 7.0       | 21     | 19      | about 14    | about 33   | about 21     | 9 / 10.5          | off  | 2 / 5.5      | 0.22 / 2.6 / 0      | Trailer   | The same wall, but everyone fears it.            |
| Bus           | 12000   | 12 x 2.55      | 5.9 (0.58)  | 21.5   | 21      | 8.5         | 24         | 25.4         | 9.5 / 11          | 0.50 | 3.5 / 9      | 0.22 / 2.6 / 0      | None      | A ship: slow to turn, hard to stop.              |
| Tractor       | 4500    | 4.5 x 2.2      | 2.6 (0.60)  | 10.0   | 12      | 4.2         | 7          | 11.2         | 10 / 11           | 0.60 | 4 / 10       | 0.10 / 3 / 0        | None      | Slow and silly, goes anywhere. Implement: + 3 m. |
| Police car    | 1750    | 5.0 x 1.95     | 2.95 (0.48) | 11.0   | 36      | 3.8         | 29         | 11.7         | 24 / 25           | 0.27 | 13.5 / 22    | 0.05 / 7 / 0.2      | On demand | The best all-rounder: worth stealing.            |
| Motorbike     | 230     | 2.2 x 0.8      | 1.45 (0.50) | 6.5    | 38      | 3.1         | 40         | 7.2          | 24 / 25           | 0.55 | 17 / 18      | 0.03 / 9 / 0.15     | Medium    | Fastest through traffic. One hit throws you off. |
| Ambulance     | 3500    | 6.2 x 2.1      | 3.7 (0.50)  | 13.5   | 28      | 5.6         | 28         | 15.5         | 14.5 / 16         | 0.32 | 7 / 14       | 0.13 / 4.5 / 0      | Very low  | A van in a hurry.                                |
| Fire engine   | 13000   | 9.0 x 2.5      | 4.6 (0.52)  | 18.5   | 24      | 7.9         | 29         | 22.4         | 11 / 12.5         | 0.45 | 4.3 / 10     | 0.19 / 2.8 / 0      | None      | Nothing stops it, not even you.                  |

**U-turns:** in an 11 m street only the motorbike has room to spare. The hatch needs exactly 11 m. All cars and vans fit an
18 m avenue. The bus and fire engine need the 28 m boulevard. [M]

## 8. Trailers

The trailer has no engine and no steering. It follows the hitch. Based on LaValle's car with trailers. [V 42]

```ts
// h, t = heading of lorry and trailer. D = hitch to trailer axle. c = hitch behind the lorry's rear axle.
hitch = rearAxle - c * (cos h, sin h);
t += ((hitchSpeed.y * cos(t) - hitchSpeed.x * sin(t)) / D) * DT;   // hitchSpeed: from the last step to now
trailerAxle = hitch - D * (cos t, sin t);
```

| Subject               | Rule                                                                                                                                                                                                           | Tag  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| **Folding in a bend** | In a steady bend `sin(angle)` is about `D / R`. On the lorry's own full lock (R = 5.1 m, D = 7.7 m) it folds in 3 s.                                                                                           | M    |
| **Fix**               | With a trailer: turning radius at least 8.5 m. Angle 69 degrees, front corner at 11.0 m, inside the EU ring.                                                                                                   | M    |
| **Stop**              | The angle never passes 80 degrees. At the stop both turn together.                                                                                                                                             | I    |
| **Reversing**         | A small error doubles every `0.69 x D` metres: in 2.7 s at 2 m/s. Not possible by thumb alone.                                                                                                                 | M    |
| **Reverse help**      | The thumb sets the wanted angle `g`, at most 35 degrees: `steer = atan(L x (sin(angle) / D + angle - g))`. It recovered from 20 degrees off. The thumb points where the trailer's tail must go. At most 3 m/s. | M, I |
| **Swing out**         | If `speed x trailer spin` is above 9 m/s², the tail slides out, at most 25 degrees, and comes back in 0.6 s.                                                                                                   | I    |
| **Jackknife**         | Only by a big hit at speed. No handbrake with a trailer.                                                                                                                                                       | I    |
| **Crash**             | The trailer has its own box. A push goes 70% to the lorry. The rest turns the trailer.                                                                                                                         | I    |
| **Detach**            | A button under 2 m/s, or a hit above 14 m/s. It rolls on, slows by 3 m/s² and is then an obstacle.                                                                                                             | I    |
| **Attach**            | Reverse to within 1 m and 25 degrees. It clicks on.                                                                                                                                                            | I    |
| **Implement**         | Same code with D = 2.5 m, or simply a longer box.                                                                                                                                                              | I    |

**Tried on the test track afterwards** (`driving-page/`), M: turn the countersteer help of section 4 off with a trailer.
With it the tightest circle was 13.9 m instead of 9.5 m. Without it a U-turn takes 23 m: a boulevard, not an avenue. The
reverse help works: from a bend of 20 degrees it backs up straight. The swing out, dropping and attaching are not built.

## 9. Tests

**Automatic checks**, in Node, on every change. Sedan unless named.

| #   | Check                                                     | Pass                                                          | Prototype (M)                       |
| --- | --------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------- |
| 1   | Stop from top speed; 0 to 90%                             | Within 10% of the table                                       | 23 m; 4.2 s                         |
| 2   | Wet stop                                                  | 1.3 to 1.6 times the dry one                                  | 34 m                                |
| 3   | U-turn at 4 m/s                                           | Cars under 18 m, bus under 28 m                               | 12.3 m, bus 25.4 m                  |
| 4   | Corner between two 11 m streets, body never over the kerb | Possible from top speed if the thumb is in time               | Yes, all 16                         |
| 5   | The same without corner braking                           | Only for information                                          | 19 m/s; sports 24; bus 12           |
| 6   | Thumb jumps 90 degrees at 14 m/s                          | Cars under 2 s, never below 8 m/s                             | 1.7 s, 10 m/s                       |
| 7   | Turning too far after that jump                           | Under 2 degrees, never back and forth                         | 0                                   |
| 8   | Follow a line with 0.2 s delay                            | Under 0.5 m off                                               | 0.04 m; lorry 0.44 m                |
| 9   | Random thumb for 10 minutes, all vehicles                 | No broken numbers, not over top speed, slide under 10 degrees | Passed without handbrake: 7 degrees |
| 10  | Handbrake U-turn at 14 m/s                                | Inside 18 m, under 2.5 s, no full spin                        | 17 m, **2.7 s: too slow**           |
| 11  | Wall at 20 degrees                                        | Keeps over 75%, drives on by itself in 0.5 s                  | 84% by formula                      |
| 12  | Standing still for 60 s on a slope; same input twice      | Moves under 1 cm; exactly the same                            | Not tested                          |
| 13  | Trailer: random driving, then 30 s in reverse             | Angle under 80 degrees                                        | Reverse help only                   |
| 14  | 8 player cars and 300 traffic cars                        | Under 2 ms a tick on a mid-range phone                        | Not tested                          |

**Weak spots seen (M):** a handbrake corner is no quicker than a normal one (both 1.7 s for the sedan at 14 m/s). The muscle
car needs 3.6 s for 90 degrees at 29 m/s. Big vehicles need 24 to 29 m for a corner at 14 m/s: turn the thumb early.

**Test track:** 200 x 200 m, all vehicles in a row, a slider for every number. Streets of 11, 18 and 28 m, cones 15 m apart, an
empty square, a long wall, parked cars, wet, grass and sand strips, a loading dock, a ramp (row 38), a dead end alley.

**Judging feel:** phone first, 4 to 8 people, 10 minutes, no explanation. (Targets are first guesses, I)

| Ask or count                                                       | Good                     |
| ------------------------------------------------------------------ | ------------------------ |
| Crashes a minute after 5 minutes, sedan, light traffic             | Under 2                  |
| After a crash: "I did not see it" or "it did not do what I wanted" | Each under 1 in 5        |
| **Blind test:** all drawn as the same box. Which vehicle is this?  | 4 of 6 right             |
| Getting out of the dead end                                        | Under 5 s, first try     |
| Do they do handbrake turns for fun?                                | Yes, without being asked |

**Order (I):** sedan, camera, handbrake. Then sports car, van and bus as extremes. Then crashes, the rest, and trailers last.

## 10. Open choices for the owner

1. How fast? I propose 21 to 38 m/s on the road. Faster means zooming out more.
2. Corner braking for everyone, or can skilled players switch it off?
3. Road help on at the start? My advice: on for phones.
4. How do you drop a trailer? My advice: a choice on the wheel button.
5. Row 66 has 8 classes for version 1. Which of these come later?

## 11. Gaps

- The Criterion talk is only known second-hand. So is the Just Cause 4 talk, which I did not use.
- I found no Rockstar source on why GTA V changed. A Dan Houser quote about "boatlike" cars exists without its origin. [S]
- GTA 2: data read, not the formulas. Reviews are single opinions. I found no study of thumb-direction steering for cars.
- Bus, lorry and trailer sizes were not checked with makers.
- The prototype ran on a flat, empty plane and was not saved. The code and table above hold its numbers.

## 12. Sources

- **GTA 1 and 2, Driver:** 1 [OpenGTA: cars in GTA 1](https://github.com/emdzej/opengta/blob/HEAD/docs/cars.md) · 2 [How GTA works](https://opengta.emdzej.pl/guide/theory) · 3 [The AI of Driver San Francisco](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter17_The_AI_of_Driver_San_Francisco.pdf) · 4 [Just Games Retro](https://www.justgamesretro.com/psx/grand-theft-auto) · 5 [Dadnology](https://dadnology.com/gaming/gta-1-review) · 6 [WikiGTA: GTA 2 fields](<https://en.wikigta.org/wiki/Physics_Tutorial_(GTA2)>) · 7 [GTA 2 `nyc.gci` copy](https://github.com/Kajakklubben/gta2-webgl/blob/HEAD/assets/nyc.gci)
- **Top-down games:** 8 [Georgia Straight](https://www.straight.com/article-221940/grand-theft-auto-chinatown-wars-proves-addictive-nintendo-ds) · 9 [Rogue Watson](https://roguewatson.com/2015/04/13/gaming-backlog-final-thoughts-retro-city-rampage/) (camera) · 10 [SAHD Gamer](https://www.sahdgamer.com/2012/10/retro-city-rampage-sahd-review.html) (steering) · 11 [Hexus](https://hexus.net/gaming/reviews/pc/6067-micro-machines-v4-pc/?page=3) · 12 [Pocket Gamer readers](https://www.pocketgamer.com/articles/078285/app-army-assemble-absolute-drift-a-promising-arcade-game-let-down-heavily-by-shaky-controls/) · 13 [GamingBolt](https://gamingbolt.com/art-of-rally-interview-art-style-development-and-more) · 14 [Jalopnik](https://www.jalopnik.com/how-a-small-change-in-camera-angle-completely-transform-1849152549/) · 15 [PC Gamer](https://www.pcgamer.com/circuit-superstars-review/) (partly loaded) · 16 [Pocket Gamer: Pako](https://www.pocketgamer.com/pako/review/) · 17 [GamingOnLinux](https://www.gamingonlinux.com/2017/06/an-early-look-at-geneshift-the-top-down-shooter-with-vehicle-action/) · 18 [GTAMP forum](https://gtamp.com/forum/viewtopic.php?t=1155) · 19 [COGconnected](https://cogconnected.com/review/american-fugitive-review/) · 20 [Engadget](https://www.engadget.com/2008-10-22-edge-gets-up-close-and-personal-with-gta-chinatown-wars.html)
- **3D games:** 21 [Eddlm: handling guide](https://eddlm.github.io/Handling-Tools/guide) · 22 [GTACars.net glossary](https://gtacars.net/gta5/glossary) · 24 [`handling.meta` copy](https://github.com/Agnarz/defaulthandling/blob/main/handling.meta) · 25 [HPWizard: tyre friction](https://www.hpwizard.com/tire-friction-coefficient.html) · 25b [Vice City `handling.cfg` copy](https://github.com/aidencantcode/GTAVCJ2ME/blob/HEAD/assets/data/handling.cfg) · 26 [Steam: IV against V](https://steamcommunity.com/app/12210/discussions/0/591775773438825207/) · 27 [SPOnG: Martin Edmondson](https://spong.com/feature/10110460/Interview-Driver-San-Franciscos-Martin-Edmondson) · 28 [Maximum Utmost](https://maxutmost.com/review-mafia/) · 29 [PCGamesN](https://www.pcgamesn.com/saints-row/review) · 30 [Gamer Matters](https://gamermatters.com/need-for-speed-heats-handling-model-improvements-detailed-and-it-sounds-convincing/) · 31 [Rocket League slides, GDC 2018](https://media.gdcvault.com/gdc2018/presentations/Cone_Jared_It_Is_Rocket.pdf)
- **Physics and delay:** 33 [Vehicle Fundamentals: jitter](https://vehicle-fundamentals.prototypeeverything.com/tire/low-speed/) · 34 [iforce2d](https://www.iforce2d.net/b2dtut/top-down-car) · 35 [Marco Monster](https://www.asawicki.info/Mirror/Car%20Physics%20for%20Games/Car%20Physics%20for%20Games.html) · 36 [Programming Vehicles in Games](https://wassimulator.com/blog/programming-vehicles-in-games) · 37 [Pantel and Wolf: delay](https://www.cs.ubc.ca/~krasic/cpsc538a/papers/p23-pantel.pdf) · 38 [PredicTaps](https://arxiv.org/pdf/2408.02525) · 39 [Handbrake drift](https://vehicle-fundamentals.prototypeeverything.com/assists/handbrake-drift/) · 40 `packages/realtime/src/types.ts` · 41 [Turning radius](https://en.wikipedia.org/wiki/Turning_radius) · 42 [LaValle](https://lavalle.pl/planning/node661.html) (the formula is a picture, partly read)
- **Search summary only (S):** 32 [Criterion, GDC 2018](https://www.gdcvault.com/play/1025295/Vehicle-Feel-Masterclass-Balancing-Arcade), summed up [here](https://vehicle-fundamentals.prototypeeverything.com/sources/) · [148Apps: Absolute Drift](https://www.148apps.com/absolute-drift/absolute-drift-review/) · [148Apps: Pako](https://www.148apps.com/pako/pako-car-chase-simulator-review/) · [Traxion](https://traxion.gg/circuit-superstars-review-bringing-slightly-deeper-top-down-racing-to-switch/) · [Reckless Getaway 2](https://play.google.com/store/apps/details?id=com.pixelbite.ga2&hl=en_NZ) · [Burnout](https://burnout.fandom.com/wiki/Drift) · [Houser quote](https://rockstargames.fandom.com/wiki/Features_in_Grand_Theft_Auto_V) · [browser maths](https://github.com/jjgroenendijk/sunset-driver/issues/471) · [Golf](https://autotijd.be/en/dimensions/volkswagen/golf-2020-2024) · [`fDriveBiasFront`](https://fivemmotors.com/guides/fivem-handling-meta-guide)
