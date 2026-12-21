"use client";
import { useSyncExternalStore } from "react";
import type { PerfRecorder } from "./perf";

const mmss = (s: number): string => {
  const whole = Math.floor(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const size = (bytes: number): string =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.ceil(bytes / 1000)} KB`;

/** The recorder's state, re-read twice a second while it records. */
export function usePerf(recorder: PerfRecorder) {
  return useSyncExternalStore(
    recorder.subscribe,
    () => recorder.read(),
    () => recorder.read(),
  );
}

/** The "Record performance" control of the Debug group. */
export function PerfSection({ recorder, onStart }: { recorder: PerfRecorder; onStart(): void }) {
  const s = usePerf(recorder);
  return (
    <div className="tt-tool tt-perf">
      <span className="tt-param-label">Performance log</span>
      {s.phase === "idle" && (
        <>
          <button type="button" className="tt-btn tt-run" onClick={onStart}>
            Record performance
          </button>
          <p className="tt-note">
            Close this panel, play, then come back to stop. Stops itself at 2 min.
          </p>
        </>
      )}
      {s.phase === "recording" && (
        <>
          <output className="tt-perf-live">
            {mmss(s.seconds)} · {s.samples} samples
          </output>
          <button type="button" className="tt-btn tt-run" onClick={() => void recorder.stop()}>
            Stop and save
          </button>
        </>
      )}
      {s.phase === "done" && (
        <>
          {s.result ? (
            <>
              <output className="tt-perf-live">
                {s.result.name} · {size(s.result.bytes)}
              </output>
              <button type="button" className="tt-btn tt-run" onClick={() => void recorder.save()}>
                Save file
              </button>
              {s.saved === "failed" && (
                <p className="tt-err" role="alert">
                  Could not save. Try again.
                </p>
              )}
              {s.saved && s.saved !== "failed" && (
                <p className="tt-note">Saved. Send me the file.</p>
              )}
            </>
          ) : (
            <output className="tt-perf-live">Building the file...</output>
          )}
          <button
            type="button"
            className="tt-btn"
            disabled={!s.result}
            onClick={() => recorder.discard()}
          >
            Done
          </button>
        </>
      )}
    </div>
  );
}

/** A small marker on screen while recording, so the tester knows the log is running. */
export function RecMarker({ recorder }: { recorder: PerfRecorder }) {
  const s = usePerf(recorder);
  if (s.phase !== "recording") return null;
  return (
    <div className="tt-rec" aria-hidden="true">
      <span className="tt-rec-dot" /> REC {mmss(s.seconds)}
    </div>
  );
}
