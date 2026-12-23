"use client";
/**
 * The screen's controls: the hotbar, the inventory button, the sheet with its two views, and the
 * note that says why something was refused. Plain buttons; every one is a `data-control`, so the
 * gesture module leaves its touches alone. Layout lives in `mine-or-die.css`.
 */
import {
  type CSSProperties,
  type MutableRefObject,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { sharedSprites } from "../art/shared";
import { canQueue, type InputCount, inputCounts } from "../craft";
import { type ItemId, type Slot, TOOL_ITEMS } from "../items";
import { seatColour } from "../palette";
import { RECIPE_LIST, type Recipe, type RecipeId, recipeOf } from "../recipes";
import { TUNING } from "../tuning";
import type { State } from "../types";
import { hasTool, isTool } from "../upgrades";
import { formatMoney } from "./format";
import { useSheetGuard } from "./guard";
import type { Mine } from "./model";
import type { SeatPopups } from "./pickup";
import { HOLD_MS, HOLD_SLOP, setItemDrag } from "./sheet-touch";
import {
  HOTBAR,
  ITEM_NAMES,
  recipeName,
  type SheetTab,
  SLOTS,
  secondsText,
  slotLabel,
  tipHint,
  tipMs,
  tipText,
  type UiState,
} from "./slots";
import { ToolSpot } from "./ToolSpot";
import { recipeWorth, slotWorth } from "./worth";

/** An item's picture, or its first letters where the page cannot draw. */
export function ItemIcon({ item }: { item: ItemId }) {
  // Keyed on the item: a slot keeps its button when its item changes (a move, a craft).
  const url = useMemo(() => sharedSprites().iconUrl(item), [item]);
  if (!url) return <span className="mod-glyph">{ITEM_NAMES[item].slice(0, 2)}</span>;
  return <img className="mod-icon" src={url} alt="" draggable={false} />;
}

/** How far (px) a mouse must move with the button down before it is a drag, not a click. */
export const DRAG_SLOP = 6;

/** Starts a drag from a slot: given to every slot of the hotbar and the sheet. */
export type DragStart = (e: ReactPointerEvent, index: number, slot: Slot) => void;

/**
 * Drag and drop between slots. A mouse drags once it has moved `DRAG_SLOP`; a finger drags after
 * a hold of `HOLD_MS` that did not drift (so a tap and a scroll keep working). While it lasts the
 * item's icon follows the pointer and the slot under it is marked (`data-drop`); letting go over a
 * slot calls `onDrop(from, to)`, anywhere else `onDrop(from, null)`. The click that follows a drag
 * is swallowed. Tap-then-tap stays the way for the keyboard and a screen reader.
 */
export function useSlotDrag(onDrop: (from: number, to: number | null) => void): {
  start: DragStart;
  ghost: ReactNode;
} {
  const [drag, setDrag] = useState<{ item: ItemId; x: number; y: number } | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const cleanup = useRef<(() => void) | null>(null);
  // The listener that swallows the click ending a drag; gone after a moment or on the next press.
  const unswallow = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      cleanup.current?.();
      unswallow.current?.();
    },
    [],
  );

  const start: DragStart = (e, index, slot) => {
    if (!slot || (e.pointerType === "mouse" && e.button !== 0)) return;
    cleanup.current?.();
    unswallow.current?.();
    const touch = e.pointerType !== "mouse";
    const from = { x: e.clientX, y: e.clientY };
    let active = false;
    let over: Element | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const slotAt = (ev: PointerEvent): Element | null => {
      const under = document.elementFromPoint?.(ev.clientX, ev.clientY) ?? (ev.target as Element);
      return under instanceof Element ? under.closest("[data-slot]") : null;
    };
    const mark = (next: Element | null) => {
      if (next === over) return;
      over?.removeAttribute("data-drop");
      over = next;
      over?.setAttribute("data-drop", "");
    };
    const begin = (x: number, y: number) => {
      active = true;
      setItemDrag(true);
      document.querySelector(`[data-slot="${index}"]`)?.setAttribute("data-dragging", "");
      setDrag({ item: slot.item, x, y });
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const moved = Math.hypot(ev.clientX - from.x, ev.clientY - from.y);
      if (!active) {
        if (touch && moved > HOLD_SLOP) return finish();
        if (!touch && moved > DRAG_SLOP) begin(ev.clientX, ev.clientY);
        else return;
      }
      setDrag({ item: slot.item, x: ev.clientX, y: ev.clientY });
      mark(slotAt(ev));
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (active) {
        const target = slotAt(ev);
        const to = target ? Number(target.getAttribute("data-slot")) : null;
        const swallow = (c: Event) => {
          c.stopPropagation();
          c.preventDefault();
          unswallow.current?.();
        };
        const timer = setTimeout(() => unswallow.current?.(), 100);
        unswallow.current = () => {
          clearTimeout(timer);
          window.removeEventListener("click", swallow, { capture: true });
          unswallow.current = null;
        };
        window.addEventListener("click", swallow, { capture: true });
        finish();
        drop.current(index, to);
      } else finish();
    };
    const finish = () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      over?.removeAttribute("data-drop");
      document.querySelector(`[data-slot="${index}"]`)?.removeAttribute("data-dragging");
      over = null;
      if (active) {
        setDrag(null);
        setItemDrag(false);
      }
      active = false;
      cleanup.current = null;
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId === e.pointerId) finish();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    cleanup.current = finish;
    if (touch) timer = setTimeout(() => begin(from.x, from.y), HOLD_MS);
  };

  const ghost = drag && (
    <div className="mod-dragghost" aria-hidden="true" style={{ left: drag.x, top: drag.y }}>
      <ItemIcon item={drag.item} />
    </div>
  );
  return { start, ghost };
}

