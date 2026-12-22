/**
 * Gzip helpers for the save store and the export file (2B spec, "Save storage"). `CompressionStream`
 * is in Safari 16.4+, Chrome 80+ and Firefox 113+; where it is missing the callers fall back to
 * plain JSON (`hasGzip()` tells them).
 */

/** The two magic bytes every gzip file starts with. */
export const isGzip = (bytes: Uint8Array): boolean =>
  bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

export const hasGzip = (): boolean =>
  typeof CompressionStream === "function" && typeof DecompressionStream === "function";

/** Thrown when an unpacked stream goes past its cap (a gzip bomb) or the bytes are not gzip. */
export class GzipError extends Error {
  constructor(
    readonly code: "too-large" | "corrupt",
    message: string,
  ) {
    super(message);
  }
}

async function collect(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new GzipError("too-large", "The file is too large once unpacked");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof GzipError) throw error;
    throw new GzipError("corrupt", "The file is not valid gzip");
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

const pipe = (bytes: Uint8Array, transform: CompressionStream | DecompressionStream) =>
  new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(transform as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);

/** Compresses `bytes`. */
export async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  return collect(pipe(bytes, new CompressionStream("gzip")), Number.MAX_SAFE_INTEGER);
}

/**
 * Unpacks gzip `bytes`, streamed: the stream stops as soon as the output passes `maxBytes`, so a
 * gzip bomb never fills memory. Throws `GzipError`.
 */
export async function gunzipBytes(
  bytes: Uint8Array,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!isGzip(bytes)) throw new GzipError("corrupt", "The file is not gzip");
  return collect(pipe(bytes, new DecompressionStream("gzip")), maxBytes);
}
