"use client";
/**
 * Another player's inventory, opened by tapping them (2C, "Inventories"; d57, d70, d105): all 15
 * slots, read-only. Items move only between your own slots and machines, so nothing here is a button
 * except Close. It rises over the hotbar like the inventory sheet and is told by the owner again as
 * the items change, until it is closed or the player goes out of reach.
 */
import { useRef } from "react";
import type { Slot } from "../items";
import { useSheetGuard } from "./guard";
import { slotLabel } from "./slots";
import { ItemIcon } from "./Ui";

export function OpenedInventory({
  name,
  slots,
  onClose,
}: {
  /** Whose items these are. */
  name: string;
  slots: readonly Slot[];
  onClose(): void;
}) {
  const ref = useRef<HTMLElement>(null);
  useSheetGuard(ref);
  return (
    <section
      ref={ref}
      className="mod-others"
      data-control
      aria-label={`${name}'s items`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="mod-others-head">
        <div className="mod-others-text">
          <h2>{name}</h2>
          <p>Look only</p>
        </div>
        <button
          type="button"
          className="mod-others-close"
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
      <div className="mod-grid">
        {Array.from({ length: slots.length }, (_, i) => {
          const slot = slots[i] ?? null;
          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place; nothing reorders
              key={i}
              className="mod-slot mod-slot--look"
              role="img"
              data-look={i}
              aria-label={slotLabel(slot)}
            >
              {slot && (
                <>
                  <ItemIcon item={slot.item} />
                  <span className="mod-count">{slot.n}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
