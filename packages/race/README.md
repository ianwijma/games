# Race

Six wind-up tin crooks run to a car, and a tin cop comes after them: the chances, how it looks on
`@games/stage`, and how it sounds. No image files, no sound files.

It knows **no bets, no clock and no wallet**. A game brings those.

| Part         | What                                                                 | Pure |
| ------------ | -------------------------------------------------------------------- | ---- |
| `crooks.ts`  | Who they are. What they are known for is in their chances            | Yes  |
| `course.ts`  | What everybody sees before a race: the track, their form, the cop    | Yes  |
| `steps.ts`   | One step, with the chance of everything that can happen in it        | Yes  |
| `race.ts`    | A race, one tick after the other. Bananas and extra turns of the key | Yes  |
| `foresee.ts` | The exact chance of everybody to be first, from how it stands now    | Yes  |
| `show.ts`    | Where everybody is between two ticks, and what the camera looks at   | Yes  |
| `draw/`      | The toys, the belt with what lies on it, and the car                 | No   |
| `sound.ts`   | Tin feet, falls, a ratchet, a whistle. Every tick is a foot          | Yes  |

## A race

```ts
const race = startRace(courseOf(seed));
chancesNow(race); // before the bets
tickOn(race, roll); // one tick of 0.4 s. Ask for it only when it is time
poseAt(race, who, 12.4); // where they are, 0.4 of the way from tick 12 to 13
```

- **Nobody is steered.** The race is drawn step by step, and the winner is who gets there. So nothing that
  you see gives away an end that was fixed before.
- **The chances are exact,** also halfway and after a banana. A test runs the rest of a race 1,200 times and
  compares. So a bet can change hands at a fair price at every moment.
- **Never look further than the tick that is shown.** The next one is there already, because the picture
  needs it. A price from it would tell what is about to happen.
- **Everything that changes a race has a reason you can see:** a rope, water, marbles, or a spring that gets
  a wild moment. They get bigger near the end, so that is where it is decided.

## Good to know

- Cells for the way, ticks for the time. In the drawing: centimetres, and the toys look along +z.
- `FEEL` in `steps.ts` has the numbers that make another kind of race. Measure before and after a change.
- One look ahead takes about 5 ms on a computer, so ask once a tick and not in every picture.
- The machine stands still and has a belt. The toys keep their place on it, so they stay big on a phone.
