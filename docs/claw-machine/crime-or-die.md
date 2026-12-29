# Claw machine: what Crime or Die needs from it

From the builder of Crime or Die, on 2026-12-29. **Built since then:** how it works there is in
[arcade.md](../crime-or-die/arcade.md#the-claw-machine), and the shapes are in
`games/crime-or-die/src/designer/claw/things.ts`. This page is what was asked for.

## The interface

Expected to go the way of `@games/chip-pusher`, and the builder has no objections:

- It knows no rules, no money and no prizes. Each toy has a tag that the game chose.
- You open a box with a seed and a list of toys, send the stick and "drop", and take 60 steps a second. It tells which tag
  fell in the hole, and what hit what.
- It runs on the page of who plays. The owner's device takes the money, and refuses a prize that was not in there.
- **A box also has to open from a list of what is left**, not only from its own bytes. What is gone is gone until the next
  morning, also for a friend who sits down later. The owner's device keeps that list, and a page can be gone.

## The four machines

| Machine  | A play | In it       | What                                      |
| -------- | ------ | ----------- | ----------------------------------------- |
| Bright   | $5     | 10 toys     | Toys, and rarely a watch, vest, Boom Bear |
| Dark     | $5     | 10 toys     | Toys, and the shady things                |
| Evidence | $10    | 7 bags      | All in paper bags that look the same      |
| Giant    | $20    | 3 big bears | Bears as big as you                       |

## The shapes

From `games/crime-or-die/src/casino/prizes.ts`. How smooth it is comes from there too: 0 is rough, 1 slips at once.

| Prize                | Smooth | Round enough for balls and rods? |
| -------------------- | ------ | -------------------------------- |
| Rubber spider        | 0.1    | Yes                              |
| Rubber duck          | 0.25   | Yes, it is in the grey test      |
| Bear with one eye    | 0.15   | Yes, it is in the grey test      |
| Gold tooth           | 0.7    | Yes                              |
| Watch                | 0.55   | Mostly, it is flat               |
| Box of bullets       | 0.35   | No, flat sides                   |
| Vest                 | 0.4    | Mostly, it is flat               |
| Bottles with a rag   | 0.6    | Yes                              |
| Pistol               | 0.65   | Mostly                           |
| Grenades             | 0.8    | Yes                              |
| Big bear             | 0.75   | Yes, the bear in another size    |
| Sandwich             | 0.3    | No, flat sides                   |
| Boom Bear            | 0.6    | Yes, the bear with other paint   |
| Paper bag (evidence) | -      | No, flat sides                   |

So three of the fourteen have flat sides. Our own engine got them for this: blocks with round edges, that slide, tip over and
stand on each other as the formulas say (`check flats` and `check bags` in `packages/claw/engine`). In the end the watch, the vest
and the pistol have blocks too.
