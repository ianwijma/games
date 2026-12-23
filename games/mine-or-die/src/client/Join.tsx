"use client";
/**
 * The owner's prompt for someone who waits to be let in (2B, d123, d140, d162, d227, d228), in the
 * owner menu ("Waiting to join") and in the banner at the top of the play screen.
 *
 * "(Name) joined. Last time this device played (character)." with Play as (character), Pick another,
 * New character and Refuse. The prompt shows the choice only when there is one: with no free
 * character it is the plain "Let in" and "Refuse" (a new character, d162). A pick is sent first and
 * the let-in follows only once the rules accepted it (the pick is the let-in's character, d140).
 * What the prompt offers is read ahead by `joinOptions`; the `admit` call at the tick boundary
 * decides.
 */
import { type CSSProperties, useState } from "react";
import { createPortal } from "react-dom";
import { joinOptions } from "../characters";
import { TUNING } from "../tuning";
import type { Character, State } from "../types";
import { OWNER_THEME } from "./owner-theme";

/** A pending joiner as the shell lists them. `device` is the peer's `meta.device` when it is known. */
export interface JoinerRow {
  id: string;
  name: string;
  /** What `admit` answered on the owner's last tap, else null. */
  why: string | null;
  device?: string | undefined;
}

/** The owner's let-in control in the menu and the banner: who waits and what the buttons do. */
export interface JoinControls {
  joiners: readonly JoinerRow[];
  onLetIn(id: string): void;
  onRefuse(id: string): void;
  /**
   * Sends the owner's pick for a joiner (a character id, or null for a new one) and answers with
   * the refusal text, or null once the rules accepted it. Absent: no pick is sent.
   */
  onPick?(id: string, character: string | null, device: string): Promise<string | null>;
}

/** The game's dark tokens as the shell's `--slip-*` custom properties (the owner slips use them too). */
const THEME_VARS: [keyof typeof OWNER_THEME, string][] = [
  ["panel", "--slip-panel"],
  ["text", "--slip-text"],
  ["muted", "--slip-muted"],
  ["border", "--slip-border"],
  ["button", "--slip-button"],
  ["buttonText", "--slip-button-text"],
  ["accent", "--slip-accent"],
];

export const THEME_STYLE: CSSProperties = Object.fromEntries(
  THEME_VARS.map(([key, name]) => [name, OWNER_THEME[key]]),
) as CSSProperties;

/**
 * "3 items", "1 item" or "no items": what a saved character holds. Only a Continue lobby knows it
 * (the save's characters); a running round's page holds no one else's items, so the sheets omit it.
 */
export function itemsText(c: Pick<Character, "inv">): string {
  return countText(itemCount(c));
}

/** The full slots of a saved character. */
export const itemCount = (c: Pick<Character, "inv">): number =>
  c.inv.filter((s) => s !== null).length;

export const countText = (n: number): string =>
  n === 0 ? "no items" : n === 1 ? "1 item" : `${n} items`;

function Prompt({
  joiner,
  game,
  controls,
}: {
  joiner: JoinerRow;
  game: State;
  controls: JoinControls;
}) {
  const device = joiner.device ?? "";
  const o = joinOptions(game, joiner.id, device);
  const [list, setList] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggested = o.suggested ? o.free.find((c) => c.id === o.suggested) : undefined;
  const others = o.free.filter((c) => c.id !== suggested?.id);
  // No real choice (no free character): the plain control of 2A.
  const choice = o.choice;

  const choose = async (character: string | null): Promise<void> => {
    if (busy) return;
    setError(null);
    if (controls.onPick) {
      setBusy(true);
      const why = await controls.onPick(joiner.id, character, device);
      setBusy(false);
      if (why !== null) {
        setError(why);
        return;
      }
    }
    setList(false);
    controls.onLetIn(joiner.id);
  };

  const text = suggested
    ? `${joiner.name} joined. Last time this device played ${suggested.name}.`
    : `${joiner.name} joined.`;

  return (
    <li className="mod-join" data-joiner={joiner.id}>
      <span className="mod-join-text">{text}</span>
      {o.full && (
        <span className="mod-join-why" data-world-full>
          {`The world holds ${TUNING.maxCharacters} characters. A new one cannot join; pick one that is free, or refuse.`}
        </span>
      )}
      {joiner.why !== null && <span className="mod-join-why">{joiner.why}</span>}
      {error !== null && (
        <span className="mod-join-why" role="alert">
          {error}
        </span>
      )}
      <span className="mod-join-actions">
        {choice ? (
          <>
            {suggested && (
              <button
                type="button"
                className="mod-jbtn"
                data-control
                data-primary
                disabled={busy}
                onClick={() => void choose(suggested.id)}
              >
                Play as {suggested.name}
              </button>
            )}
            {others.length > 0 && (
              <button
                type="button"
                className="mod-jbtn"
                data-control
                aria-expanded={list}
                disabled={busy}
                onClick={() => setList((v) => !v)}
              >
                {suggested ? "Pick another" : "Pick a character"}
              </button>
            )}
            <button
              type="button"
              className="mod-jbtn"
              data-control
              data-primary={suggested ? undefined : true}
              disabled={busy}
              onClick={() => void choose(null)}
            >
              New character
            </button>
          </>
        ) : (
          <button
            type="button"
            className="mod-jbtn"
            data-control
            data-primary
            disabled={busy}
            // No choice: no pick, the admission gives a new character (d162, d227).
            onClick={() => controls.onLetIn(joiner.id)}
          >
            Let in
          </button>
        )}
        <button
          type="button"
          className="mod-jbtn"
          data-control
          data-danger
          disabled={busy}
          onClick={() => controls.onRefuse(joiner.id)}
        >
          Refuse
        </button>
      </span>
      {choice && list && (
        <ul className="mod-pick-list" aria-label="Characters" data-scroll="y">
          {others.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="mod-jbtn mod-pick"
                data-control
                disabled={busy}
                onClick={() => void choose(c.id)}
              >
                <span className="mod-pick-name">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Rows({ game, controls }: { game: State; controls: JoinControls }) {
  return (
    <ul className="mod-join-list">
      {controls.joiners.map((j) => (
        <Prompt key={j.id} joiner={j} game={game} controls={controls} />
      ))}
    </ul>
  );
}

/** The menu's "Waiting to join" section. Nothing when nobody waits. */
export function JoinSection({ game, controls }: { game: State; controls: JoinControls }) {
  if (controls.joiners.length === 0) return null;
  return (
    <section className="join-section mod-join-section" style={THEME_STYLE}>
      <h2>Waiting to join</h2>
      <Rows game={game} controls={controls} />
    </section>
  );
}

/**
 * The same prompt as a banner under the HUD, so the owner sees a joiner without opening the menu.
 * It takes the place of the shell's own banner (`mine-or-die.css` hides that one while this shows).
 */
export function JoinBanner({ game, controls }: { game: State; controls: JoinControls }) {
  if (controls.joiners.length === 0) return null;
  return createPortal(
    <div
      className="join-banner mod-joinbar"
      style={THEME_STYLE}
      role="status"
      aria-live="polite"
      data-scroll="y"
    >
      <Rows game={game} controls={controls} />
    </div>,
    document.body,
  );
}
