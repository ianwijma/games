import type { ExportFile } from "./save-file";
import { createSaveStore, type SaveStore } from "./save-store";

/** Starts the browser's download of an export file (`<world name>.<game>.json.gz`). */
export function downloadFile(file: ExportFile): void {
  const blob = new Blob([file.bytes as BlobPart], { type: file.mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

let shared: SaveStore | null = null;

/** The page's one save store (one connection to `games-saves`). */
export function sharedSaveStore(): SaveStore {
  shared ??= createSaveStore();
  return shared;
}