/** What a slot of a machine looks like besides its items. */
export interface SlotLook {
  /** The slot cannot take the picked item: it steps back and says so. */
  muted?: boolean;
  /** An empty slot shows the item it waits for, faint, with how many a craft takes: "0/2". */
  ghost?: { item: ItemId; need: number };
  /** The accessible name when it differs from the item's (an empty output slot, a fuel slot). */
  label?: string;
}

export function SlotButton({
  index,
  slot,
  ui,
  onTap,
  onDrag,
  hint,
  look,
}: {
  index: number;
  slot: Slot;
  ui: UiState;
  onTap(i: number): void;
  onDrag?: DragStart;
  hint?: string;
  look?: SlotLook;
}) {
  const held = !ui.open && ui.held === index;
  const picked = ui.open && ui.picked === index;
  const ghost = !slot && look?.ghost;
  // A tool works from any slot, so holding it does nothing: its ring is a quiet one (thin, no lift).
  const quiet = held && slot !== null && TOOL_ITEMS.includes(slot.item);
  return (
    <button
      type="button"
      className="mod-slot"
      data-control
      data-slot={index}
      data-held={held || undefined}
      data-quiet={quiet || undefined}
      data-picked={picked || undefined}
      data-muted={look?.muted || undefined}
      data-ghost={ghost ? "" : undefined}
      aria-label={look?.label ?? slotLabel(slot)}
      aria-pressed={held || picked}
      aria-disabled={look?.muted || undefined}
      onPointerDown={onDrag && ((e) => onDrag(e, index, slot))}
      onClick={() => onTap(index)}
    >
      {hint && <span className="mod-key">{hint}</span>}
      {slot && (
        <>
          <ItemIcon item={slot.item} />
          <span className="mod-count">{slot.n}</span>
        </>
      )}
      {ghost && (
        <>
          <ItemIcon item={ghost.item} />
          <span className="mod-count">0/{ghost.need}</span>
        </>
      )}
    </button>
  );
}

