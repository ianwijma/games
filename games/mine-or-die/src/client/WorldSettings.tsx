"use client";
/**
 * The world settings dialog (1B feedback item 8): a modal in the game's dark skin, owner only. It
 * holds the day length and, since 2A, the owner wait and "owner approves joiners" (d130). Changes
 * are a draft until Save; Cancel, the close button, Escape and a tap on the dark around it throw
 * the draft away. A native `<dialog>` opened with `showModal` gives the focus trap and the inert
 * world behind it.
 */
import { useEffect, useRef, useState } from "react";
import { TUNING } from "../tuning";
import { DayLengthPicker } from "./DayLengthPicker";
import { useSheetGuard } from "./guard";

export interface WorldSettingsValues {
  /** The day length from the next day on, in minutes. */
  dayMinutes: number;
  /** Minutes the room waits for a gone owner (2A, d130). */
  ownerWait: number;
  /** The owner's let-in control has a "Refuse" button (2A, d130). */
  approve: boolean;
}

export function WorldSettings({
  values,
  onSave,
  onClose,
}: {
  values: WorldSettingsValues;
  onSave(values: WorldSettingsValues): void;
  onClose(): void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useSheetGuard(ref);
  const [draft, setDraft] = useState<WorldSettingsValues>(values);
  const dayChanged = draft.dayMinutes !== values.dayMinutes;
  const joinChanged = draft.ownerWait !== values.ownerWait || draft.approve !== values.approve;
  const changed = dayChanged || joinChanged;

  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    // jsdom and very old browsers have no showModal: the dialog is then just shown.
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, []);

  return (
    <dialog
      ref={ref}
      className="mod-dialog"
      data-control
      aria-labelledby="mod-world-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        // The world's own keys (move, inventory) stay quiet while this is open.
        e.stopPropagation();
        if (e.code === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
      onClick={(e) => {
        // A tap on the dark backdrop (the dialog element itself) closes it.
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="mod-dialog-box">
        <header className="mod-dialog-head">
          <h2 id="mod-world-title">World settings</h2>
          <button
            type="button"
            className="mod-dialog-x"
            data-control
            aria-label="Close"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <div className="mod-dialog-body" data-scroll="y">
          <section className="mod-section">
            <h3>Day length</h3>
            <DayLengthPicker
              minutes={draft.dayMinutes}
              onPick={(dayMinutes) => setDraft({ ...draft, dayMinutes })}
            />
          </section>
          <section className="mod-section">
            <h3>Owner wait</h3>
            <fieldset className="mod-chips-row" aria-label="Owner wait">
              {TUNING.ownerWaitChoices.map((m) => (
                <button
                  type="button"
                  key={m}
                  className="mod-choice"
                  data-control
                  aria-pressed={draft.ownerWait === m}
                  onClick={() => setDraft({ ...draft, ownerWait: m })}
                >
                  {m} min
                </button>
              ))}
            </fieldset>
            <p className="mod-caption">How long everyone waits when you are away</p>
          </section>
          <section className="mod-section">
            <h3>Joiners</h3>
            <button
              type="button"
              className="mod-menu-btn"
              data-control
              aria-pressed={draft.approve}
              onClick={() => setDraft({ ...draft, approve: !draft.approve })}
            >
              <span>Owner approves joiners</span>
              <span>{draft.approve ? "On" : "Off"}</span>
            </button>
            <p className="mod-caption">On adds a Refuse button for players who join</p>
          </section>
        </div>
        <footer className="mod-dialog-foot">
          <button type="button" className="mod-cancelbtn" data-control onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="mod-confirm"
            data-control
            disabled={!changed}
            onClick={() => onSave(draft)}
          >
            Save
          </button>
        </footer>
      </div>
    </dialog>
  );
}
