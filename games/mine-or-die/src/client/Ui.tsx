"use client";
/**
 * The screen's controls: the hotbar, the inventory button, the sheet with its two views, and the
 * note that says why something was refused. Plain buttons; every one is a `data-control`, so the
 * gesture module leaves its touches alone. Layout lives in `mine-or-die.css`.
 */
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { sharedSprites } from "../art/shared";
import type { ItemId, Slot } from "../items";
import { RECIPE_LIST, type Recipe } from "../recipes";
import type { Mine } from "./model";
import {
  HOTBAR,
  ITEM_NAMES,
  makeable,
  recipeName,
  type SheetTab,
  secondsText,
  slotLabel,
  type UiState,
} from "./slots";

/** An item's picture, or its first letters where the page cannot draw. */
export function ItemIcon({ item }: { item: ItemId }) {
  // Keyed on the item: a slot keeps its button when its item changes (a move, a craft).
  const url = useMemo(() => sharedSprites().iconUrl(item), [item]);
  if (!url) return <span className="mod-glyph">{ITEM_NAMES[item].slice(0, 2)}</span>;
  return <img className="mod-icon" src={url} alt="" draggable={false} />;
}

function SlotButton({
  index,
  slot,
  ui,
  onTap,
  hint,
}: {
  index: number;
  slot: Slot;
  ui: UiState;
  onTap(i: number): void;
  hint?: string;
}) {
  const held = !ui.open && ui.held === index;
  const picked = ui.open && ui.picked === index;
  return (
    <button
      type="button"
      className="mod-slot"
      data-control
      data-slot={index}
      data-held={held || undefined}
      data-picked={picked || undefined}
      aria-label={slotLabel(slot)}
      aria-pressed={held || picked}
      onClick={() => onTap(index)}
    >
      {hint && <span className="mod-key">{hint}</span>}
      {slot && (
        <>
          <ItemIcon item={slot.item} />
          <span className="mod-count">{slot.n}</span>
        </>
      )}
    </button>
  );
}

/** The five hotbar slots, at the very bottom (d134). */
export function Hotbar({
  inv,
  ui,
  onTap,
}: {
  inv: readonly Slot[];
  ui: UiState;
  onTap(i: number): void;
}) {
  return (
    <div className="mod-hotbar" role="toolbar" aria-label="Hotbar" data-control>
      {Array.from({ length: HOTBAR }, (_, i) => (
        <SlotButton
          // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place; nothing reorders
          key={i}
          index={i}
          slot={inv[i] ?? null}
          ui={ui}
          onTap={onTap}
          hint={String(i + 1)}
        />
      ))}
    </div>
  );
}

/** Small, over the world at the bottom right; Close while the sheet is open (d136). */
export function InventoryButton({ open, onToggle }: { open: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      className="mod-invbtn"
      data-control
      data-open={open || undefined}
      aria-expanded={open}
      aria-label={open ? "Close inventory" : "Inventory"}
      title={open ? "Close (E)" : "Inventory (E)"}
      onClick={onToggle}
    >
      {open ? (
        "Close"
      ) : (
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
          <path
            d="M6 9a6 6 0 0 1 12 0v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM9 14h6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}

const inputsText = (r: Recipe): string =>
  r.inputs.map((i) => `${i.n} ${ITEM_NAMES[i.item].toLowerCase()}`).join(" + ");

function Queue({ mine, onCancel }: { mine: Mine; onCancel(): void }) {
  if (mine.queue.length === 0) return null;
  return (
    <section className="mod-queue" aria-label="Crafting queue">
      <ol className="mod-chips">
        {mine.queue.map((id, i) => (
          // The queue has no ids of its own: entries only ever leave from the front or all at once.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          <li key={i} className="mod-chip" data-running={i === 0 || undefined}>
            <span className="mod-chip-name">{recipeNameOf(id)}</span>
            {i === 0 && (
              <span
                className="mod-bar"
                role="progressbar"
                aria-label="Crafting progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(mine.progress * 100)}
              >
                <i style={{ width: `${Math.round(mine.progress * 100)}%` }} />
              </span>
            )}
          </li>
        ))}
      </ol>
      {mine.waiting && <p className="mod-wait">Waiting for room</p>}
      <button type="button" className="mod-cancel" data-control onClick={onCancel}>
        Cancel all
      </button>
    </section>
  );
}

const recipeNameOf = (id: string): string => {
  const r = RECIPE_LIST.find((x) => x.id === id);
  return r ? recipeName(r) : id;
};

function CraftView({
  mine,
  onCraft,
  onCancel,
}: {
  mine: Mine;
  onCraft(id: string): void;
  onCancel(): void;
}) {
  const list = makeable(mine.inv);
  return (
    <div className="mod-craft">
      <Queue mine={mine} onCancel={onCancel} />
      {list.length === 0 ? (
        <p className="mod-empty">Nothing to make yet. Mine or chop first.</p>
      ) : (
        <ul className="mod-recipes">
          {list.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="mod-recipe"
                data-control
                data-recipe={r.id}
                aria-label={`Make ${recipeName(r)}`}
                onClick={() => onCraft(r.id)}
              >
                <ItemIcon item={r.output.item} />
                <span className="mod-recipe-text">
                  <span className="mod-recipe-name">
                    {recipeName(r)}
                    {r.output.n > 1 ? ` x${r.output.n}` : ""}
                    <span className="mod-time">{secondsText(r.seconds)}</span>
                  </span>
                  <span className="mod-recipe-in">{inputsText(r)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The inventory sheet: two rows of five over the hotbar, and the toggle on its right (d104). */
export function Sheet({
  mine,
  ui,
  onSlot,
  onTab,
  onCraft,
  onCancel,
}: {
  mine: Mine;
  ui: UiState;
  onSlot(i: number): void;
  onTab(t: SheetTab): void;
  onCraft(id: string): void;
  onCancel(): void;
}) {
  const tab = (t: SheetTab, label: string): ReactNode => (
    <button
      type="button"
      className="mod-tab"
      data-control
      aria-pressed={ui.tab === t}
      onClick={() => onTab(t)}
    >
      {label}
    </button>
  );
  return (
    <section className="mod-sheet" data-control aria-label="Inventory sheet">
      <div className="mod-sheet-main">
        {ui.tab === "items" ? (
          <div className="mod-grid">
            {Array.from({ length: 10 }, (_, k) => (
              <SlotButton
                // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place; nothing reorders
                key={k}
                index={HOTBAR + k}
                slot={mine.inv[HOTBAR + k] ?? null}
                ui={ui}
                onTap={onSlot}
              />
            ))}
          </div>
        ) : (
          <CraftView mine={mine} onCraft={onCraft} onCancel={onCancel} />
        )}
      </div>
      <fieldset className="mod-tabs" aria-label="View">
        {tab("items", "Items")}
        {tab("craft", "Craft")}
      </fieldset>
    </section>
  );
}

/** Why the last thing was refused: a short dark pill that goes by itself. */
export function Note({ text }: { text: string | null }) {
  return (
    <div className="mod-note" role="status" aria-live="polite">
      {text && <span>{text}</span>}
    </div>
  );
}

/** Opening the sheet blurs whatever has focus, which closes the on-screen keyboard. */
export function useBlurOnOpen(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    // Only a text field has a keyboard to close; a focused button keeps its focus.
    if (
      active instanceof HTMLElement &&
      (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))
    ) {
      active.blur();
    }
  }, [open]);
}
