"use client";
import { useTips } from "./tips";

/** "On this device" in the lobby: coaching tips in tutorial rounds. Same look as the sound switch. */
export function TipsPreference() {
  const [on, setOn] = useTips();
  return (
    <label className="switch" htmlFor="boxed-in-pref-tips">
      <input
        id="boxed-in-pref-tips"
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        aria-describedby="boxed-in-pref-tips-detail"
        onChange={(e) => setOn(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">Tips in tutorial rounds</span>
        <span id="boxed-in-pref-tips-detail" className="muted">
          {on ? "On" : "Off"}. Only this device.
        </span>
      </span>
    </label>
  );
}
