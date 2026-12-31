/** The radio of their phone. */
import type { Plays } from "../../sound/dial";
import type { AppPart, OwnNow } from "../apppart";
import { NOTE, RadioApp } from "../radio";

/** Before anybody turned it on. */
const SILENT: Plays = { station: 0, loud: 0, dull: 0, from: "phone", own: true };

export const radio: AppPart<OwnNow> = {
  ...{ id: "station", name: "Radio", colour: "#ff9fd0", icon: NOTE },
  Screen: ({ seen, input }) => (
    <RadioApp plays={seen?.radio ?? SILENT} pick={(n) => input.listens.current?.pick(n)} />
  ),
};
