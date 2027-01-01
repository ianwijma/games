/** The pop-ups of the map maker's page: a name for a preset or a level, whether they are sure, and a map that may be too big. */
import type { Preset } from "../map/presets";
import { NamePopup, SurePopup } from "./popups";
import { isBuiltIn, isTaken } from "./shelf";
import type { Asked, Heavy, Opened } from "./types";

export function Asks({
  asked,
  heavy,
  mine,
  current,
  own,
  level,
  seed,
  onSave,
  onRename,
  onDelete,
  onLevel,
  onClose,
  onLight,
}: {
  asked: Asked;
  heavy: Heavy | null;
  /** The presets of their own. */
  mine: Preset[];
  /** The preset these settings started from, and whether it is one of their own. */
  current: Preset | undefined;
  own: boolean;
  level: Opened | null;
  seed: string;
  onSave: (name: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onLevel: (name: string) => void;
  onClose: () => void;
  /** They answered what was asked about a heavy map. */
  onLight: () => void;
}) {
  return (
    <>
      {heavy && (
        <SurePopup
          title="A very big map"
          text={heavy.warning}
          button={heavy.button}
          onDone={heavy.go}
          onClose={onLight}
        />
      )}
      {asked === "save" && (
        <NamePopup
          title="Save preset"
          start={own ? (current?.name ?? "") : ""}
          check={(name) =>
            isBuiltIn(name)
              ? { problem: "A built-in preset has that name.", button: "Save" }
              : { button: isTaken(name, mine) ? "Replace" : "Save" }
          }
          onDone={onSave}
          onClose={onClose}
        />
      )}
      {asked === "level" && (
        <NamePopup
          title="Save as level"
          start={level?.name ?? current?.name ?? seed}
          check={() => ({ button: "Save" })}
          onDone={onLevel}
          onClose={onClose}
        />
      )}
      {asked === "rename" && current && (
        <NamePopup
          title={`Rename ${current.name}`}
          start={current.name}
          check={(name) => ({
            problem: isTaken(
              name,
              mine.filter((p) => p !== current),
            )
              ? "Another preset has that name."
              : undefined,
            button: "Rename",
          })}
          onDone={onRename}
          onClose={onClose}
        />
      )}
      {asked === "delete" && current && (
        <SurePopup
          title={`Delete ${current.name}?`}
          text="It is gone from this browser for good. Export it first if you may want it back."
          button="Delete"
          onDone={onDelete}
          onClose={onClose}
        />
      )}
    </>
  );
}
