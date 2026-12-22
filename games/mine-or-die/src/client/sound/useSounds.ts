"use client";
/**
 * The board's sound (spec 4): makes the player, the director and the mixer once per board and feeds
 * them: the shared switch, taps and keys (the audio context may only start from one), the page being
 * hidden or shown, the room's chat, and each frame's facts. What it returns is one stable object the
 * board calls; every call is guarded, so a sound that fails is a silence and never a broken board.
 *
 * The engine is made in an effect and destroyed in its cleanup, so a strict-mode mount, unmount and
 * mount gets a new one and the dead one is never used. The switch off still feeds the director (a
 * switch back on must not play old news); only what costs time is skipped.
 */
import { useSound } from "@games/react";
import type { ActionOutcome } from "@games/realtime";
import { useEffect, useRef, useState } from "react";
import type { Action } from "../../types";
import {
  type ChatLine,
  createDirector,
  type Director,
  type FrameFacts,
  type UiSound,
} from "./director";
import { createMixer, type Mixer } from "./mixer";
import { createSoundPlayer, type SoundPlayer } from "./player";

/** What the board calls. */
export interface Sounds {
  /** One frame's facts, at the end of the frame loop. */
  frame(facts: FrameFacts): void;
  /** A sound of the page itself: a tap that sends nothing, a ghost turned, a refusal of the page. */
  ui(name: UiSound): void;
  /** An action went out. */
  sent(action: Action): void;
  /** The action's answer; `turned`: a place that turned a belt. */
  answered(action: Action, outcome: ActionOutcome, how?: { turned?: boolean }): void;
}

interface Engine {
  player: SoundPlayer;
  director: Director;
  mixer: Mixer;
}

/** Runs `fn`; a failure is silence. */
function safely(fn: () => void): void {
  try {
    fn();
  } catch {
    // no sound, never a broken board
  }
}

const hasBeenActive = (): boolean =>
  typeof navigator !== "undefined" &&
  (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
    ?.hasBeenActive === true;

const isHidden = (): boolean =>
  typeof document !== "undefined" && document.visibilityState === "hidden";

/**
 * `chat`: the board's chat prop (absent when the shell has none). `me`: your player id. `serverNow`:
 * the relay's clock, which dates the chat lines.
 */
export function useSounds(
  chat:
    | {
        messages?: {
          getSnapshot(): readonly ChatLine[];
          subscribe(listener: () => void): () => void;
        };
      }
    | undefined,
  me: string | null,
  serverNow: () => number,
  round: "playing" | "ended",
): Sounds {
  const [on] = useSound();
  const engine = useRef<Engine | null>(null);
  const onRef = useRef(on);
  onRef.current = on;
  const meRef = useRef(me);
  meRef.current = me;
  const messages = chat?.messages;

  const [sounds] = useState<Sounds>(() => ({
    frame(facts) {
      safely(() => {
        const e = engine.current;
        if (!e) return;
        const out = e.director.frame(facts);
        // The switch off: the director has seen the frame, nothing costs more.
        if (!onRef.current) return;
        for (const w of e.mixer.mix(out.wishes, facts.now)) {
          e.player.play(w.name, w.volume, w.pan, w.own);
        }
        if (out.loops) e.player.loops(out.loops);
        e.player.music(out.music);
      });
    },
    ui(name) {
      safely(() => engine.current?.director.ui(name));
    },
    sent(action) {
      safely(() => engine.current?.director.sent(action));
    },
    answered(action, outcome, how) {
      safely(() => engine.current?.director.answered(action, outcome, how));
    },
  }));

  // The engine, the taps, the page's visibility.
  useEffect(() => {
    let made: Engine | null = null;
    try {
      made = { player: createSoundPlayer(), director: createDirector(), mixer: createMixer() };
    } catch {
      return;
    }
    const e = made;
    engine.current = e;
    safely(() => e.player.setOn(onRef.current));
    safely(() => e.player.setHidden(isHidden()));
    // A tap in the lobby counts: the page has been active already.
    if (hasBeenActive()) safely(() => e.player.tap());
    const tap = (): void => safely(() => e.player.tap());
    const shown = (): void => safely(() => e.player.setHidden(isHidden()));
    const gone = (): void => safely(() => e.player.setHidden(true));
    window.addEventListener("pointerup", tap, true);
    window.addEventListener("touchend", tap, true);
    window.addEventListener("keydown", tap, true);
    document.addEventListener("visibilitychange", shown);
    window.addEventListener("pagehide", gone);
    window.addEventListener("pageshow", shown);
    return () => {
      window.removeEventListener("pointerup", tap, true);
      window.removeEventListener("touchend", tap, true);
      window.removeEventListener("keydown", tap, true);
      document.removeEventListener("visibilitychange", shown);
      window.removeEventListener("pagehide", gone);
      window.removeEventListener("pageshow", shown);
      if (engine.current === e) engine.current = null;
      safely(() => e.player.destroy());
    };
  }, []);

  // The shared switch. Off: what plays is cut at once, and what the music was told is forgotten.
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    safely(() => {
      if (!on) {
        e.player.music(null);
        e.player.loops([]);
      }
      e.player.setOn(on);
      if (on && hasBeenActive()) e.player.tap();
    });
  }, [on]);

  // The end of the round: the shell's phase goes from "playing" to "ended" while the board is up.
  // Not read from the frames: the ended copy arrives as a restored full game (or none), and the
  // director keeps quiet about those. A board that comes up already ended is a page opened on the
  // results, not an ending.
  const prevRound = useRef(round);
  useEffect(() => {
    const was = prevRound.current;
    prevRound.current = round;
    if (was !== "playing" || round !== "ended" || !onRef.current || isHidden()) return;
    safely(() => engine.current?.player.play("gameOver", 1, 0, true));
  }, [round]);

  // The room's chat: a new last line from someone else sounds, history does not.
  useEffect(() => {
    if (!messages) return;
    const since = serverNow();
    const read = (): void =>
      safely(() =>
        engine.current?.director.chat(messages.getSnapshot(), meRef.current ?? undefined, since),
      );
    read();
    return messages.subscribe(read);
  }, [messages, serverNow]);

  return sounds;
}
