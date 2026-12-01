"use client";
import { useSound } from "./sound";

/** The shared sound switch, shown in every game's lobby under "On this device". Off by default. */
export function SoundToggle() {
  const [on, setOn] = useSound();
  return (
    <div className="flex items-start gap-3">
      <input
        id="games-pref-sound"
        type="checkbox"
        checked={on}
        aria-describedby="games-pref-sound-detail"
        onChange={(e) => setOn(e.target.checked)}
      />
      <div>
        <label htmlFor="games-pref-sound">Sound</label>
        <p id="games-pref-sound-detail" className="muted">
          Off until you switch it on. Only this device.
        </p>
      </div>
    </div>
  );
}
