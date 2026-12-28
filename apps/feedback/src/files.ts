/**
 * The files of a report. What one is follows from its bytes, never from the name or the type that came with it: whoever opens the
 * report on GitHub gets a picture that is a picture, and a save that unpacks to JSON of a sane size.
 */
import { gunzip } from "node:zlib";
import { FILES, type FileField, LIMITS } from "@games/feedback";

export interface Attached {
  field: FileField;
  /** On the branch with the files. */
  name: string;
  bytes: Uint8Array;
}
export type Refused = { problem: "bad" | "big"; file?: FileField };

const starts = (bytes: Uint8Array, text: string, at = 0) =>
  [...text].every((c, k) => bytes[at + k] === c.charCodeAt(0));

/** Its name with the right ending, or null: only WebP and JPEG, because that is what the page sends. */
export function pictureName(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 30 && starts(bytes, "RIFF") && starts(bytes, "WEBP", 8)) {
    // The file says how long it is. Nothing hangs behind it.
    return view.getUint32(4, true) + 8 === bytes.length ? "picture.webp" : null;
  }
  const { length } = bytes;
  const jpeg = length > 100 && view.getUint16(0) === 0xffd8 && view.getUint8(2) === 0xff;
  return jpeg && view.getUint16(length - 2) === 0xffd9 ? "picture.jpg" : null;
}

/** Unpacks at most so much of it: a small file can hold a very big one. */
async function isJson(zipped: Uint8Array): Promise<boolean | "big"> {
  const open = new Promise<Buffer>((done, fail) =>
    gunzip(zipped, { maxOutputLength: LIMITS.unzipped }, (e, all) => (e ? fail(e) : done(all))),
  );
  try {
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await open));
    return true;
  } catch (e) {
    return (e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" ? "big" : false;
  }
}

export async function filesOf(form: FormData): Promise<Attached[] | Refused> {
  for (const [name, value] of form.entries()) {
    if (typeof value !== "string" && !FILES.includes(name as FileField)) return { problem: "bad" };
  }
  const out: Attached[] = [];
  for (const file of FILES) {
    const all = form.getAll(file);
    const [value] = all;
    if (value === undefined) continue;
    if (all.length > 1 || typeof value === "string") return { problem: "bad", file };
    if (value.size > LIMITS[file]) return { problem: "big", file };
    const bytes = new Uint8Array(await value.arrayBuffer());
    if (file === "picture") {
      const name = pictureName(bytes);
      if (!name) return { problem: "bad", file };
      out.push({ field: file, name, bytes });
      continue;
    }
    const fine = await isJson(bytes);
    if (fine !== true) return { problem: fine === "big" ? "big" : "bad", file };
    out.push({ field: file, name: "save.json.gz", bytes });
  }
  return out;
}
