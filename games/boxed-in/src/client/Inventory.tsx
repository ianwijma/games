"use client";
/**
 * The slots at the bottom of the screen (plan C5): two guns, the melee weapon, and the dice bag's
 * four slots when you have the bag. Tap a slot (with a ground card selected: swap it in); tap a bag
 * item to use it; hold any slot (450 ms) to be offered "Drop", which never also uses it.
 * Every target is at least 44 px.
 */
import { useEffect, useMemo, useRef } from "react";
import { type FaceId, spriteDataUrl } from "../art/sprites";
import { ITEM_IDS, type SlotId } from "../rules/types";
import { BAG_FIRST, BAG_SLOT_IDS, type Card, type Kit, slotHolds, slotsAccepting } from "./actions";
import { hudIcon } from "./Hud";
import { createPress } from "./press";

const faceUrls = new Map<number, string>();

/** The face sprite of an item kind, as a data URL (cached). */
export function faceUrl(kind: number): string | null {
  const id = ITEM_IDS[kind];
  if (!id) return null;
  let url = faceUrls.get(kind);
  if (!url) {
    url = spriteDataUrl(`face-${id}` as FaceId, 2);
    faceUrls.set(kind, url);
  }
  return url;
}

/** "pea-pistol" becomes "Pea Pistol". */
export function itemName(kind: number): string {
  const id = ITEM_IDS[kind];
  if (!id) return "Card";
  return id
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function SlotButton({
  slot,
  label,
  kind,
  badge,
  active,
  target,
  big,
  onTap,
  onHold,
}: {
  slot: SlotId;
  label: string;
  kind: number | null;
  badge?: string;
  active?: boolean;
  /** A card is selected and fits here. */
  target?: boolean;
  big?: boolean;
  onTap(slot: SlotId): void;
  onHold(slot: SlotId): void;
}) {
  const handlers = useRef({ onTap, onHold });
  handlers.current = { onTap, onHold };
  const press = useMemo(
    () =>
      createPress({
        onTap: () => handlers.current.onTap(slot),
        onHold: () => handlers.current.onHold(slot),
      }),
    [slot],
  );
  useEffect(() => () => press.cancel(), [press]);
  const url = kind === null ? null : faceUrl(kind);
  return (
    <button
      type="button"
      className={`bx-slot${big ? " big" : ""}${active ? " active" : ""}${target ? " target" : ""}${kind === null ? " empty" : ""}`}
      aria-label={kind === null ? `${label}, empty` : `${label}, ${itemName(kind)}`}
      aria-pressed={active ?? false}
      data-slot={slot}
      onPointerDown={(e) => {
        e.preventDefault();
        press.down();
      }}
      onPointerUp={() => press.up()}
      onPointerLeave={() => press.cancel()}
      onPointerCancel={() => press.cancel()}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onTap(slot);
        }
      }}
    >
      {url ? <img src={url} alt="" draggable={false} /> : null}
      {badge ? <span className="bx-badge">{badge}</span> : null}
    </button>
  );
}

export interface InventoryProps {
  kit: Kit | null;
  /** Rounds in the gun in hand, from the latest snapshot (fresher than the kit's). */
  mag: number | null;
  ammo: number | null;
  selected: Card | null;
  dropFor: SlotId | null;
  onTapSlot(slot: SlotId): void;
  onHoldSlot(slot: SlotId): void;
  onDrop(slot: SlotId): void;
  onDismissDrop(): void;
}

export function Inventory({
  kit,
  mag,
  ammo,
  selected,
  dropFor,
  onTapSlot,
  onHoldSlot,
  onDrop,
  onDismissDrop,
}: InventoryProps) {
  if (!kit) return null;
  const fits = selected ? slotsAccepting(selected.kind, kit) : [];
  const gunBadge = (i: 0 | 1): string | undefined => {
    const g = kit.guns[i];
    if (!g) return undefined;
    return String(i === kit.slot && mag !== null ? mag : g[1]);
  };
  return (
    <div className="bx-inv">
      {dropFor !== null && (
        <>
          <button
            type="button"
            className="bx-dismiss"
            aria-label="Cancel"
            onClick={onDismissDrop}
          />
          <div className="bx-drop">
            <button type="button" className="btn danger" onClick={() => onDrop(dropFor)}>
              Drop
            </button>
            <button type="button" className="btn" onClick={onDismissDrop}>
              Keep
            </button>
          </div>
        </>
      )}
      {kit.bag && (
        <div className="bx-bag">
          {BAG_SLOT_IDS.map((s) => (
            <SlotButton
              key={s}
              slot={s}
              label={`Bag ${s - BAG_FIRST + 1}`}
              kind={slotHolds(s, kit) ? (kit.items[s - BAG_FIRST] ?? null) : null}
              target={fits.includes(s)}
              onTap={onTapSlot}
              onHold={onHoldSlot}
            />
          ))}
        </div>
      )}
      <div className="bx-guns">
        <SlotButton
          slot={0}
          label="Gun 1"
          kind={kit.guns[0]?.[0] ?? null}
          badge={gunBadge(0)}
          active={kit.slot === 0}
          target={fits.includes(0)}
          big
          onTap={onTapSlot}
          onHold={onHoldSlot}
        />
        <SlotButton
          slot={1}
          label="Gun 2"
          kind={kit.guns[1]?.[0] ?? null}
          badge={gunBadge(1)}
          active={kit.slot === 1}
          target={fits.includes(1)}
          big
          onTap={onTapSlot}
          onHold={onHoldSlot}
        />
        <SlotButton
          slot={2}
          label="Melee"
          kind={kit.melee}
          target={fits.includes(2)}
          big
          onTap={onTapSlot}
          onHold={onHoldSlot}
        />
        <span className="bx-ammo" role="img" aria-label={`Spare ammo ${ammo ?? 0}`}>
          <img className="bx-icon" src={hudIcon("hud-ammo")} alt="" draggable={false} />
          {ammo ?? 0}
        </span>
      </div>
    </div>
  );
}
