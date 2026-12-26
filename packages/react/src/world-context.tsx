"use client";
import type { Json } from "@games/protocol";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import type { SaveListEntry } from "./save-store";
import { Button } from "./ui";
import { useWorldState } from "./WorldSheets";
import type { WorldController } from "./world-controller";

/**
 * What a game page can do with the owner's world (2B). Present only on the owner's page of a game
 * whose definition has `saves`; `useWorldSave()` is null everywhere else (guests, games without
 * saves, local play), so a game places its pieces only when it gets an api:
 *
 *   const world = useWorldSave();
 *   useEffect(() => { if (world && dayEnded) void world.saveDayEnd({ ended: over }); }, [dayEnded]);
 *   {world && <ExportBackupButton />}
 */
/**
 * What the World part of the lobby does (decision 293). Whatever can fail answers with a text for the
 * player, or null when it worked: then that world is the one a Start is from.
 */
export interface LobbyWorlds {
  /** The world a Start is from now. */
  pickedId: string | null;
  /** A world on top of the list with "Still the old version" (the move found the old site). */
  stillOld: string | null;
  /** The device's worlds of this game, newest first. Rejects when the database cannot be read. */
  list(): Promise<SaveListEntry[]>;
  pick(entry: SaveListEntry): Promise<string | null>;
  /** A new world, with a name of its own until it is renamed. */
  create(): Promise<string | null>;
  rename(name: string): void;
  /** The owner changed something in a world nobody played in yet: it goes to the device. */
  edited(): void;
  importFile(file: File): Promise<string | null>;
  remove(entry: SaveListEntry): Promise<void>;
  /** Hands the world over as a file. False: it could not be read. */
  exportFile(entry: SaveListEntry): Promise<boolean>;
}

export interface WorldSaveApi {
  /** For the lobby: which world a Start is from. */
  worlds: LobbyWorlds;
  /** The world's name, as saved. */
  worldName: string;
  /** A Continue room: the loaded save's data (migrated to this build). Null for a new world. */
  savedData: Json | null;
  /** iPhone or iPad: Export backup belongs on the day-end screen (d120). */
  ios: boolean;
  /** A write is queued or running. */
  saving: boolean;
  /** The last completed write (ms), or null. */
  savedAt: number | null;
  /** The save error sheet is up. */
  error: boolean;
  /** Another tab owns this world's save. */
  fenced: boolean;
  /**
   * The day-end sequence starts: a full save, without pausing (the sequence is a pause by itself).
   * `ended`: the quota was missed and the world is lost (d31): the row is final. Calling it twice
   * for one tick writes once.
   */
  saveDayEnd(options?: { ended?: boolean }): Promise<void>;
  /** Downloads the world as a file (the newest capture, or the stored row). Resolves false if none. */
  exportBackup(): Promise<boolean>;
  /** Owner menu: "Save and leave". Captures, writes, then leaves; shows "Saving…" and the save error. */
  saveAndLeave(): Promise<void>;
  /** Owner menu: "New room from last save". The move to a new room of this world (same build or new). */
  newRoomFromLastSave(): Promise<void>;
  /** "Back to lobby": captures and writes first. Use instead of the board's `backToLobby` if you own the button. */
  backToLobby(): Promise<void>;
}

const Context = createContext<WorldSaveApi | null>(null);

export interface WorldSaveProviderProps {
  controller: WorldController;
  worlds: LobbyWorlds;
  ios: boolean;
  savedData?: Json | null;
  actions: {
    saveAndLeave(): Promise<void>;
    newRoomFromLastSave(): Promise<void>;
    backToLobby(): Promise<void>;
  };
  children: ReactNode;
}

export function WorldSaveProvider({
  controller,
  worlds,
  ios,
  savedData = null,
  actions,
  children,
}: WorldSaveProviderProps) {
  const state = useWorldState(controller);
  const { saveAndLeave, newRoomFromLastSave, backToLobby } = actions;
  const api = useMemo<WorldSaveApi>(
    () => ({
      worlds: { ...worlds, pickedId: controller.boundWorldId },
      worldName: controller.info.name,
      savedData,
      ios,
      saving: state.writing,
      savedAt: state.savedAt,
      error: state.error !== null,
      fenced: state.fenced,
      saveDayEnd: async (options) => {
        await controller.saveDayEnd(options);
      },
      exportBackup: () => controller.exportBackup(),
      saveAndLeave,
      newRoomFromLastSave,
      backToLobby,
    }),
    [controller, worlds, ios, savedData, state, saveAndLeave, newRoomFromLastSave, backToLobby],
  );
  return <Context.Provider value={api}>{children}</Context.Provider>;
}

/** The owner's world api, or null (a guest, a game without saves, local play). */
export function useWorldSave(): WorldSaveApi | null {
  return useContext(Context);
}

/**
 * "Export backup" for the day-end screen of the owner on an iPhone or iPad (d120). Renders nothing
 * elsewhere, unless `always` is set (a menu that wants it on every platform).
 */
export function ExportBackupButton({
  always = false,
  className = "",
}: {
  always?: boolean;
  className?: string;
}) {
  const world = useWorldSave();
  const [failed, setFailed] = useState(false);
  if (!world || (!world.ios && !always)) return null;
  return (
    <>
      <Button
        className={className}
        onClick={() => {
          void world.exportBackup().then((ok) => setFailed(!ok));
        }}
      >
        Export backup
      </Button>
      {failed && (
        <span role="alert" className="muted">
          The backup could not be made.
        </span>
      )}
    </>
  );
}
