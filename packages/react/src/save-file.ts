/**
 * Export and import of a world (2B spec "Save store" and "Security"). The file is the gzip of the
 * UTF-8 JSON of the full `SaveEnvelope`, named `<world name>.<game>.json.gz`, such as `.mod.json.gz`
 * for Mine or Die (without `.gz` when `CompressionStream` is missing). Not encrypted, not signed.
 *
 * Import is always a copy (d151): a new `worldId`, revision 1, `meta` recomputed from the state the
 * game's `fromSave` returned. The original row, its claim and its lock are never touched.
 */
import { type LoadedSave, loadSave, SAVE_LIMITS, type SaveEnvelope } from "@games/game";
import { GzipError, gunzipBytes, gzipBytes, hasGzip, isGzip } from "./gzip";
import {
  type AnySaveGame,
  type SaveStore,
  STORE_MESSAGES,
  type StoreFailure,
  type StoreFailureCode,
  type WorldWriter,
  type WriteResult,
} from "./save-store";

const failure = (code: StoreFailureCode): StoreFailure => ({
  ok: false,
  code,
  message: STORE_MESSAGES[code],
});

export interface ExportFile {
  bytes: Uint8Array;
  /** `<world name>.<game>.json.gz`, or `.<game>.json` without gzip. */
  fileName: string;
  mime: string;
}

// Control characters and the characters some file systems refuse are dropped on purpose.
// biome-ignore lint/suspicious/noControlCharactersInRegex: a file name has none
const UNSAFE_IN_NAME = /[\u0000-\u001f\u007f/\\:*?"<>|]/g;

/** What a game is called in a file name: `mine-or-die` is "mod". An id of one word stays that word. */
const shortOf = (gameId: string) => {
  const words = gameId.split("-");
  return words.length > 1 ? words.map((w) => w[0] ?? "").join("") : gameId;
};

/** A name that is safe as a file name on every platform; the world name otherwise as typed. */
export function exportFileName(worldName: string, gameId: string, gzip = hasGzip()): string {
  const clean = worldName.replace(UNSAFE_IN_NAME, " ").replace(/\s+/g, " ").trim();
  const name = clean.replace(/^\.+/, "") || "world";
  return `${name}.${shortOf(gameId)}.json${gzip ? ".gz" : ""}`;
}

/** The export file of an envelope (a stored world, or a capture for "Export backup"). */
export async function exportEnvelope(
  envelope: SaveEnvelope,
  options: { gzip?: boolean } = {},
): Promise<ExportFile> {
  const gzip = options.gzip ?? hasGzip();
  const json = new TextEncoder().encode(JSON.stringify(envelope));
  return {
    bytes: gzip ? await gzipBytes(json) : json,
    fileName: exportFileName(envelope.name, envelope.gameId, gzip),
    mime: gzip ? "application/gzip" : "application/json",
  };
}

/** The export file of a stored world. */
export async function exportWorld(
  store: SaveStore,
  gameId: string,
  worldId: string,
  options: { gzip?: boolean; game?: AnySaveGame } = {},
): Promise<({ ok: true } & ExportFile) | StoreFailure> {
  // The newest valid recovery copy on top of the full save, as `load` merges them (with `game`,
  // only a copy the game accepts, so the file always imports).
  const read = await store.readNewest(gameId, worldId, options.game);
  if (!read.ok) return read;
  return { ok: true, ...(await exportEnvelope(read.envelope, options)) };
}

/** Reads an import file: at most 4 MiB, then unpacked at most 16 MiB (streamed), then parsed. */
export async function parseImportFile(
  input: Blob | Uint8Array,
): Promise<{ ok: true; value: unknown } | StoreFailure> {
  const cap = SAVE_LIMITS.fileBytes;
  let bytes: Uint8Array;
  try {
    if (input instanceof Uint8Array) {
      if (input.byteLength > cap) return failure("tooLarge");
      bytes = input;
    } else {
      if (input.size > cap) return failure("tooLarge");
      bytes = new Uint8Array(await input.slice(0, cap + 1).arrayBuffer());
      if (bytes.byteLength > cap) return failure("tooLarge");
    }
    const unpacked = isGzip(bytes) ? await gunzipBytes(bytes, SAVE_LIMITS.unpackedBytes) : bytes;
    return {
      ok: true,
      value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(unpacked)),
    };
  } catch (error) {
    if (error instanceof GzipError && error.code === "too-large") return failure("tooLarge");
    return failure("invalid");
  }
}

export interface ImportedWorld {
  ok: true;
  /** The page's writer for the new world (claim and lock held); the room opens from this. */
  writer: WorldWriter;
  /** The envelope as stored: new `worldId`, revision 1, recomputed `meta`. */
  envelope: SaveEnvelope;
  loaded: LoadedSave<unknown>;
  /** `failed`: the save error with "Retry" (`writer.retry()`); nothing else on the device changed. */
  write: WriteResult;
}

/**
 * Import, in the order of the spec: read and check (a failure stores nothing), new `worldId`,
 * claim and lock the new key, write. Never writes over a row.
 */
export async function importWorld(
  store: SaveStore,
  game: AnySaveGame,
  input: Blob | Uint8Array,
  options: { newWorldId?: () => string } = {},
): Promise<ImportedWorld | StoreFailure> {
  const parsed = await parseImportFile(input);
  if (!parsed.ok) return parsed;
  const loaded = loadSave(game, parsed.value, { refuseEnded: true });
  if (!loaded.ok) return { ok: false, code: loaded.code, message: loaded.message };
  const worldId = options.newWorldId?.() ?? crypto.randomUUID();
  const opened = await store.open(game, worldId);
  if (!opened.ok) return opened;
  const { writer } = opened;
  const envelope: SaveEnvelope = {
    ...loaded.envelope,
    worldId,
    revision: writer.nextRevision(),
    meta: loaded.meta,
  };
  const write = await writer.save(envelope);
  return { ok: true, writer, envelope, loaded, write };
}
