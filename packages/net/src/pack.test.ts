import type { ClientMessage, Json } from "@games/protocol";
import { PACK_ESCAPE, PACK_MIN_CHARS, PACK_PREFIX } from "@games/protocol";
import { describe, expect, it } from "vitest";
import {
  escapeFrame,
  isPacked,
  pack,
  packBusy,
  packFrame,
  packIdle,
  startPack,
  startUnpack,
  trackPack,
  unpack,
  unpackMessage,
  wireBytes,
} from "./pack";

/** Compressible JSON of roughly `chars` characters. */
const compressible = (chars: number): Json => ({
  rows: Array.from({ length: Math.ceil(chars / 40) }, (_, i) => ({
    id: i % 7,
    name: "player-name-that-repeats",
    on: true,
  })),
});

/** Base64 of pseudo-random bytes: it does not compress. */
function noise(chars: number): string {
  const bytes = new Uint8Array(Math.ceil((chars * 3) / 4));
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).slice(0, chars);
}

describe("pack", () => {
  it("sends a small value raw and at once", async () => {
    const small = { a: 1, list: [1, 2, 3] };
    expect(startPack(small)).toBe(small);
    expect(await pack(small)).toBe(small);
    expect(await unpack(small)).toBe(small);
    const just = compressible(PACK_MIN_CHARS - 300);
    expect(JSON.stringify(just).length).toBeLessThan(PACK_MIN_CHARS);
    expect(await pack(just)).toBe(just);
  });

  it("packs compressible JSON of 20 KB into a smaller prefixed string and reads it back", async () => {
    const value = compressible(20_000);
    const raw = JSON.stringify(value);
    expect(raw.length).toBeGreaterThan(19_000);
    const packed = await pack(value);
    expect(typeof packed).toBe("string");
    expect(isPacked(packed)).toBe(true);
    expect((packed as string).startsWith(PACK_PREFIX)).toBe(true);
    expect(JSON.stringify(packed).length).toBeLessThan(raw.length / 4);
    expect(await unpack(packed)).toEqual(value);
  });

  it("round trips objects, arrays, numbers, unicode and long strings", async () => {
    const cases: Json[] = [
      compressible(3000),
      Array.from({ length: 1500 }, (_, i) => i % 10),
      { text: "漢字語 🎲 ".repeat(300), n: -1.5e-7, nul: null, ok: false },
      "plain text that is long. ".repeat(100),
      Array.from({ length: 400 }, () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
    ];
    for (const value of cases) {
      const packed = await pack(value);
      expect(isPacked(packed)).toBe(true);
      expect(await unpack(packed)).toEqual(value);
    }
  });

  it("never sends a larger value: incompressible text comes back raw and unchanged", async () => {
    const text = noise(5000);
    expect(await pack(text)).toBe(text);
    const obj = { blob: noise(5000) };
    expect(await pack(obj)).toBe(obj);
    for (const value of [text, obj]) {
      const out = await pack(value);
      expect(JSON.stringify(out).length).toBeLessThanOrEqual(JSON.stringify(value).length);
    }
  });

  it("escapes a string that starts with ~z, never larger than 6 bytes more, and reads it back", async () => {
    for (const s of ["~z1:abc", "~z0:abc", "~zfoo", "~z", `~z${"x".repeat(5000)}`]) {
      const sent = startPack(s) as Json;
      expect(typeof sent).toBe("string");
      expect(sent).toBe(PACK_ESCAPE + s);
      expect(isPacked(sent)).toBe(true);
      expect(startUnpack(sent)).toBe(s);
      expect(await unpack(sent)).toBe(s);
    }
    // A string that merely looks like a packed one is not mistaken for one.
    expect(await unpack("~zfoo")).toBe("~zfoo");
    expect(await unpack("hello")).toBe("hello");
  });

  it("returns a corrupt packed string unchanged", async () => {
    for (const bad of [
      `${PACK_PREFIX}`,
      `${PACK_PREFIX}not base64 !!!`,
      `${PACK_PREFIX}AAAA`,
      `${PACK_PREFIX}${noise(300)}`,
    ]) {
      expect(await unpack(bad)).toBe(bad);
    }
    // Valid deflate of text that is not JSON.
    const good = (await pack(compressible(4000))) as string;
    const cut = good.slice(0, Math.floor(good.length / 2));
    expect(await unpack(cut)).toBe(cut);
  });

  it("honours the inflate cap: a small packed bomb over the cap is returned unchanged", async () => {
    const bomb = { zeros: "0".repeat(200_000) };
    const packed = (await pack(bomb)) as string;
    expect(isPacked(packed)).toBe(true);
    expect(packed.length).toBeLessThan(2000);
    expect(await unpack(packed, 100_000)).toBe(packed);
    expect(await unpack(packed, 300_000)).toEqual(bomb);
  });

  it("packIdle resolves only after the work finished", async () => {
    await packIdle();
    expect(packBusy()).toBe(false);
    const work = pack(compressible(30_000));
    expect(packBusy()).toBe(true);
    let idle = false;
    void packIdle().then(() => {
      idle = true;
    });
    await Promise.resolve();
    expect(idle).toBe(false);
    await packIdle();
    expect(idle).toBe(true);
    expect(packBusy()).toBe(false);
    expect(isPacked(await work)).toBe(true);
  });

  it("trackPack counts a foreign promise as work", async () => {
    let finish: () => void = () => undefined;
    const slow = trackPack(new Promise<void>((r) => (finish = r)));
    expect(packBusy()).toBe(true);
    let idle = false;
    void packIdle().then(() => {
      idle = true;
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(idle).toBe(false);
    finish();
    await slow;
    await packIdle();
    expect(idle).toBe(true);
  });

  it("runs jobs in order, whatever their size", async () => {
    const done: number[] = [];
    const jobs = [30_000, 2_000, 60_000, 1_100].map((n, i) =>
      pack(compressible(n)).then(() => void done.push(i)),
    );
    await Promise.all(jobs);
    expect(done).toEqual([0, 1, 2, 3]);
  });
});

describe("packFrame", () => {
  const commit = (state: Json, d: Json): ClientMessage => ({
    t: "commit",
    epoch: 1,
    seq: 3,
    state,
    out: [{ to: "all", d }],
    realtimePhase: "playing",
  });

  it("packs the state and every out[].d of a commit, and keeps the other fields", async () => {
    const big = compressible(8000);
    const framed = (await packFrame(commit(big, big), false)) as ClientMessage & { t: "commit" };
    expect(isPacked(framed.state)).toBe(true);
    expect(isPacked(framed.out[0]?.d)).toBe(true);
    expect(framed).toMatchObject({ epoch: 1, seq: 3, realtimePhase: "playing" });
    expect(wireBytes(framed)).toBeLessThan(wireBytes(commit(big, big)) / 3);
    expect(await unpack(framed.state)).toEqual(big);
  });

  it("returns a small commit as the same object", async () => {
    const frame = commit({ a: 1 }, "hi");
    expect(await packFrame(frame, false)).toBe(frame);
  });

  it("packs a send only on request, and always escapes a ~z string", async () => {
    const big = compressible(8000);
    const send: ClientMessage = { t: "send", to: "all", d: big };
    expect(await packFrame(send, false)).toBe(send);
    const packed = (await packFrame(send, true)) as ClientMessage & { t: "send" };
    expect(isPacked(packed.d)).toBe(true);
    const tricky = (await packFrame({ t: "send", to: "host", d: "~z1:evil" }, false)) as {
      d: Json;
    };
    expect(tricky.d).toBe(`${PACK_ESCAPE}~z1:evil`);
  });

  it("leaves other frames alone", async () => {
    const frame: ClientMessage = { t: "ping", n: 1 };
    expect(await packFrame(frame, true)).toBe(frame);
  });
});

describe("escapeFrame", () => {
  const commit = (state: Json, d: Json): ClientMessage => ({
    t: "commit",
    epoch: 1,
    seq: 3,
    state,
    out: [{ to: "all", d }],
  });

  it("never deflates, but escapes every ~z value so the reader gets it back unchanged", async () => {
    const big = compressible(8000);
    const raw = escapeFrame(commit("~z1:state", "~zview")) as ClientMessage & { t: "commit" };
    expect(raw.state).toBe(`${PACK_ESCAPE}~z1:state`);
    expect(raw.out[0]?.d).toBe(`${PACK_ESCAPE}~zview`);
    expect(await unpack(raw.state)).toBe("~z1:state");
    expect(await unpack(raw.out[0]?.d as Json)).toBe("~zview");
    const send = escapeFrame({ t: "send", to: "host", d: "~z0:x" }) as { d: Json };
    expect(send.d).toBe(`${PACK_ESCAPE}~z0:x`);
    const plain = commit(big, big);
    expect(escapeFrame(plain)).toBe(plain);
  });
});

describe("unpackMessage", () => {
  it("unpacks a host checkpoint and a msg, nothing else", async () => {
    const big = compressible(8000);
    const packed = await pack(big);
    const host = await unpackMessage({
      t: "host",
      hostId: "p1",
      epoch: 2,
      checkpoint: { seq: 4, state: packed },
    });
    expect(host).toEqual({ t: "host", hostId: "p1", epoch: 2, checkpoint: { seq: 4, state: big } });
    const msg = await unpackMessage({ t: "msg", from: "p1", ch: "reliable", d: packed });
    expect(msg).toEqual({ t: "msg", from: "p1", ch: "reliable", d: big });
    const pong = { t: "pong", n: 1, now: 5 } as const;
    expect(await unpackMessage(pong)).toBe(pong);
  });
});

describe("wireBytes", () => {
  it("counts UTF-8 bytes of the JSON", () => {
    expect(wireBytes({ a: "é" })).toBe(new TextEncoder().encode('{"a":"é"}').length);
    expect(wireBytes({ a: "é" })).toBe(10);
  });
});
