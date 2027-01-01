/** What the map maker gets when it lies over a lobby. Only a type: the lobby says what it is, and the map maker takes it. */
import type { Settings } from "../map/settings";

/** What the page does when it lies over a lobby (row 294). It has no address of its own there. */
export interface FromLobby {
  /** The name of the world. */
  name: string;
  /** The preset its map is made from. Null: a map of your own. */
  preset: string | null;
  /** Takes the settings on the screen for that world. */
  onUse(settings: Settings): void;
  /** Leaves everything as it was. */
  onBack(): void;
}
