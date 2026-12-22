/**
 * The board's handle and view over the head (2C step A): the game's real-time state is a head now,
 * so the board, which draws from the legacy full picture (`State`), reads the head through
 * `pictureOf`. Temporary: the area cache replaces it in the next step.
 */
import type { RealtimeCapture, RealtimeHandle, RealtimeView, RoundState } from "@games/realtime";
import { pictureOf } from "./picture";
import type { Action, Controls, Event, Head, Snapshot, State } from "./types";

type HeadHandle = RealtimeHandle<Head, Controls, Action, Snapshot, Event>;
type PictureHandle = RealtimeHandle<State, Controls, Action, Snapshot, Event>;

/** The round copy with its head turned into the picture; null stays null. */
export function pictureRound(round: RoundState<Head> | null): RoundState<State> | null {
  return round ? { ...round, game: pictureOf(round.game) } : null;
}

/** A handle whose frames carry the picture; everything else goes through. */
export function pictureHandle(handle: HeadHandle): PictureHandle {
  return {
    setControls: (controls, shot) => handle.setControls(controls, shot),
    act: (action, shot) => handle.act(action, shot),
    frame() {
      const frame = handle.frame();
      return { ...frame, game: pictureRound(frame.game) };
    },
    follow: (target) => handle.follow(target),
    capture: (options) =>
      handle.capture(options) as unknown as Promise<RealtimeCapture<State> | null>,
    resumeCapture: () => handle.resumeCapture(),
    fence: () => handle.fence(),
    detach: () => handle.detach(),
  };
}

/** A view whose round copy carries the picture. */
export function pictureView(view: RealtimeView<Head>): RealtimeView<State> {
  return { ...view, game: pictureRound(view.game) };
}
