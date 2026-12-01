"use client";
import { useSound } from "./sound";

/** The shared sound switch, shown in every game's lobby under "On this device". Off by default. */
export function SoundToggle() {
  const [on, setOn] = useSound();
  return (
    <label className="switch" htmlFor="games-pref-sound">
      <input
        id="games-pref-sound"
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        aria-describedby="games-pref-sound-detail"
        onChange={(e) => setOn(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">Sound</span>
        <span id="games-pref-sound-detail" className="muted">
          {on ? "On" : "Off"}. Only this device.
        </span>
      </span>
    </label>
  );
}