/** The bag: the slots past the hotbar, as many as the inventory has. The sheet and the machine panel show it. */
export function BagGrid({
  inv,
  ui,
  onSlot,
  onDrag,
}: {
  inv: readonly Slot[];
  ui: UiState;
  onSlot(i: number): void;
  onDrag?: DragStart;
}) {
  return (
    <div className="mod-grid">
      {Array.from({ length: SLOTS - HOTBAR }, (_, k) => (
        <SlotButton
          // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place; nothing reorders
          key={k}
          index={HOTBAR + k}
          slot={inv[HOTBAR + k] ?? null}
          ui={ui}
          onTap={onSlot}
          onDrag={onDrag}
        />
      ))}
    </div>
  );
}

/**
 * The player's own ten slots, always 2 rows of 5 (owner), under their label. The inventory sheet, the
 * building panel and the desktop panel all show them this way, in the same place.
 */
export function Yours({
  inv,
  ui,
  onSlot,
  onDrag,
  side,
}: {
  inv: readonly Slot[];
  ui: UiState;
  onSlot(i: number): void;
  onDrag?: DragStart;
  /** What stands to the right of the slots. */
  side?: ReactNode;
}) {
  return (
    <section className="mod-yours" aria-label="Your items">
      <div className="mod-bag">
        <p className="mod-label" aria-hidden="true">
          Your items
        </p>
        <BagGrid inv={inv} ui={ui} onSlot={onSlot} onDrag={onDrag} />
      </div>
      {side}
    </section>
  );
}

/** The five hotbar slots, at the very bottom (d134). */
export function Hotbar({
  inv,
  ui,
  onTap,
  onDrag,
  inert,
}: {
  inv: readonly Slot[];
  ui: UiState;
  onTap(i: number): void;
  onDrag?: DragStart;
  /** Under the day-end screen: no focus, no taps. */
  inert?: boolean;
}) {
  return (
    <div className="mod-hotbar" role="toolbar" aria-label="Hotbar" data-control inert={inert}>
      {Array.from({ length: HOTBAR }, (_, i) => (
        <SlotButton
          // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place; nothing reorders
          key={i}
          index={i}
          slot={inv[i] ?? null}
          ui={ui}
          onTap={onTap}
          onDrag={onDrag}
          hint={String(i + 1)}
        />
      ))}
    </div>
  );
}

/**
 * Small, at the bottom right (in the hotbar's row in landscape): an up chevron opens the sheet, a
 * down chevron closes it (owner, D1 play test: the old icon was unclear).
 */
