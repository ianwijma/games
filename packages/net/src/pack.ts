import type { ClientMessage, Json, ServerMessage } from "@games/protocol";
import { MAX_UNPACKED_BYTES, PACK_ESCAPE, PACK_MIN_CHARS, PACK_PREFIX } from "@games/protocol";

/*
 * State packing. A big value travels as the JSON string `"~z1:" + base64(deflate-raw(utf8(JSON)))`.
 * The relay never looks inside, so only the page that sends and the page that reads know. A string
 * that starts with `~z` is sent as `"~z0:" + s` so a reader can tell every value apart.
 */

// -- work counter ------------------------------------------------------------

let busy = 0;
let idleWaiters: (() => void)[] = [];

/**
 * Counts one piece of pack work until the returned function is called (once; later calls do
 * nothing). `packIdle` waits for all of it. The client holds one per queued frame.
 */
export function holdPack(): () => void {
  busy++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--busy > 0) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const wake of waiters) wake();
  };
}

/** Resolves when no pack or unpack work is in flight, anywhere in this module (test harnesses wait on it). */
export function packIdle(): Promise<void> {
  if (busy === 0) return Promise.resolve();
  return new Promise((resolve) => idleWaiters.push(resolve));
}

/** True while pack or unpack work is in flight (what `packIdle` waits out). */
export function packBusy(): boolean {
  return busy > 0;
}

/** Counts `p` as pack work until it settles, so `packIdle` waits for it. */
export function trackPack<T>(p: Promise<T>): Promise<T> {
  const release = holdPack();
  return p.finally(release);
}

/** Every deflate/inflate job runs after the previous one finished: the order is the same everywhere. */
let chain: Promise<unknown> = Promise.resolve();

function serial<T>(job: () => Promise<T>): Promise<T> {
  const release = holdPack();
  const run = chain.then(job);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run.finally(release);
}

// -- platform codec ----------------------------------------------------------

interface ByteStreamPair {
  readable: {
    getReader(): {
      read(): Promise<{ done: boolean; value?: Uint8Array }>;
      cancel(): Promise<void>;
    };
  };
  writable: { getWriter(): { write(chunk: Uint8Array): Promise<void>; close(): Promise<void> } };
}
type StreamCtor = new (format: "deflate-raw") => ByteStreamPair;

const platform = globalThis as unknown as {
  CompressionStream?: StreamCtor;
  DecompressionStream?: StreamCtor;
};

const noop = () => undefined;

