/**
 * The container that everybody looks for in the job "Swing Shift": what each of them knows of it, and what they hear when they knock on one.
 * How that job goes is in `play/swing.ts`. The style is in `oddjobs.css`, with the rest of the line at the top.
 */
import { BOX_PAINT } from "../drive/vehicles";
import type { Clue } from "../play/boxyards";
import type { JobNow } from "../play/jobsight";

const PAINTS = ["red", "blue", "green", "yellow", "grey", "purple"] as const;
const PILES = ["It stands by itself", "It stands on one other", "It stands on two others"] as const;
const PARTS = ["north-west", "north-east", "south-west", "south-east"] as const;
/** What somebody knows of the container that all of them look for. */
function clueText([what, value]: Clue): string {
  switch (what) {
    case "colour":
      return `It is ${PAINTS[value]}`;
    case "pile":
      return PILES[value - 1] ?? "";
    case "part":
      return `It is in the ${PARTS[value]} of the yard`;
    default:
      return `The closest one to it is ${PAINTS[value]}`;
  }
}
/** What is in all the others. */
const OTHERS = [
  ...["Bananas", "Office chairs", "Nothing. It echoes", "Somebody snores in there"],
  ...["Garden gnomes", "Left-handed umbrellas", "A smaller container", "Rubber ducks"],
];
/** What they hear when they knock on one. */
export const heard = (said: number) =>
  said === 0 ? "Shoes! This is the one" : `No. ${OTHERS[(said - 1) % OTHERS.length]}`;

export function Clues({ now: { crew, step }, clues }: { now: JobNow; clues: readonly Clue[] }) {
  return (
    <div className="cod-job-clues">
      {/* From five of them on, two know the same. And with one found it is about the one after that. */}
      <small>
        {crew.length > 1 && crew.length < 5 ? "Only you know" : "You know"}
        {step !== "seek" && " of the next one"}
      </small>
      <ul>
        {clues.map((c) => (
          <li key={c[0]}>
            {(c[0] === "colour" || c[0] === "beside") && (
              <i style={{ background: `rgb(${(BOX_PAINT[c[1]] ?? []).join(" ")})` }} />
            )}
            {clueText(c)}
          </li>
        ))}
      </ul>
    </div>
  );
}
