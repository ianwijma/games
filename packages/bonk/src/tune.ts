/**
 * The tune that you play by hitting them. Our own: a sneaking one, for crooks on their toes. Every hole is a note, low at the
 * front and high at the back, and any two of these nine sound well together.
 */

/** Beats in a bar. */
export const BEATS = 4;
/** What every hole plays, in hertz: A, C, D, E and G, and again. */
export const PITCH = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.26] as const;

export interface Tune {
  /**
   * Eight halves of a beat in a bar. A number is a hole, `.` is nothing. Two at once: `(03)`. `*` before it is the chief, and
   * `!` the nurse: leave her alone.
   */
  bars: readonly string[];
  /** The lowest note under every bar, in hertz. */
  bass: readonly number[];
}

const [A, G, F, E, D] = [110, 98, 87.31, 82.41, 73.42];

export const TUNE: Tune = {
  bars: [
    // One at a time, so you hear how it works.
    "5...3...",
    "4...3...",
    "1...2...",
    "3.......",
    "5...3...",
    "6...5...",
    "4.3.2...",
    "0.......",
    // In between, and two at once.
    "5.5.3.4.",
    "5...(35)...",
    "2.2.0.1.",
    "2...(02)...",
    "5.6.7.6.",
    "5.4.3...",
    "2.3.!4.2.",
    "0...*8...",
    // As a stick along a fence.
    "8.7.6.5.",
    "7.6.5.3.",
    "5.!3.2.1.",
    "3...(35)...",
    "(68).5.(57).4.",
    "(46).3.(35).2.",
    "0.2.3.5.",
    "(05)...*8...",
  ],
  bass: [A, A, F, E, A, A, D, E, A, A, D, D, F, G, D, A, A, G, F, E, A, F, D, A],
};

export interface Note {
  hole: number;
  who: "cop" | "chief" | "nurse";
  /** In beats since the start of the tune. */
  at: number;
}

export function notesOf({ bars }: Tune): Note[] {
  const out: Note[] = [];
  for (const [bar, text] of bars.entries()) {
    let half = 0;
    let who: Note["who"] = "cop";
    let together = false;
    for (const c of text) {
      if (c === "*") who = "chief";
      else if (c === "!") who = "nurse";
      else if (c === "(") together = true;
      else {
        if (c >= "0" && c <= "8") out.push({ hole: Number(c), who, at: bar * BEATS + half / 2 });
        if (c === ")") together = false;
        who = "cop";
        if (!together) half++;
      }
    }
    if (half !== BEATS * 2) throw new Error(`Bar ${bar} has ${half} halves: ${text}`);
  }
  return out;
}