/** Feeds `input` through `stream` and collects the output. Null when it grows past `cap` bytes. */
async function run(
  stream: ByteStreamPair,
  input: Uint8Array,
  cap: number,
): Promise<Uint8Array | null> {
  const writer = stream.writable.getWriter();
  // Errors surface on the reading side; these only keep them from becoming unhandled rejections.
  writer.write(input).catch(noop);
  writer.close().catch(noop);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.length;
    if (total > cap) {
      await reader.cancel().catch(noop);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

// -- codec seam --------------------------------------------------------------

/**
 * Raw deflate and inflate of bytes. The default is the platform streams; a test harness may set a
 * faster one that writes the same format. `inflate` returns null when the output passes `cap` bytes.
 */
export interface PackCodec {
  deflate(bytes: Uint8Array): Uint8Array | Promise<Uint8Array>;
  inflate(bytes: Uint8Array, cap: number): Uint8Array | null | Promise<Uint8Array | null>;
}

let codec: PackCodec | null = null;

/** Replaces the platform streams for every pack job. `null` goes back to them (the default). */
export function setPackCodec(next: PackCodec | null): void {
  codec = next;
}

let support: { c: unknown; d: unknown; ok: boolean } | null = null;

/**
 * True when this page can pack and unpack: a codec is set, or the platform has deflate-raw
 * streams. A page that cannot is refused by the client (an old browser).
 */
export function supportsPacking(): boolean {
  if (codec) return true;
  const c = platform.CompressionStream;
  const d = platform.DecompressionStream;
  if (support && support.c === c && support.d === d) return support.ok;
  let ok = false;
  try {
    if (c !== undefined && d !== undefined) {
      new c("deflate-raw");
      new d("deflate-raw");
      ok = true;
    }
  } catch {
    ok = false;
  }
  support = { c, d, ok };
  return ok;
}

const CHUNK = 0x8000;

function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
  }
  return btoa(parts.join(""));
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// -- values ------------------------------------------------------------------

const isPromise = <T>(v: T | Promise<T>): v is Promise<T> => v instanceof Promise;

/** True for a string `unpack` would change: a packed value or an escaped one. */
export function isPacked(value: unknown): value is string {
  return (
    typeof value === "string" && (value.startsWith(PACK_PREFIX) || value.startsWith(PACK_ESCAPE))
  );
}

function packJson(value: Json, json: string): Promise<Json> {
  return serial(async () => {
    try {
      const input = new TextEncoder().encode(json);
      // A reader refuses to inflate past the cap, so a value over it is sent as it is.
      if (input.length > MAX_UNPACKED_BYTES) return value;
      const deflated = codec
        ? await codec.deflate(input)
        : await run(
            new (platform.CompressionStream as StreamCtor)("deflate-raw"),
            input,
            Number.POSITIVE_INFINITY,
          );
      if (!deflated) return value;
      const packed = PACK_PREFIX + toBase64(deflated);
      // Never larger: the packed string costs two quotes on the wire.
      return packed.length + 2 < json.length ? packed : value;
    } catch {
      return value;
    }
  });
}

/**
 * The value as it goes on the wire, at once when no deflate is needed (a small value, a string
 * that only needs the escape, or a platform without `CompressionStream`), else a promise.
 */
export function startPack(value: Json): Json | Promise<Json> {
  if (typeof value === "string" && value.startsWith("~z")) return PACK_ESCAPE + value;
  if (!codec && platform.CompressionStream === undefined) return value;
  const json = JSON.stringify(value);
  if (json === undefined || json.length < PACK_MIN_CHARS) return value;
  return packJson(value, json);
}

/** A value sent raw (never deflated) still needs the escape: a `~z` string would read as packed. */
function escapeOnly(value: Json): Json {
  return typeof value === "string" && value.startsWith("~z") ? PACK_ESCAPE + value : value;
}

/**
 * A client frame as it goes on the wire raw (the `now` path): nothing is deflated, but every value
 * `startPackFrame` would pack gets the escape, so the reader's `unpack` returns it unchanged.
 */
export function escapeFrame(frame: ClientMessage): ClientMessage {
  if (frame.t === "send") {
    const d = escapeOnly(frame.d);
    return d === frame.d ? frame : { ...frame, d };
  }
  if (frame.t === "commit") {
    const state = escapeOnly(frame.state);
    const ds = frame.out.map((o) => escapeOnly(o.d));
    const same =
      state === frame.state &&
      sameItems(
        ds,
        frame.out.map((o) => o.d),
      );
    return same
      ? frame
      : { ...frame, state, out: frame.out.map((o, i) => ({ ...o, d: ds[i] as Json })) };
  }
  return frame;
}

/** Packs a value that is at least `PACK_MIN_CHARS` of JSON, if that makes it smaller. Never throws. */
export function pack(value: Json): Promise<Json> {
  return Promise.resolve(startPack(value));
}

/** The reading side of `startPack`: at once for an escaped or plain value, else a promise. */
export function startUnpack(
  value: Json,
  maxBytes = MAX_UNPACKED_BYTES,
  inflate = true,
): Json | Promise<Json> {
  if (typeof value !== "string") return value;
  if (value.startsWith(PACK_ESCAPE)) return value.slice(PACK_ESCAPE.length);
  if (!inflate || !value.startsWith(PACK_PREFIX)) return value;
  if (!codec && platform.DecompressionStream === undefined) return value;
  return serial(async () => {
    try {
      const input = fromBase64(value.slice(PACK_PREFIX.length));
      const inflated = codec
        ? await codec.inflate(input, maxBytes)
        : await run(
            new (platform.DecompressionStream as StreamCtor)("deflate-raw"),
            input,
            maxBytes,
          );
      if (!inflated) return value;
      return JSON.parse(new TextDecoder().decode(inflated)) as Json;
    } catch {
      return value;
    }
  });
}

/**
 * Undoes `pack`. A value that is not packed comes back as is. A packed string that does not inflate,
 * or inflates past `maxBytes`, comes back unchanged (the same as any other garbage from a bad peer).
 */
export function unpack(value: Json, maxBytes = MAX_UNPACKED_BYTES): Promise<Json> {
  return Promise.resolve(startUnpack(value, maxBytes));
}

/** UTF-8 byte length of the frame as it goes on the wire. */
export function wireBytes(frame: unknown): number {
  return new TextEncoder().encode(JSON.stringify(frame)).length;
}

function all<T>(items: (T | Promise<T>)[]): T[] | Promise<T[]> {
  return items.some(isPromise) ? Promise.all(items) : (items as T[]);
}

function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.every((v, i) => v === b[i]);
}

