# Crime or Die: ragdolls and blood

Whoever is punched, shot, blown up or driven into goes limp and falls by real physics (row 289). This page has the
analysis, what was picked and why, how it works, and what is still open.

## See it move

Private pages of the owner, so the links open only for them.

| Page                                                                     | What you can do there                                                         |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| [How bodies fall](https://artifact.wijma.cloud/page/yc9pt9bv)            | Throw people, pull at a ragdoll, and see what hurts. Runs the game's own code |
| [Cars with real weight](https://artifact.wijma.cloud/page/fg1j46lf)      | Read the research behind [the cars](car-physics.md), and what was chosen      |
| [Car physics yard](https://artifact.wijma.cloud/page/dubbn51p)           | Drive the first test of those cars                                            |
| [Why cars drove through you](https://artifact.wijma.cloud/page/fjbvbarc) | Replay a crash before and after the fix, and see what goes over the wire      |

## In short

| Question                      | Answer                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| Which physics                 | Our own: 13 points and 16 sticks per body (Verlet). No engine, no download                       |
| What it costs                 | About 2 µs per body per step for the body alone, 16 times less than the fastest engine measured  |
| On a slow device              | 24 bodies at once with everything round them: 0.9 ms of the 16.7 ms a picture has (6x slower PC) |
| Over the wire                 | Nothing extra                                                                                    |
| Who decides where they end up | The owner's device, as before. The arms and legs are every page's own                            |

## How games do ragdolls

| Way                            | How                                                         | Good                                  | Bad                                                      |
| ------------------------------ | ----------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------- |
| Rigid bodies and joints        | About 11 blocks, 10 joints with limits, in a physics engine | Exact limits, twist, stacks of bodies | Slow, big download, can shake itself apart               |
| **Points and sticks** (Verlet) | Points that remember their last spot, sticks between them   | Very fast, never explodes, small      | A limb has no twist, joint limits are only roughly there |
| Played animation               | A few recorded falls                                        | Cheapest                              | Always the same, goes through walls. This is what we had |

Points and sticks come from [Jakobsen's paper](https://www.cs.cmu.edu/afs/cs/academic/class/15462-s13/www/lec_slides/Jakobsen.pdf)
about the first Hitman (2001). From straight above, with people of about 60 pixels, nobody sees that a forearm
does not twist.

Four more things that others found out, and we use:

- **Small steps beat many rounds.** For the same work, more and smaller steps keep sticks stiffer than solving
  one big step longer ([Macklin 2019](https://mmacklin.com/smallsteps.pdf)). We do 2 small steps of 2 rounds.
- **Only the middle of the body is shared.** Most games with several players send one spot, and let every screen
  work out the limbs ([example](https://github.com/deadgamestudio/manif/issues/2)).
- **A blow on who stays up** is the same body with muscles: springs that pull it back to standing
  ([active ragdolls](https://peyman-mass.blogspot.com/2018/01/how-to-implement-active-ragdoll.html)).
- **A cap and sleep.** Only so many move at once, and who lies still costs nothing.

## Measured

The same scene for all: bodies thrown over a flat floor, never asleep, 60 steps a second. Milliseconds per step
on a desktop (Ryzen 9 5950X, Node 26). The engines had 11 blocks and 10 ball joints per body.

| Bodies | Ours  | Rapier 0.21 (WebAssembly) | cannon-es 0.20 |
| ------ | ----- | ------------------------- | -------------- |
| 1      | 0.010 | 0.070                     | 0.078          |
| 10     | 0.021 | 0.36                      | 0.50           |
| 25     | 0.047 | 0.82                      | 1.62           |
| 50     | 0.093 | 1.74                      | 3.58           |

| Download, gzipped | Ours | Rapier | cannon-es |
| ----------------- | ---- | ------ | --------- |
|                   | 5 KB | 1.6 MB | 75 KB     |

It is not quite a fair race: the engines also do boxes that turn, and bodies on top of each other. We do not need
those.

In the real game in Chrome, with walls, cars and blood, per step of 1/60 second:

| Moving bodies | Desktop | The same, slowed down 6 times |
| ------------- | ------- | ----------------------------- |
| 1             | 0.06 ms | 0.1 ms                        |
| 8             | 0.14 ms | 0.3 ms                        |
| 24, the most  | 0.18 ms | 0.9 ms, at worst 3.5 ms       |

With 24 of them in one heap, the hardest there is, it is 0.29 ms, and 1.7 ms slowed down 6 times (at worst 3.6 ms).

**Not measured yet: a real phone.** Slowing down a desktop is only a stand-in for one.

## How it works

| File                              | What                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `features/ragdolls/rules-body.ts` | One body: points, sticks, floor, boxes, muscles, getting up. Knows nothing of the game |
| `features/ragdolls/rules.ts`      | Who has one, what threw them, driving over them, and the blood                         |
| `play/limp.ts`                    | What others know of a body: its points, what stops it, and what there is to draw       |
| `play/solid.ts`                   | What stands in the way, and how the shared spot bounces off it                         |
| `draw/doll.ts`                    | A bar for every limb                                                                   |

1. **The spot.** The owner's device lets somebody fly as before. New: they bounce off walls, fences, trees and
   parked cars, where they used to go through. Fast into a wall means an ambulance.
2. **The body.** Every page makes a ragdoll there that is steered to that spot as a whole, so no limb is ever
   pulled. It feels walls and cars itself.
3. **What threw them** decides how they turn:

| By          | What happens                                                              |
| ----------- | ------------------------------------------------------------------------- |
| A fist      | Twice the head snaps back and the arms swing. The third time the knees go |
| The bat     | Lifted, turned round, and down                                            |
| A bullet    | One shoulder is thrown back                                               |
| A car       | The bumper takes the legs, the head comes down on the bonnet              |
| A blast     | Head over heels, all ways                                                 |
| Lying there | A car that drives over them drags them along a bit                        |

4. **Still is still** (the owner's rule, 2026-12-25). Once a body lies still it does not move at all and costs
   nothing. That takes a few seconds, and never more than about 7. Only something new wakes it: an explosion, a car, a
   hard blow, or whoever it lies on gets up or is taken away.
5. **Getting up** goes from how they really lay to standing, in half a second.

**On each other** (asked for on 2026-12-25). Bodies push each other away and lie over one another, in low heaps. Each
has 8 balls for that, between its points. In a heap they never lie quite still, so what counts for going to sleep is
whether they really get anywhere. When the lowest one gets up, whoever lay on them falls down. A body in a heap may
lie up to 1.3 metres from its spot, because there is no room for all of them on the same one.

**In shops** (asked for on 2026-12-25) people and players go limp as well. They bump into walls, counters and shelves
there, slide only a short way, and never fly.

**Under a car** a body stays under it. A knee that came up in there used to be put on the roof at once, and one in
three was shot up to 10 metres high.

## With more players

One device runs the town: that of whoever owns the room. Everybody else sees it a moment later. No arm, leg or drop
of blood is ever sent.

| What                                | Who decides                       | What is sent                                       |
| ----------------------------------- | --------------------------------- | -------------------------------------------------- |
| Who is hurt, and where they end up  | The device that runs the town     | The spot, as before. Nothing extra                 |
| Arms, legs and blood                | Every page itself, from that spot | Nothing. They can differ a bit from page to page   |
| The car you drive, also on its roof | Your page                         | How it is turned: 1 byte, or 5 when it leans       |
| A loose car, also after a blast     | The device that runs the town     | The same                                           |
| You drive into a parked car         | Your page, where you saw it       | Both cars, and when. The town does it over at once |
| You ram another player              | Each page its own car             | What the blow did to the other car. Counted once   |
| A broken shop window                | The page that broke it            | Its name. The town checks that it was close enough |

- **The town checks what a page says.** A car that cannot have been there, or a window too far away, does not count.
- **Everybody needs the same version of the page.** One from before the ragdolls cannot read the cars of one with them.
- **Tests with two pages:** `together` in `features/ragdolls/`, and `flip`, `glass` and `ram` in `room/`.

## What keeps it fast on a phone

- Flat arrays, and the bodies are used again. The physics makes no garbage.
- At most 24 move at once and 60 lie there. Who comes after that falls the old way.
- Further than 48 metres away nobody gets one.
- Each looks round for walls once in 5 steps, and not all in the same step.

## Blood

It comes from what the body really touches, so the amount follows from what happened. Before, everybody got the
same 7 drops and the same pool.

| What happens               | What you see                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------- |
| A punch they stay up from  | 4 small drops that fly on                                                             |
| They fall over             | A few spots where a limb lands, and a small one under the head                        |
| A fast car                 | Up to 12 drops, a mark at every bounce, a broken trail where they slide               |
| Into a wall                | A splat on the wall that runs down, drops back, and some on the street below it       |
| Driven over while they lie | One big mark, and wheels that leave tracks                                            |
| They need an ambulance     | A pool that grows for 6 to 9 seconds. The more they bled on the way, the bigger it is |
| In water                   | Nothing stays                                                                         |

## What hurts when you fly

Flying costs nothing. What you run into does, at that moment, by how fast you go then (asked for on 2026-12-25).
Before, all the pain came when you were thrown, by the speed of the car. The numbers are in `people/health.ts`.

| What you hit        | From    | At 15 m/s (54 km/h)         | Why                                       |
| ------------------- | ------- | --------------------------- | ----------------------------------------- |
| The street          | 4 m/s   | 24 of 100                   | You slide on                              |
| A wall, car or tree | 4 m/s   | 50, and the street after it | It stops you at once                      |
| Somebody else       | 5 m/s   | 15, and you slow down       | They take the rest                        |
| A long way down     | 7 m/s   | 88                          | As before: 2.5 m is free, 13 m is the end |
| The bumper of a car | 2.5 m/s | 38, and the landing         | That one does hit you at once             |

- **Out of a car:** jumping out or flying through the windscreen hurts only when you come down.
- **Somebody in the way** goes down too. From 7 m/s they need an ambulance. Slower, they feel it, and the next punch
  floors them sooner.
- **People who fly** knock over others as well, and those can take along the next.
- **Water** still catches you.

## Not built yet

- **Knees and elbows** can bend the wrong way.
- **Arms and shins** go through other bodies. Only the head, the trunk and the thighs feel each other.
- **Two pages** can show another one on top of a heap.
- **Hats and bags** disappear while somebody is limp, as they did before. Dogs do not any more: they run off
  ([weapons.md](weapons.md#people-hit-back-as-built)).
- **Players keep the old flinch**, because it shows what is in their hands.
- **Two pages** can show an arm or a drop of blood in another place. The spot is the same.

## Numbers to tune by playing

| What                              | Where                                                     |
| --------------------------------- | --------------------------------------------------------- |
| How far a blow throws             | `push` in `people/arms.ts`                                |
| How far a car throws              | `hit` in `traffic/hurting.ts`                             |
| How much they turn                | `fling` in `features/ragdolls/rules.ts`                   |
| How rough the street is, bouncing | `ROUGH` and `BOUNCE` in `features/ragdolls/rules-body.ts` |
| How fast it starts to bleed       | `LANDS` and `SMACKS` in `features/ragdolls/rules.ts`      |
| How long blood stays              | `STAIN_LIFE` in `play/mess.ts`, 45 seconds                |
