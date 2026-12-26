/**
 * What the entry screen does with the save store (2B "Entry screen", "Save store"): a new world, a
 * Continue, an import. Each opens the world's writer (lock first, claim after), checks what it reads
 * and answers with what the room is made from, or the text for the player. No React.
 */
import type { SaveEnvelope } from "@games/game";
import type { Json } from "@games/protocol";
import { importWorld } from "./save-file";
import { type AnySaveGame, type SaveStore, STORE_MESSAGES, type WorldWriter } from "./save-store";
import { releaseLingering, type WorldInfo } from "./world-controller";

/** A room is made from this: the writer (claim and lock held), the world's identity, its save. */
export interface WorldStart {
  writer: WorldWriter;
  /** With `setup`, when the save says what the world was made with. */
  info: WorldInfo;
  /** The stored envelope the first round starts from; null for a world nobody played in yet. */
  envelope: SaveEnvelope | null;
  /** The envelope's `data` migrated to this build (what `savedLobby` reads); null for a new world. */
  savedData: Json | null;
  /** The row's size (Continue, import), or null for a new world: the lobby shows "unavailable". */
  sizeBytes: number | null;
  /** The move's handoff, deleted in the task in which `create` resolves. */
  handoff?: boolean;
}

export type WorldOutcome = { ok: true; start: WorldStart } | { ok: false; message: string };

export const IMPORT_WRITE_FAILED = "The imported world could not be saved on this device.";

/** Who a stored world is, from its envelope. */
export const infoOf = (envelope: SaveEnvelope): WorldInfo => ({
  worldId: envelope.worldId,
  name: envelope.name,
  createdAt: envelope.createdAt,
  ...(envelope.generatorVersion !== undefined && {
    generatorVersion: envelope.generatorVersion,
  }),
  ...(envelope.setup !== undefined && { setup: envelope.setup }),
});
/** A world nobody played in has no state to start from, and the room shows it as new. */
const startOf = (
  writer: WorldWriter,
  envelope: SaveEnvelope,
  data: Json,
  sizeBytes: number | null,
): WorldStart =>
  envelope.unplayed
    ? { writer, info: infoOf(envelope), envelope: null, savedData: null, sizeBytes: null }
    : { writer, info: infoOf(envelope), envelope, savedData: data, sizeBytes };

export async function startNewWorld(
  store: SaveStore,
  game: AnySaveGame,
  worldName: string,
  options: { now?: () => number; newWorldId?: () => string; generatorVersion?: number } = {},
): Promise<WorldOutcome> {
  const worldId = options.newWorldId?.() ?? crypto.randomUUID();
  const opened = await store.open(game, worldId);
  if (!opened.ok) return { ok: false, message: opened.message };
  return {
    ok: true,
    start: {
      writer: opened.writer,
      info: {
        worldId,
        name: worldName.trim(),
        createdAt: (options.now ?? Date.now)(),
        ...(options.generatorVersion !== undefined && {
          generatorVersion: options.generatorVersion,
        }),
      },
      envelope: null,
      savedData: null,
      sizeBytes: null,
    },
  };
}

/** Continue: the lock is asked for first and refuses a world another tab holds. */
export async function startContinue(
  store: SaveStore,
  game: AnySaveGame,
  worldId: string,
  options: {
    sizeBytes?: number | null;
    handoff?: boolean;
    /** The lock may be this page's own (the move on this build) or its old document's (a reload). */
    steal?: boolean;
  } = {},
): Promise<WorldOutcome> {
  // A world this page left a moment ago may still hold its own lock.
  releaseLingering(game.id, worldId);
  const opened = await store.open(game, worldId, options.steal ? { steal: true } : {});
  if (!opened.ok) return { ok: false, message: opened.message };
  const loaded = await store.load(game, worldId, { refuseEnded: true });
  if (!loaded.ok) {
    opened.writer.release();
    return { ok: false, message: loaded.message };
  }
  const { envelope } = loaded;
  let sizeBytes = options.sizeBytes ?? null;
  if (sizeBytes === null) {
    try {
      sizeBytes = (await store.get(game.id, worldId))?.sizeBytes ?? null;
    } catch {
      sizeBytes = null;
    }
  }
  const start = startOf(opened.writer, envelope, loaded.data, sizeBytes);
  return { ok: true, start: { ...start, ...(options.handoff && { handoff: true }) } };
}

/** Import is always a copy: a new world id, written before the room opens (d151). */
export async function startImport(
  store: SaveStore,
  game: AnySaveGame,
  file: Blob | Uint8Array,
  options: { newWorldId?: () => string } = {},
): Promise<WorldOutcome> {
  const imported = await importWorld(store, game, file, options);
  if (!imported.ok) return { ok: false, message: imported.message };
  const { writer, envelope, write } = imported;
  if (write.status !== "written") {
    writer.release();
    return { ok: false, message: IMPORT_WRITE_FAILED };
  }
  return {
    ok: true,
    start: startOf(writer, envelope, imported.loaded.data, write.sizeBytes ?? null),
  };
}

export { STORE_MESSAGES };
