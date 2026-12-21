import type { OwnerTheme } from "@games/react";

/**
 * The shell's owner slips and let-in banner in the game's dark UI (2A, d226): the plates and ink of
 * `mine-or-die.css` (`.mod`: --mod-panel, --mod-plate, --mod-plate-edge, --mod-ink). The waiting,
 * loading, load-failed, pending and closed screens and the owner's banner all wear it.
 */
export const OWNER_THEME: OwnerTheme = {
  panel: "#1f2126",
  text: "#f2efe6",
  muted: "rgb(242 239 230 / 0.7)",
  border: "#34373f",
  button: "#23252b",
  buttonText: "#f2efe6",
  accent: "#ffd36a",
  backdrop: "rgb(12 11 10 / 0.78)",
  screen: "#17181c",
};
