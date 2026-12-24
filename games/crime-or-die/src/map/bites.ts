/**
 * Long work in small bites: a generator that stops every now and then. Whoever draws does as much as there is
 * time for, and goes on with it in the next picture. What comes out is the same either way.
 */

/** All that is left of it, now. */
export function finish<T>(work: Generator<void, T>): T {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}
