/**
 * The buttons that are in the bar on a big screen, and at the foot of the page on a phone.
 *
 * They are functions that give a button, and no components, on purpose: over a lobby the one at the foot is now this and then that. As long
 * as it is the same kind of thing at the same place React keeps the button, and with it the focus of whoever pressed it.
 */
import type { Settings } from "../map/settings";
import type { FromLobby } from "../room/lobbymaker";

export const backButton = (lobby: FromLobby) => (
  <button type="button" onClick={lobby.onBack}>
    Back
  </button>
);

/** One button stands out: this one, or Regenerate when there are changes that are not on the map yet. */
export const takeButton = (lobby: FromLobby, values: Settings, changes: number) => (
  <button
    type="button"
    className={changes === 0 ? "cod-main" : undefined}
    onClick={() => lobby.onUse(values)}
  >
    Use this map
  </button>
);

/** Makes the map, or stops when one is being made. `changes`: how many settings are not on the map yet. */
export const makeButton = ({
  alone,
  busy,
  changes,
  onGo,
  onStop,
}: {
  alone: boolean;
  busy: boolean;
  changes: number;
  onGo: () => void;
  onStop: () => void;
}) =>
  busy ? (
    <button type="button" className="cod-main" onClick={onStop}>
      Stop
    </button>
  ) : (
    <button
      type="button"
      className={alone || changes > 0 ? "cod-main" : undefined}
      data-dirty={changes > 0 || undefined}
      onClick={onGo}
    >
      Regenerate{changes > 0 ? ` (${changes})` : ""}
    </button>
  );