export function InventoryButton({ open, onToggle }: { open: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      className="mod-invbtn"
      data-control
      data-open={open || undefined}
      aria-expanded={open}
      aria-label={open ? "Close inventory" : "Open inventory"}
      title={open ? "Close inventory (E)" : "Open inventory (E)"}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
        <path
          d={open ? "M5 9l7 7 7-7" : "M5 15l7-7 7 7"}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/**
 * Tap or press and hold on one button (d175). A hold fires once after `HOLD_MS` and then swallows the
 * click that follows the release, so a hold never also taps. A drift or a cancel (the browser took
 * the touch to scroll) drops the hold. The click stays the tap, so the keyboard works.
 *
 * What the press is about is read once, at pointerdown (`aim`), and handed to the tap or the hold:
 * the chips shift when a group finishes, and a press must act on what was under the finger.
 */
function useHold<T>(
  aim: () => T,
  onTap: (aimed: T) => void,
  onHold: (aimed: T) => void,
  /** A click with Shift held, by mouse or by Enter or Space. Absent: it is a tap. */
  onShift?: (aimed: T) => void,
) {
  const fns = useRef({ aim, onTap, onHold, onShift });
  fns.current = { aim, onTap, onHold, onShift };
  const aimed = useRef<{ value: T; at: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const from = useRef<{ x: number; y: number } | null>(null);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    from.current = null;
  };
  const release = () => {
    stop();
    // The click of this release comes right after; a lost one (finger slid off) must not linger.
    if (fired.current) {
      if (reset.current) clearTimeout(reset.current);
      reset.current = setTimeout(() => {
        fired.current = false;
      }, 400);
    }
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (reset.current) clearTimeout(reset.current);
    },
    [],
  );

  return {
    onPointerDown(e: ReactPointerEvent) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      stop();
      fired.current = false;
      from.current = { x: e.clientX, y: e.clientY };
      const target = { value: fns.current.aim(), at: Date.now() };
      aimed.current = target;
      timer.current = setTimeout(() => {
        timer.current = null;
        fired.current = true;
        fns.current.onHold(target.value);
      }, HOLD_MS);
    },
    onPointerMove(e: ReactPointerEvent) {
      const f = from.current;
      if (f && Math.hypot(e.clientX - f.x, e.clientY - f.y) > HOLD_SLOP) stop();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onClick(e: { shiftKey: boolean }) {
      if (fired.current) {
        fired.current = false;
        return;
      }
      // A tap is shorter than a hold; an older press is not this click's (a keyboard click has none).
      const press = aimed.current;
      aimed.current = null;
      const fresh = press !== null && Date.now() - press.at < HOLD_MS + 250;
      const act = (e.shiftKey && fns.current.onShift) || fns.current.onTap;
      act(fresh && press ? press.value : fns.current.aim());
    },
  };
}

/** "Make Gear: Iron plate 1 of 2 (short), ..." for a screen reader; the row shows the same as icons. */
const recipeLabel = (r: Recipe, counts: readonly InputCount[]): string =>
  `Make ${recipeName(r)}. Needs ${counts
    .map((c) => `${ITEM_NAMES[c.item]} ${c.have} of ${c.need}${c.short ? ", short" : ""}`)
    .join(", ")}`;

function Chip({
  index,
  recipe,
  n,
  running,
  progress,
  waiting,
  onCancel,
}: {
  index: number;
  recipe: RecipeId;
  n: number;
  running: boolean;
  progress: number;
  waiting: boolean;
  onCancel(group: number, recipe: string, all: boolean): void;
}) {
  const r = recipeOf(recipe);
  const name = r ? recipeName(r) : recipe;
  const hold = useHold(
    () => ({ group: index, recipe }),
    (a) => onCancel(a.group, a.recipe, false),
    (a) => onCancel(a.group, a.recipe, true),
  );
  const pct = Math.round(progress * 100);
  return (
    <button
      type="button"
      className="mod-chip"
      data-control
      data-group={index}
      data-running={running || undefined}
      data-waiting={waiting || undefined}
      aria-label={`${name}, ${n} queued${waiting ? ", waiting for room" : ""}. Tap to cancel one, hold to cancel all`}
      {...hold}
    >
      {r && <ItemIcon item={r.output.item} />}
      <span className="mod-badge">{n}</span>
      {running ? (
        <span
          className="mod-bar"
          role="progressbar"
          aria-label="Crafting progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <i style={{ width: `${pct}%` }} />
        </span>
      ) : (
        <span className="mod-bar" aria-hidden="true">
          <i style={{ width: "0%" }} />
        </span>
      )}
    </button>
  );
}

/** How long after a press on a recipe the list is still kept steady when the queue changes size. */
const QUEUE_PRESS_MS = 1500;

/**
 * The queue: its row of chips (fixed height) and a caption line (d175). With nothing queued it is
 * one short line instead, so a short phone has room for more than one recipe; `CraftView` keeps
 * the pressed recipe in place when it grows.
 */
function Queue({
  mine,
  onCancelGroup,
  onCancelAll,
}: {
  mine: Mine;
  onCancelGroup(group: number, recipe: string, all: boolean): void;
  onCancelAll(): void;
}) {
  const empty = mine.groups.length === 0;
  return (
    <section className="mod-queue" aria-label="Crafting queue" data-empty={empty || undefined}>
      <div className="mod-qrow">
        <ol className="mod-chips" data-scroll="x">
          {mine.groups.map((g, i) => (
            // Groups have no ids of their own; they leave from anywhere but are told apart by place.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            <li key={i}>
              <Chip
                index={i}
                recipe={g.recipe}
                n={g.n}
                running={i === 0}
                progress={i === 0 ? mine.progress : 0}
                waiting={i === 0 && mine.waiting}
                onCancel={onCancelGroup}
              />
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="mod-cancel"
          data-control
          disabled={empty}
          onClick={onCancelAll}
        >
          Cancel all
        </button>
      </div>
      {mine.waiting ? (
        <p className="mod-caption mod-wait">Waiting for room</p>
      ) : (
        <p className="mod-caption">
          {empty ? "Queue empty" : "Tap cancels one, hold cancels all"}
          {/* Only where there is a mouse, and so a Shift key; a longer caption has no room. */}
          {empty && (
            <span className="mod-shift-hint">
              {" · "}Shift: {TUNING.craftHold}
            </span>
          )}
        </p>
      )}
    </section>
  );
}

function RecipeRow({
  recipe: r,
  can,
  counts,
  prices,
  onCraft,
  had,
}: {
  recipe: Recipe;
  can: boolean;
  counts: readonly InputCount[];
  prices: State["prices"];
  onCraft(id: string, n: number): void;
  /** A tool you have or are making: it cannot be made again (d346). */
  had?: "Owned" | "Queued";
}) {
  const many = (id: string) => onCraft(id, TUNING.craftHold);
  // Shift + click queues as many as a hold does (d322).
  const hold = useHold(
    () => r.id,
    (id) => onCraft(id, 1),
    many,
    many,
  );
  const worth = recipeWorth(r, prices);
  return (
    <button
      type="button"
      className="mod-recipe"
      data-control
      data-recipe={r.id}
      data-muted={!can || undefined}
      aria-disabled={!can}
      data-had={had}
      aria-label={
        had
          ? `Make ${recipeName(r)}. ${had}`
          : worth !== null
            ? `${recipeLabel(r, counts)}. Sells for ${formatMoney(worth)} each`
            : recipeLabel(r, counts)
      }
      {...hold}
    >
      <ItemIcon item={r.output.item} />
      {!had && (
        <span className="mod-need-all" aria-hidden="true">
          {counts.map((c) => ITEM_NAMES[c.item]).join(", ")}
        </span>
      )}
      <span className="mod-recipe-text">
        <span className="mod-recipe-name">
          <span className="mod-recipe-title">
            {recipeName(r)}
            {r.output.n > 1 ? ` x${r.output.n}` : ""}
            <span className="mod-time">{secondsText(r.seconds)}</span>
          </span>
          {worth !== null && <span className="mod-worth">{formatMoney(worth)}</span>}
        </span>
        <span className="mod-recipe-in">
          {had && (
            <span className="mod-had">
              <span aria-hidden="true">✓ </span>
              {had}
            </span>
          )}
          {(had ? [] : counts).map((c) => (
            <span key={c.item} className="mod-need" data-short={c.short || undefined}>
              <ItemIcon item={c.item} />
              <span className="mod-need-name">{ITEM_NAMES[c.item]}</span>
              <span className="mod-need-n">
                {c.have}/{c.need}
              </span>
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}

/** What the crafting view needs, in the sheet and in the desktop panel. */
export interface CraftProps {
  mine: Mine;
  /** Today's pit prices, for the crafting list. */
  prices: State["prices"];
  onCraft(id: string, n: number): void;
  onCancelGroup(group: number, recipe: string, all: boolean): void;
  onCancelAll(): void;
}

export function CraftView({ mine, prices, onCraft, onCancelGroup, onCancelAll }: CraftProps) {
  const p = { inv: mine.inv, craft: mine.craftRef, ...mine.tools };
  const had = (r: Recipe): "Owned" | "Queued" | undefined => {
    if (!isTool(r.output.item)) return undefined;
    if (mine.tools[r.output.item]) return "Owned";
    return hasTool(p, r.output.item) ? "Queued" : undefined;
  };
  const listRef = useRef<HTMLUListElement>(null);
  const press = useRef<{ row: Element; top: number; at: number } | null>(null);
  const empty = mine.groups.length === 0;
  const wasEmpty = useRef(empty);
  // The queue is compact when empty and full-size otherwise, so the list below moves when the first
  // craft is queued (and when the last one ends). The row the finger just pressed is kept where it
  // is, so a second tap lands on the same recipe; a row that the full queue would now cover goes
  // to the top of the list instead.
  useLayoutEffect(() => {
    if (wasEmpty.current === empty) return;
    wasEmpty.current = empty;
    const list = listRef.current;
    const pressed = press.current;
    press.current = null;
    if (!list || !pressed?.row.isConnected) return;
    if (performance.now() - pressed.at > QUEUE_PRESS_MS) return;
    const target = Math.max(pressed.top, list.getBoundingClientRect().top);
    list.scrollTop += pressed.row.getBoundingClientRect().top - target;
  }, [empty]);
  return (
    <div className="mod-craft">
      <Queue mine={mine} onCancelGroup={onCancelGroup} onCancelAll={onCancelAll} />
      <ul
        ref={listRef}
        className="mod-recipes"
        data-scroll="y"
        onPointerDownCapture={(e) => {
          const row = (e.target as Element).closest(".mod-recipe");
          press.current = row
            ? { row, top: row.getBoundingClientRect().top, at: performance.now() }
            : null;
        }}
      >
        {RECIPE_LIST.map((r) => (
          <li key={r.id}>
            <RecipeRow
              recipe={r}
              can={canQueue(p, r)}
              had={had(r)}
              counts={inputCounts(p, r)}
              prices={prices}
              onCraft={onCraft}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The inventory sheet: about half the screen, tabs on its right (d104, d175). A finger on it never
 * moves the page: moves outside a scroll area that can still scroll are cancelled.
 */
export function Sheet({
  mine,
  prices,
  ui,
  onSlot,
  onDrag,
  onTab,
  onCraft,
  onCancelGroup,
  onCancelAll,
  desk,
}: CraftProps & {
  ui: UiState;
  onSlot(i: number): void;
  onDrag?: DragStart;
  onTab(t: SheetTab): void;
  /** The desktop panel: the crafting view over the items, no tabs. */
  desk?: boolean;
}) {
  const rootRef = useRef<HTMLElement>(null);
  useSheetGuard(rootRef);
  const craft = (
    <CraftView
      mine={mine}
      prices={prices}
      onCraft={onCraft}
      onCancelGroup={onCancelGroup}
      onCancelAll={onCancelAll}
    />
  );
  const yours = (
    <Yours
      inv={mine.inv}
      ui={ui}
      onSlot={onSlot}
      onDrag={onDrag}
      side={<ToolSpot tools={mine.tools} />}
    />
  );
  if (desk) {
    return (
      <section
        ref={rootRef}
        className="mod-desk"
        data-control
        aria-label="Inventory sheet"
        onContextMenu={(e) => e.preventDefault()}
      >
        {craft}
        {yours}
      </section>
    );
  }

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
    <section
      ref={rootRef}
      className="mod-sheet"
      data-control
      aria-label="Inventory sheet"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="mod-sheet-main">{ui.tab === "items" ? yours : craft}</div>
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

/**
 * The name and count of the item just tapped, in a small dark label by its slot. Looks the slot up by
 * its `data-slot`, so the hotbar's and the sheet's both work, and keeps inside the screen. It is a
 * picture only (the slot's own label already says it to a screen reader) and takes no touches.
 * `stamp` changes with every tap, so the fade starts over.
 */
export function SlotTip({
  index,
  slot,
  stamp,
  prices,
  sheetOpen,
  controls,
  note,
}: {
  index: number;
  slot: Slot;
  stamp: number;
  /** The sheet is open: a tap on the world does not plant then. */
  sheetOpen: boolean;
  /** The build buttons (Turn, Place, the ore picker) are up: the label stays clear of them. */
  controls: boolean;
  /** The refusal note on screen, if any: the label does not cover it either. */
  note: string | null;
  /** Today's pit prices: the label shows the unit price only. */
  prices: State["prices"];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const text = tipText(slot);
  const hint = tipHint(slot, sheetOpen, index);
  const worth = slotWorth(slot, prices);
  // The text and the stamp are not read inside: a new one means a new label to place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useLayoutEffect(() => {
    const el = ref.current;
    const root = el?.parentElement;
    const anchor = root?.querySelector<HTMLElement>(`[data-slot="${index}"]`);
    if (!el || !root || !anchor) return;
    const area = root.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(
      Math.max(at.left + at.width / 2 - area.left - w / 2, 6),
      area.width - w - 6,
    );
    let above = at.top - area.top - h - 6;
    // The build buttons sit just above the hotbar, where this label goes: it must not hide Place.
    // Whatever of them it would overlap, it rides above (the ore picker sits over the other two).
    if (controls || note) {
      const x0 = left + area.left;
      const x1 = x0 + w;
      const bars = [...root.querySelectorAll(".mod-buildbar, .mod-ores, .mod-note span")].map((c) =>
        c.getBoundingClientRect(),
      );
      for (let pass = 0; pass < bars.length; pass++) {
        const y0 = above + area.top;
        const hit = bars.find(
          (b) => x0 < b.right && x1 > b.left && y0 < b.bottom && y0 + h > b.top,
        );
        if (!hit) break;
        above = hit.top - area.top - h - 6;
      }
    }
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(above >= 4 ? above : at.bottom - area.top + 6)}px`;
  }, [index, text, stamp, controls, note]);
  if (!text) return null;
  return (
    <div
      key={stamp}
      ref={ref}
      className="mod-tip"
      aria-hidden="true"
      style={{ "--tip-ms": `${tipMs(slot)}ms` } as CSSProperties}
    >
      <span className="mod-tip-name">{text}</span>
      {worth && (
        <span className="mod-tip-worth">
          <span className="mod-tip-price">{formatMoney(worth.unit)}</span>
        </span>
      )}
      {hint && <span className="mod-tip-hint">{hint}</span>}
    </div>
  );
}

/**
 * "+2 Wood" popups over every player's head: one anchor per seat. The board moves
 * `anchorRefs.current[seat]` to that player's head each frame.
 */
export function Pickups({
  popups,
  seats,
  anchorRefs,
  colours,
}: {
  popups: SeatPopups;
  seats: number;
  anchorRefs: MutableRefObject<(HTMLDivElement | null)[]>;
  /** The colour of each seat's player; a seat without one gets its index's colour. */
  colours?: readonly string[];
}) {
  return Array.from({ length: seats }, (_, seat) => (
    <div
      // biome-ignore lint/suspicious/noArrayIndexKey: a seat is its index
      key={seat}
      ref={(el) => {
        anchorRefs.current[seat] = el;
      }}
      className="mod-pops"
      aria-hidden="true"
      // The pill's edge is the player's colour, so a gain reads as theirs when heads are close.
      style={{ "--pop-colour": colours?.[seat] ?? seatColour(seat) } as CSSProperties}
    >
      {(popups[seat] ?? []).map((p) => (
        <div key={p.id} className="mod-pop" style={{ "--slot": p.slot } as CSSProperties}>
          <ItemIcon item={p.item} />
          <span>
            +{p.n} {ITEM_NAMES[p.item]}
          </span>
        </div>
      ))}
    </div>
  ));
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
