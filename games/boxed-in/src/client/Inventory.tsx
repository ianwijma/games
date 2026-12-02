"use client";
/**
 * The slots at the bottom of the screen (plan C5): two guns, the melee weapon, and the bandages
 * (always shown; the count is the badge). Gun badges read `magazine/reserve`. Tap a slot (with a
 * ground card selected: swap it in); tap the bandage slot to heal; hold any slot (450 ms) to be
 * offered "Drop", which never also uses it.
 * Every target is at least 44 px.
 */
import { useEffect, useMemo, useRef } from "react";
import { type FaceId, spriteDataUrl } from "../art/sprites";
import { ITEM_IDS, KIND, type SlotId } from "../rules/types";
import { RULES } from "../rules/weapons";
import { type Card, HEAL_SLOT, itemName, type Kit, slotsAccepting } from "./actions";
import { slotKey } from "./bindings";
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

export { itemName };

function SlotButton({
  slot,
  label,
  kind,
  badge,
  active,
  target,
  big,
  ghost,
  keyHint,
  dim,
  busy,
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
  /** Kind drawn faintly when the slot is empty, so players learn what goes here. */
  ghost?: number;
  /** Desktop key shown in the corner. */
  keyHint?: string;
  /** Nothing useful to do with it right now. */
  dim?: boolean;
  /** An action on this slot is running (the heal): shows a fill over its duration. */
  busy?: boolean;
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
  const url = kind === null ? (ghost === undefined ? null : faceUrl(ghost)) : faceUrl(kind);
  return (
    <button
      type="button"
      className={`bx-slot${big ? " big" : ""}${active ? " active" : ""}${target ? " target" : ""}${kind === null ? " empty" : ""}${dim ? " dim" : ""}${busy ? " busy" : ""}`}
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
      {busy ? <span className="bx-heal-fill" aria-hidden="true" /> : null}
      {url ? <img src={url} alt="" draggable={false} /> : null}
      {badge ? <span className="bx-badge">{badge}</span> : null}
      {keyHint ? <span className="bx-key">{keyHint}</span> : null}
    </button>
  );
}

export interface InventoryProps {
  kit: Kit | null;
  /** Rounds in the gun in hand, from the latest snapshot (fresher than the kit's). */
  mag: number | null;
  /** The shared reserve, shown next to each gun's magazine as `mag/reserve`. */
  ammo: number | null;
  /** Health now, from the latest snapshot: the bandage slot dims at full health. */
  hp: number;
  /** Maximum health in this round. */
  maxHp: number;
  /** A bandage is being applied. */
  healing: boolean;
  /** Desktop (shows key badges). */
  touch: boolean;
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
  hp,
  maxHp,
  healing,
  touch,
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
    return `${i === kit.slot && mag !== null ? mag : g[1]}/${ammo ?? 0}`;
  };
  const healCap = kit.bag ? RULES.healCapBag : RULES.healCap;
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
      <div className="bx-guns">
        <SlotButton
          slot={0}
          label="Gun 1"
          kind={kit.guns[0]?.[0] ?? null}
          badge={gunBadge(0)}
          active={kit.slot === 0}
          target={fits.includes(0)}
          keyHint={touch ? undefined : slotKey(0)}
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
          keyHint={touch ? undefined : slotKey(1)}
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
        <SlotButton
          slot={HEAL_SLOT}
          label="Bandages"
          kind={kit.heals > 0 ? KIND.bandage : null}
          ghost={KIND.bandage}
          badge={`${kit.heals}/${healCap}`}
          keyHint={touch ? undefined : slotKey(HEAL_SLOT)}
          dim={hp >= maxHp && !healing}
          busy={healing}
          onTap={onTapSlot}
          onHold={onHoldSlot}
        />
      </div>
    </div>
  );
}
