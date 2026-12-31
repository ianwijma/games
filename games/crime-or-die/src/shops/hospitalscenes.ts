/** What people do in more than one hospital: lie in a bed, or stand round an operation. */
import type { Job, StopMark, Way } from "./civicplan";
import type { Hours, Pose } from "./duty";
import { DAY } from "./stationhours";

/** Seconds from one time the surgeon washes their hands to the next. */
const OPERATION = 90;

interface Theatre {
  /** How many lines and columns this one lies away from the first one of the park. The room itself is the same. */
  down?: number;
  right?: number;
  /** What there is to see on the table. That is not the same in any of them (row 318). */
  see: Pose;
  /** Before the shelf where the tools come from. */
  store: readonly [line: number, column: number];
  when?: readonly Hours[];
}
/** Everybody round an operating table. Whoever walks in gets a long look (row 319). */
export function theatre({ down = 0, right = 0, see, store, when }: Theatre): Job[] {
  const at = (line: number, column: number, way: Way, pose: Pose, secs: number): StopMark => [
    line + down,
    column + right,
    way,
    pose,
    secs,
  ];
  const team = (who: Job["who"], stops: StopMark[], clock?: number): Job => ({
    ...{ who, stops, stares: true },
    ...(when && { when }),
    ...(clock && { clock }),
  });
  return [
    { who: "patient", ...(when && { when }), stops: [at(3, 4.5, "<", see, OPERATION)] },
    team(
      "surgeon",
      [
        at(9, 8.5, "^", "busy", 14),
        at(2, 4.5, "v", "busy", 48),
        at(2, 5, "v", "stand", 53),
        at(2, 4.5, "v", "busy", 76),
      ],
      OPERATION,
    ),
    team("surgeon", [at(4, 4.5, "^", "busy", 38), at(4, 4.5, "^", "cross", 7)]),
    // To the tools and back, all day.
    team("surgeon", [at(3, 7.5, "^", "busy", 5), at(3, 6, "<", "busy", 4)]),
    team("sleeper", [at(3, 3, ">", "busy", 18), at(3, 3, "<", "busy", 7)]),
    team("surgeon", [
      at(6, 6, "^", "busy", 6),
      [...store, "^", "busy", 7],
      at(6, 4, "^", "stand", 9),
    ]),
    // The next one, who has heard enough through the door.
    { who: "patient", when: DAY, stops: [at(8.5, 3, "^", "bed", 60)] },
  ];
}

/** Somebody in bed. The head lies against the wall at that side. */
export const inBed = (who: Job["who"], line: number, column: number, way: Way, secs = 80): Job => ({
  who,
  stops: [[line, column, way, "bed", secs]],
});
