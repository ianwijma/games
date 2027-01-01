/** What somebody does with presets of their own: save, rename, delete, and in and out as a file. Where they are kept: `shelf.ts`. */
import { mapPart, sameMap } from "../level/mapparts";
import { PRESETS, type Preset } from "../map/presets";
import type { Settings } from "../map/settings";
import { download } from "./browser";
import { freeName, fromFile, isTaken, presetSettings, toFile } from "./shelf";
import type { Chosen } from "./types";

/** The preset with this name, and how far these settings went from it. `alone`: not over a lobby. */
export function chosenOf(
  name: string | null,
  mine: Preset[],
  values: Settings,
  alone: boolean,
): Chosen {
  const all = [...PRESETS, ...mine];
  const current = all.find((p) => p.name === name);
  const own = current !== undefined && mine.includes(current);
  // In a lobby every world has a seed of its own, so that is no change.
  const from = current && {
    ...presetSettings(current),
    ...(!alone && { seed: values.seed ?? "" }),
  };
  const altered = from !== undefined && !sameMap(from, values);
  const nameless = alone ? "Your own settings" : "Custom";
  const title = current ? `${current.name}${altered ? " (changed)" : ""}` : nameless;
  return { all, mine, current, own, altered, title };
}

export function ownPresets({
  mine,
  current,
  values,
  choose,
  keep,
  say,
  load,
}: {
  mine: Preset[];
  /** The preset these settings started from. */
  current: Preset | undefined;
  values: Settings;
  /** From now on the settings are of this one, or of none. */
  choose: (name: string | null) => void;
  /** Keeps this list, and says that it is done. */
  keep: (list: Preset[], done: string) => void;
  say: (message: string) => void;
  load: (preset: Preset) => void;
}) {
  return {
    save(name: string) {
      const others = mine.filter((p) => !isTaken(p.name, [{ name, settings: {} }]));
      choose(name);
      keep([...others, { name, settings: mapPart(values) }], `Saved as ${name}.`);
    },
    rename(name: string) {
      choose(name);
      keep(
        mine.map((p) => (p === current ? { ...p, name } : p)),
        `Renamed to ${name}.`,
      );
    },
    remove() {
      choose(null);
      keep(
        mine.filter((p) => p !== current),
        `${current?.name} deleted. Its settings are still on the screen.`,
      );
    },
    saveFile() {
      const file = toFile({ name: current?.name ?? String(values.seed), settings: values });
      download(file.name, new Blob([file.text], { type: "application/json" }));
    },
    async openFile(file: File) {
      // A preset is a few kilobytes; anything big is another file.
      const found = file.size < 1_000_000 ? fromFile(await file.text()) : null;
      if (!found) {
        say(`${file.name} is not a Crime or Die preset.`);
        return;
      }
      const preset = { name: freeName(found.name, mine), settings: found.settings };
      keep([...mine, preset], `Imported as ${preset.name}.`);
      load(preset);
    },
  };
}
