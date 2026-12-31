/**
 * What you hear of a boat race. Its line on the screen says when, ten times a second. So it has no line in `sound/parts.ts`: what is in
 * there is asked in every picture, and then the countdown would be heard at another moment than it is seen.
 */
import { mixer } from "../../sound/mixer";

/** Three, two, one, or that they can go. */
export const hearCount = (says: string) => mixer.play(says === "Go!" ? "whistle" : "ping");
/** How it went for them. */
export const hearEnd = (isBest: boolean, pay: number) =>
  mixer.play(isBest ? "win" : pay > 0 ? "pays" : "no");
