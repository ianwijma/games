/**
 * When the owner's lobby may show the save a Start will use (2B). The session takes the save only
 * for a Start made before this page saw a round: after that (Back to lobby) a Start makes a new
 * world, and the lobby shows none. No React.
 */
import type { Json } from "@games/protocol";

export interface LobbySave {
  /** The save read again for this lobby, or null. */
  data: Json | null;
  /** A round was seen on this page: no save is used any more, not even the one it was made with. */
  spent: boolean;
}

export function watchLobbySave(
  session: {
    subscribe(listener: () => void): () => void;
    getSnapshot(): { phase: string | null; isOwner?: boolean };
  },
  read: () => Promise<Json | null>,
  set: (save: LobbySave) => void,
): () => void {
  let asked = false;
  let spent = false;
  /** Raised when what was asked for no longer counts: a late answer is dropped. */
  let ask = 0;
  const check = () => {
    if (spent) return;
    const { phase, isOwner } = session.getSnapshot();
    if (phase !== null && phase !== "lobby") {
      spent = true;
      ask++;
      set({ data: null, spent });
    } else if (phase !== "lobby" || !isOwner) {
      if (!asked) return;
      asked = false;
      ask++;
      set({ data: null, spent });
    } else if (!asked) {
      asked = true;
      const mine = ++ask;
      void read().then((data) => {
        if (mine === ask) set({ data, spent });
      });
    }
  };
  const unsubscribe = session.subscribe(check);
  check();
  return () => {
    ask++;
    unsubscribe();
  };
}
