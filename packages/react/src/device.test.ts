// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from "vitest";
import { DEVICE_KEY, deviceMeta, getDeviceId, resetDeviceIdMemory } from "./device";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
  };
}

beforeEach(() => resetDeviceIdMemory());

describe("device id", () => {
  test("made once as a UUID v4, kept under games:device, the same on every call", () => {
    const storage = memoryStorage();
    const id = getDeviceId(storage);
    expect(id).toMatch(UUID_V4);
    expect(storage.items.get(DEVICE_KEY)).toBe(id);
    expect(getDeviceId(storage)).toBe(id);
    expect(deviceMeta(storage)).toEqual({ device: id });
  });

  test("an id from an earlier visit is kept; garbage is replaced", () => {
    const storage = memoryStorage();
    storage.items.set(DEVICE_KEY, "2f1c1c7e-5c0e-4a52-9d2e-0b1c4d6a7e88");
    expect(getDeviceId(storage)).toBe("2f1c1c7e-5c0e-4a52-9d2e-0b1c4d6a7e88");
    storage.items.set(DEVICE_KEY, "not a uuid");
    const fresh = getDeviceId(storage);
    expect(fresh).toMatch(UUID_V4);
    expect(storage.items.get(DEVICE_KEY)).toBe(fresh);
  });

  test("storage that throws still gives a stable id for the page", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    const id = getDeviceId(broken);
    expect(id).toMatch(UUID_V4);
    expect(getDeviceId(broken)).toBe(id);
    expect(getDeviceId(null)).toBe(id);
  });

  test("the browser's localStorage is the default", () => {
    localStorage.removeItem(DEVICE_KEY);
    const id = getDeviceId();
    expect(localStorage.getItem(DEVICE_KEY)).toBe(id);
  });
});
