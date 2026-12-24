/** What can be wrong with a level file. Every message is made to be read by a player. */

/**
 * other: it is not a level at all. newer: a later version of the game made it. damaged: the file is
 * not whole. missing: it uses something this version does not have. big: there is no room for it.
 */
export type Trouble = "other" | "newer" | "damaged" | "missing" | "big";

export class LevelError extends Error {
  constructor(
    readonly trouble: Trouble,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "LevelError";
  }
}

export const damaged = (cause?: unknown): LevelError =>
  new LevelError("damaged", "This level is damaged. Try to get the file again.", { cause });

/** `what` is the kind of thing: "building". */
export const missing = (what: string, name: string): LevelError =>
  new LevelError(
    "missing",
    `This level uses the ${what} "${name}", and this version of the game does not have that.`,
  );
