/**
 * What they say while something is so, and then it is as it was: for a rule with many conditions, one at a time. Through the line of the
 * class, so a name that is handed on to a part is put on there. In a scene: `scenes/ifs.ts`, that also looks whether nothing is left.
 */
export function when<T>(of: object, so: object, asks: () => T): T {
  const was = Object.fromEntries(Object.keys(so).map((k) => [k, Reflect.get(of, k)]));
  try {
    Object.assign(of, so);
    return asks();
  } finally {
    Object.assign(of, was);
  }
}
