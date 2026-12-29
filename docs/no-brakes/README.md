# No Brakes

A car that only goes faster, traffic that is always too slow, and the police behind you. A game of its
own first, and later the cabinets in Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: [`packages/road`](../../packages/road/README.md). The game: `games/no-brakes`.

## Where it stands

| Step               | State                                                   |
| ------------------ | ------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/ks0mpuc5)      |
| 2. Rules, shared   | Built: `packages/road`                                  |
| 3. Grey test       | [Played](https://artifact.wijma.cloud/page/tr28zc4c)    |
| 4. Standalone game | Built, with a preview. The owner plays it and says more |
| 5. Crime or Die    | When the owner is happy with the standalone game        |

## The game

| Part          | What it does                                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A tap         | Left or right half of the screen: one lane. Two taps are two lanes. On a keyboard the arrows, or A and D               |
| A swipe       | One lane that way, wherever it begins. The game learns whether you tap or swipe, so a tap does not have to wait        |
| Speed         | 193 km/h at the start, about 290 after a minute, and it never stops growing                                            |
| A near miss   | Out of the way with less than 0.45 seconds left. You go faster, and every metre counts up to five times                |
| A scrape      | You lose speed and the police is on your bumper for 8 seconds. Another bump in that time ends it                       |
| A crash       | Into the back of something is always the end. One tap, and you drive again                                             |
| Your line     | Gold over the road, where your furthest drive on that street ended                                                     |
| Road of today | The same road for everybody, all day, with a best of its own. Every day another street, also one that is not yours yet |
| Goals         | Three at a time, always in the same order. Each adds metres to what you drove                                          |
| The garage    | Eight cars and four streets. They come by driving far in all, and they only change how it looks                        |
| Rest          | A button, Escape, or leaving the page. After it the car pulls up in a second                                           |
| Your game     | Stays in the browser                                                                                                   |

| Metres in all | New            | Metres in all | New        |
| ------------- | -------------- | ------------- | ---------- |
| 1,500         | Taxi           | 30,000        | Hill road  |
| 4,000         | Farm pickup    | 42,000        | Racer      |
| 8,000         | Night motorway | 56,000        | Wind-up    |
| 13,000        | Grandpa        | 75,000        | The table  |
| 20,000        | Dune buggy     | 100,000       | Gold wedge |

## What the grey test changed

| The owner said                                     | What it was                                                                                                | Now                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| "The fence is being removed too quickly"           | A piece of fence of 24 metres went when its beginning was behind the car. Its other end was still in sight | It goes when all of it is behind the camera. A test looks at it in every street    |
| "If you go too quick, there are no cars anymore"   | A rest of three seconds without cars. And rows are a time apart, so at a high speed they are far apart     | A rest has cars in it, and others fill the space between rows. Never none in 120 m |
| "Pressing left and right leaves you in the middle" | Holding a side stops anywhere                                                                              | Only taps                                                                          |

## Fair

With a low camera and this speed, is every crash still your own fault? Measured with the real camera.

| What                                                         | Before  | Now                   |
| ------------------------------------------------------------ | ------- | --------------------- |
| Cars in your way that you see for less than half a second    | 2 to 4% | 0.4%, two lanes aside |
| Roads with a way through, for two minutes                    |         | 200 of 200            |
| The same for somebody who chooses only five times a second   |         | 100 of 100            |
| The same for somebody with near misses all the time, so fast |         | 60 of 60              |

- **Vans and trucks hid them.** So the lane behind one is always open now. The menu tells it: it is a trick
  that you can use.
- **The proof is everybody at once** (`packages/road/src/everybody.ts`), not one driver by the computer.
- **Far cars are only a few dots in big pixels.** Their tail lights stay as big for the eye.

## The sound

It follows what happens: a motor with gears that roars after a near miss, joints in the road that tick quicker
and quicker, and every car that you pass, a truck deeper than a car. The first version was one flat wall of
motor. Measuring showed it: the loudness was the same in every quarter second, also in a crash. Now a crash is
12 dB above the drive. **Nobody but a computer listened to it yet.**