/**
 * A client frame as it goes on the wire, at once when no deflate is needed. `commit`: the `state`
 * and every `out[].d`. `send`: `d` when `packSend`; otherwise only the escape (a `~z` string).
 */
export function startPackFrame(
  frame: ClientMessage,
  packSend: boolean,
): ClientMessage | Promise<ClientMessage> {
  if (frame.t === "send") {
    const d =
      packSend || (typeof frame.d === "string" && frame.d.startsWith("~z"))
        ? startPack(frame.d)
        : frame.d;
    if (!isPromise(d)) return d === frame.d ? frame : { ...frame, d };
    return d.then((packed) => ({ ...frame, d: packed }));
  }
  if (frame.t === "commit") {
    const state = startPack(frame.state);
    const ds = frame.out.map((o) => startPack(o.d));
    const build = (s: Json, packed: Json[]): ClientMessage =>
      s === frame.state &&
      sameItems(
        packed,
        frame.out.map((o) => o.d),
      )
        ? frame
        : { ...frame, state: s, out: frame.out.map((o, i) => ({ ...o, d: packed[i] as Json })) };
    if (!isPromise(state) && !ds.some(isPromise)) return build(state, ds as Json[]);
    return Promise.all([state, all(ds)]).then(([s, packed]) => build(s, packed));
  }
  return frame;
}

/** `startPackFrame` as a promise: the frame as it goes on the wire (measure it with `wireBytes`). */
export function packFrame(frame: ClientMessage, packSend: boolean): Promise<ClientMessage> {
  return Promise.resolve(startPackFrame(frame, packSend));
}

/**
 * A relay message with its `host` checkpoint state and `msg` data unpacked, at once if nothing needs
 * inflating. `host`: only a `msg` from this peer is inflated (a packed value comes from the host
 * alone); from anyone else only the escape is removed. Undefined: every `msg` is inflated.
 */
export function startUnpackMessage(
  message: ServerMessage,
  host?: string | null,
): ServerMessage | Promise<ServerMessage> {
  if (message.t === "msg") {
    const inflate = host === undefined || message.from === host;
    const d = startUnpack(message.d, MAX_UNPACKED_BYTES, inflate);
    if (!isPromise(d)) return d === message.d ? message : { ...message, d };
    return d.then((unpacked) => ({ ...message, d: unpacked }));
  }
  if (message.t === "host" && message.checkpoint) {
    const { checkpoint } = message;
    const state = startUnpack(checkpoint.state);
    if (!isPromise(state)) {
      return state === checkpoint.state
        ? message
        : { ...message, checkpoint: { ...checkpoint, state } };
    }
    return state.then((unpacked) => ({
      ...message,
      checkpoint: { ...checkpoint, state: unpacked },
    }));
  }
  return message;
}

/** A relay message with every packed value unpacked (test frame logs read frames this way). */
export function unpackMessage(message: ServerMessage): Promise<ServerMessage> {
  return Promise.resolve(startUnpackMessage(message));
}
