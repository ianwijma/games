# Uncanny: the shelves

Thirty of them, in `packages/tumble/src/cans/shelves.ts`. Each says what stands where, and with how many turns you
get three stars (`best`).

**Every `best` is proven.** `proofs.ts` has throws that clear the shelf with that many or fewer, with the ball
that everybody begins with. `shelves.test.ts` plays all of them, and looks whether the shelf stands by itself.
So no shelf is impossible, and nobody needs a ball that they do not have.

## How hard they are

A computer that throws at a random can, up to 5 cm beside its middle, and does not think. How often it clears
a shelf within `best`:

| Place     | The easiest       | Most of them | The hardest              |
| --------- | ----------------- | ------------ | ------------------------ |
| The table | 88% (Small table) | 8 to 50%     | 8% (Wall of tin)         |
| The fence | 100% (Far apart)  | 8 to 20%     | 8% (On a crate)          |
| The fair  | 38% (Corners)     | 4 to 30%     | 4% (Half full, The last) |

Somebody who thinks does much better. That is the point.

## A new shelf

1. Add it to a place in `shelves.ts`. Heights come from the things themselves, so nothing stands in anything.
2. `sh /home/ian/.t3/userdata/uncanny/shelves.sh 60 <number>` says whether it stands, how often it is cleared
   with 1 to 8 throws, and gives a proof.
3. Take a `best` that the computer reaches in 5 to 25 of 100. Easier is fine for the first of a place.
4. Put the proof in `proofs.ts`, at the same place in the list.

**Change what a can weighs, a shelf, or the engine, and proofs may no longer hold.** The test says which.

## What makes a good one

- **Something to find out.** In a thing that is in balance one throw does nearly everything, and most throws do
  little. "Two scales" lost 5 of 17 cans to a random throw, and 16 to the best one.
- **Not fewer balls, but another shelf.** A shelf that nobody can clear is a known complaint about games like
  this.
- **Falling wood in a line does not work:** you throw from the front, so it falls to the back.
