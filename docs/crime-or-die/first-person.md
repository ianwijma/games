# First person: a try-out

Status: a proof of concept from 2026-12-26. Not decided, not part of the design. It is only in test versions, and
the game from above is as it was.

**Turn it on**: phone, Cheats, "First person". On a keyboard: V.

|                | Keys and mouse              | Thumbs                                     |
| -------------- | --------------------------- | ------------------------------------------ |
| Walk           | WASD, forwards is your nose | Left side of the screen                    |
| Look           | Mouse, after one click      | Right side of the screen                   |
| Hit and shoot  | Click                       | The red button. Dragging on it looks too   |
| Drive          | WASD                        | Left side: up is gas, sideways steers      |
| Look in a car  | Mouse. Goes back by itself  | Right side of the screen. Goes back itself |

## The answer

It works, and with much less work than expected. The city was already made of real boxes with real heights, and every
shader asked one function where a point goes on the screen. So there is one city with two cameras. No rule of the
game knows which one somebody uses, so in one room some can play from above and others in first person.

## What we ran into

### Solved in the try-out

| What                                                 | Now                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| Trees, bushes and rocks are flat pictures from above | They stand up and turn to whoever looks                            |
| Benches, bins and planters are flat too              | They get sides, cut out of their own picture                       |
| Signs lie flat on awnings                            | They stand up, and read from both sides                            |
| Boxes have no underside                              | They have one, only drawn in first person                          |
| There was no sky                                     | A sky with sun, clouds and stars, from the same clock and weather  |
| Shops have no ceiling, cars no inside                | A ceiling with lamps, and one simple cockpit for every vehicle     |
| Traffic lights shine upwards                         | They also shine at the driver                                      |
| Rain falls at the camera                             | It falls round your head                                           |
| You can see to the horizon                           | Everything ends in haze at 520 m                                   |

### Limits that stay, from big to small

1. **Shooting is flat.** A bullet knows a direction, not up or down. Look at the sky and shoot, and you still hit
   who stands in front of you. Shooting at somebody on a roof or a bridge needs new rules, for everybody.
2. **In a room not everything far away arrives.** One message holds 2,100 bytes, the closest first. On a busy street
   that is people up to 64 m away, while 378 stand within 130 m. Further away the street looks empty.
3. **The owner's device works harder.** 8 players in first person: 5.7 ms a tick instead of 2.2, and the city reaches
   its most of 1,100 people.
4. **Everything was drawn to be seen from above.** The back of a van is one white plane, a shop window one yellow
   plane, and nobody has a face. Doors are painted on. This is the most work if it has to look finished.
5. **The metro has no walls or ceiling**: tracks and platforms in a black nothing. In a tram, bus or train you sit on
   the roof, because the inside does not exist.
6. **Car parks have no ceiling**, and you only see your own floor.
7. **It plays differently.** Crowds stand on top of you, cars come from behind, and police or a friend round the
   corner are out of sight. From above you see all of that.
8. **Whoever plays from above sees more.** In one room that is not fair, for fighting and for finding each other.
9. **Cranes** go back to the view from above: from the cab you cannot see the hook.
10. **Small ones**: people and cars appear at about 130 m, shadows show through a hill, a storm drain is hidden from
    the street, fire is a flat puff that turns along, and the names of streets cover the middle of the screen.

## What it costs

Measured on a PC with a Radeon, the same spot, in turns. Not measured on an iPhone yet.

| On foot, downtown      | From above | First person |
| ---------------------- | ---------- | ------------ |
| One picture            | 1.6 ms     | 2.5 ms       |
| Triangles              | 199,000    | 375,000      |
| Draw calls             | 89         | 194          |
| Cars alive             | 36         | 80           |
| People alive           | 157        | 839          |

In a room, on the owner's device and over the line, in a test without a screen:

| In a room                              | From above | First person |
| -------------------------------------- | ---------- | ------------ |
| One message, alone, as letters         | 1,018      | 2,198        |
| A tick of the whole room with 1 player | 0.4 ms     | 0.5 ms       |
| With 4 players far apart               | 1.0 ms     | 1.9 ms       |
| With 8 players far apart               | 2.2 ms     | 5.7 ms       |

The game from above did not change: of 24 pictures, 2.7 million pixels, one differs, by 1 of 255.

## If it becomes real

| Step                                                     | Size   |
| -------------------------------------------------------- | ------ |
| Walls, ceilings and tunnels for the metro and car parks  | Middle |
| Aiming up and down, in the rules and on the wire         | Middle |
| Insides for trams, buses and trains                      | Middle |
| More people further away in a room                       | Middle |
| Faces, backs of cars, shop windows, doors                | Big    |

## Where it is in the code

- `draw/eyes.ts`: where the eyes are, and what falls outside the picture.
- `draw/cockpit.ts`: the inside of a car.
- `uFirst` and `uGaze` in `draw/shaders.ts` and `draw/skyshaders.ts`: the second camera.
- `CityView.lookThrough` turns it on and off.
