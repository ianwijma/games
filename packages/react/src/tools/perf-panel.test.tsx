// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Panel } from "./Panel";
import { RecMarker } from "./PerfSection";
import { type PerfEnv, PerfRecorder } from "./perf";
import { definePageTools } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let pending: ((t: number) => void) | null = null;
let now = 0;
const env: PerfEnv = {
  now: () => now,
  raf: (cb) => {
    pending = cb;
    return 1;
  },
  caf: () => {
    pending = null;
  },
  longTasks: () => () => {},
  heapMB: () => -1,
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  now = 0;
  pending = null;
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const page = definePageTools({ groups: [{ id: "debug", label: "Debug" }], tools: [] });
const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent);
const click = (label: string) => {
  const b = [...host.querySelectorAll("button")].find((x) => x.textContent === label);
  act(() => b?.click());
};

test("the Debug group records: start, a live timer, REC marker, stop and save", async () => {
  const recorder = new PerfRecorder(env, 120_000, 100, null);
  const onStart = vi.fn(() => recorder.start(undefined, { siteVersion: "pr-2" }));
  act(() =>
    root.render(
      <>
        <Panel
          page={page}
          world={null}
          me={null}
          flags={{}}
          errors={{}}
          onClose={() => {}}
          onToggle={() => {}}
          onRun={() => {}}
          onStartTile={() => {}}
          onOverlay={() => {}}
          perf={{ recorder, onStart }}
        />
        <RecMarker recorder={recorder} />
      </>,
    ),
  );
  expect(buttons()).toContain("Record performance");
  expect(host.querySelector(".tt-rec")).toBeNull();
  click("Record performance");
  expect(onStart).toHaveBeenCalledOnce();
  expect(buttons()).toContain("Stop and save");
  expect(host.querySelector(".tt-rec")?.textContent).toContain("REC");
  // The frame loop runs with the panel still open here; it must also run with it closed.
  for (let i = 0; i < 40; i++) {
    now += 16;
    act(() => pending?.(now));
  }
  expect(host.querySelector(".tt-perf-live")?.textContent).toMatch(/0:00 · \d+ samples/);
  await act(async () => {
    await recorder.stop();
  });
  expect(buttons()).toContain("Save file");
  expect(host.querySelector(".tt-rec")).toBeNull();
  expect(host.querySelector(".tt-perf-live")?.textContent).toMatch(/mod-perf-pr-2-.*\.json/);
});
