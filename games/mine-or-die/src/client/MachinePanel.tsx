"use client";
/**
 * The machine panel (spec 3A, "Screens", gate G4 "Machine above items"), also a chest's and a mine's
 * (d324): in the inventory sheet's place and dark plate style. The building's slots on top, the player's bag below, the hotbar stays
 * where it is. A machine with no recipe opens on the recipe list (rows, one tap picks and goes back).
 *
 * It draws what it is given: the streamed slots (`MachineSlots`, see `area/wire.ts`) and the
 * player's items. Every tap and drag goes out through `onSlot` and `onDrag`, the same as the sheet's.
 */
import { type ReactNode, useRef } from "react";
import { isStore, type MachineSlots, type OpenedSlots, type StoreSlots } from "../area/wire";
import type { ItemId, Slot } from "../items";
import { KINDS } from "../kinds";
import { craftTicks } from "../machine";
import { type Recipe, type RecipeId, recipesFor } from "../recipes";
import { TICK_RATE } from "../tuning";
import type { BuildingKind } from "../types";
import { useSheetGuard } from "./guard";
import {
  burnSeconds,
  machineName,
  type PanelSlot,
  panelSlots,
  progressOf,
  recipeOfSlots,
  statusMark,
  statusWords,
  viewOf,
} from "./machineview";
import type { Mine } from "./model";
import { ITEM_NAMES, isMuted, machinePlace, recipeName, secondsText, type UiState } from "./slots";
import { ToolSpot } from "./ToolSpot";
import { type DragStart, ItemIcon, SlotButton, type SlotLook, Yours } from "./Ui";

/** What the panel shows: where the machine stands, what it is, and its slots (null: not arrived yet). */
export interface PanelMachine {
  x: number;
  y: number;
  kind: BuildingKind;
  s: OpenedSlots | null;
}

const CLOSE_ICON = (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
    <path
      d="M6 6l12 12M18 6L6 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

const ARROW = (
  <svg viewBox="0 0 40 20" width="40" height="20" aria-hidden="true" focusable="false">
    <path
      d="M3 10h32M26 3l9 7-9 7"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Seconds one craft of `recipe` takes in this kind of machine, to a tenth. */
const craftSeconds = (recipe: Recipe, kind: BuildingKind): number => {
  const works = KINDS[kind].works;
  const ticks = works ? craftTicks(recipe, works.speed) : recipe.ticks;
  return Math.round((ticks / TICK_RATE) * 10) / 10;
};

/** One slot of the machine with its name under it. */
function Cell({
  place,
  slot,
  ui,
  look,
  caption,
  onSlot,
  onDrag,
}: {
  place: number;
  slot: Slot;
  ui: UiState;
  look: SlotLook;
  caption: ReactNode;
  onSlot(i: number): void;
  onDrag: DragStart | undefined;
}) {
  return (
    <div className="mod-mcell">
      <SlotButton index={place} slot={slot} ui={ui} onTap={onSlot} onDrag={onDrag} look={look} />
      <span className="mod-mcap">{caption}</span>
    </div>
  );
}

const ROLE_NAME: Record<PanelSlot["role"], string> = { in: "Input", fuel: "Fuel", out: "Output" };

function MachineRow({
  machine,
  s,
  mine,
  ui,
  onSlot,
  onDrag,
}: {
  machine: PanelMachine;
  s: MachineSlots;
  mine: Mine;
  ui: UiState;
  onSlot(i: number): void;
  onDrag: DragStart | undefined;
}) {
  const view = viewOf(machine.x, machine.y, machine.kind, s);
  const recipe = recipeOfSlots(s);
  const progress = progressOf(machine.kind, s);
  const cell = (p: PanelSlot) => {
    const place = machinePlace(p.slot);
    const held: Slot = p.item !== null && p.n > 0 ? { item: p.item, n: p.n } : null;
    const ghost = p.role === "in" && p.item !== null ? { item: p.item, need: p.need } : undefined;
    const what =
      held !== null
        ? `${ITEM_NAMES[held.item]}, ${held.n}`
        : ghost
          ? `${ITEM_NAMES[ghost.item]}, 0 of ${ghost.need}`
          : "empty";
    const caption =
      p.role === "fuel" ? (
        <>
          Coal
          {s.b > 0 && <span className="mod-mcap-sub"> {secondsText(burnSeconds(s))}</span>}
        </>
      ) : p.item !== null ? (
        ITEM_NAMES[p.item]
      ) : (
        ROLE_NAME[p.role]
      );
    return (
      <Cell
        key={p.slot}
        place={place}
        slot={held}
        ui={ui}
        look={{
          muted: isMuted(ui, place, mine.inv, view),
          ...(ghost && { ghost }),
          label: `${ROLE_NAME[p.role]}: ${what}`,
        }}
        caption={caption}
        onSlot={onSlot}
        onDrag={onDrag}
      />
    );
  };
  const slots = panelSlots(machine.kind, s);
  const pct =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <div className="mod-mrow">
      <div className="mod-mgroup">{slots.filter((p) => p.role !== "out").map(cell)}</div>
      <div className="mod-marrow">
        {ARROW}
        <span
          className="mod-mbar"
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <i style={{ width: `${pct}%` }} />
        </span>
        <span className="mod-mtime">{progress ? progress.text : "- / - s"}</span>
      </div>
      <div className="mod-mgroup">{slots.filter((p) => p.role === "out").map(cell)}</div>
      {recipe && (
        <p className="mod-msum">
          <ItemIcon item={recipe.output.item} />
          <span className="mod-msum-name">{recipeName(recipe)}</span>
          <span className="mod-msum-time">{secondsText(craftSeconds(recipe, machine.kind))}</span>
        </p>
      )}
    </div>
  );
}

/** A chest's stacks, or the one slot of ore a mine holds. */
function StoreRow({
  machine,
  s,
  mine,
  ui,
  onSlot,
  onDrag,
}: {
  machine: PanelMachine;
  s: StoreSlots;
  mine: Mine;
  ui: UiState;
  onSlot(i: number): void;
  onDrag: DragStart | undefined;
}) {
  const view = viewOf(machine.x, machine.y, machine.kind, s);
  return (
    <div className="mod-mrow">
      <div className="mod-mgroup">
        {s.c.map((held, i) => {
          const place = machinePlace(i);
          const what = held ? `${ITEM_NAMES[held.item]}, ${held.n}` : "empty";
          const item = held?.item ?? s.ore;
          return (
            <Cell
              // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place; nothing reorders
              key={i}
              place={place}
              slot={held}
              ui={ui}
              look={{
                muted: isMuted(ui, place, mine.inv, view),
                label: s.ore ? `Ore: ${what}` : `Chest slot ${i + 1}: ${what}`,
              }}
              caption={item ? ITEM_NAMES[item] : "Empty"}
              onSlot={onSlot}
              onDrag={onDrag}
            />
          );
        })}
      </div>
    </div>
  );
}

/** The recipes of the machine as rows: name, time, inputs, an arrow, the output. One tap picks. */
function RecipeRows({
  kind,
  current,
  onPick,
}: {
  kind: BuildingKind;
  current: RecipeId | null;
  onPick(id: RecipeId): void;
}) {
  return (
    <ul className="mod-mlist" data-scroll="y">
      {recipesFor(kind).map((r) => {
        const seconds = secondsText(craftSeconds(r, kind));
        const isCurrent = r.id === current;
        return (
          <li key={r.id}>
            <button
              type="button"
              className="mod-mrecipe"
              data-control
              data-recipe={r.id}
              data-current={isCurrent || undefined}
              aria-current={isCurrent || undefined}
              aria-label={`${recipeName(r)}, ${seconds}. Takes ${r.fed
                .map((f) => `${ITEM_NAMES[f.item]} ${f.n}`)
                .join(", ")}. Makes ${r.output.n}${isCurrent ? ". Current" : ""}`}
              onClick={() => onPick(r.id)}
            >
              <span className="mod-mr-top">
                <span className="mod-mr-name">{recipeName(r)}</span>
                {isCurrent && <span className="mod-mr-cur">Current</span>}
                <span className="mod-mr-time">{seconds}</span>
              </span>
              <span className="mod-mr-flow" aria-hidden="true">
                {r.fed.map((f) => (
                  <span key={f.item} className="mod-mchip">
                    <ItemIcon item={f.item} />
                    {f.n}
                  </span>
                ))}
                {ARROW}
                <span className="mod-mchip">
                  <ItemIcon item={r.output.item} />
                  {r.output.n}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The panel. `listing` shows the recipe list in place of the machine row; `onList` flips it, `onPick`
 * chooses a recipe (the board sends it and goes back), `onClose` closes the whole panel.
 *
 * The building's part and the player's items are two parts with a line between them (owner). With
 * `craft` it is the desktop panel: the crafting view stays on top, the building is a strip above the
 * items, and the recipe list takes the place of both.
 */
export function MachinePanel({
  machine,
  mine,
  ui,
  listing,
  onSlot,
  onDrag,
  onList,
  onPick,
  onClose,
  craft,
}: {
  machine: PanelMachine;
  mine: Mine;
  ui: UiState;
  listing: boolean;
  onSlot(i: number): void;
  onDrag?: DragStart;
  onList(on: boolean): void;
  onPick(id: RecipeId): void;
  onClose(): void;
  craft?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useSheetGuard(ref);
  const { s, kind } = machine;
  const name = machineName(kind);
  // A chest or a mine has slots only: no status, no recipe.
  const works = KINDS[kind].works !== undefined;
  const slots = s && !isStore(s) ? s : null;
  const close = (
    <button
      type="button"
      className="mod-mclose"
      data-control
      aria-label="Close"
      title="Close (E)"
      onClick={onClose}
    >
      {CLOSE_ICON}
    </button>
  );
  const desk = craft !== undefined;
  const yours = (
    <Yours
      inv={mine.inv}
      ui={ui}
      onSlot={onSlot}
      onDrag={onDrag}
      side={desk && <ToolSpot tools={mine.tools} />}
    />
  );
  return (
    <section
      ref={ref}
      className={desk ? "mod-desk mod-machine" : "mod-machine"}
      data-control
      data-view={listing ? "recipes" : "machine"}
      data-store={works ? undefined : ""}
      aria-label={`${name} panel`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {!listing && craft}
      {listing ? (
        <>
          <header className="mod-mhead">
            <button
              type="button"
              className="mod-mbtn mod-mback"
              data-control
              onClick={() => onList(false)}
            >
              <span aria-hidden="true">{"‹"}</span> Back
            </button>
            <h2 className="mod-mtitle">Pick recipe: {name}</h2>
            {close}
          </header>
          <RecipeRows kind={kind} current={slots?.r ?? null} onPick={onPick} />
          {desk && yours}
        </>
      ) : (
        <>
          <div className="mod-mbuilding">
            <header className="mod-mhead">
              <span className="mod-micon">
                <ItemIcon item={kind as ItemId} />
              </span>
              <h2 className="mod-mtitle">{name}</h2>
              {slots && (
                <span className="mod-status" data-st={slots.st} role="status">
                  <span aria-hidden="true">{statusMark(slots)}</span> {statusWords(slots)}
                </span>
              )}
              <span className="mod-mspace" />
              {works && (
                <button
                  type="button"
                  className="mod-mbtn"
                  data-control
                  onClick={() => onList(true)}
                >
                  Pick recipe
                </button>
              )}
              {close}
            </header>
            <div className="mod-mbody" data-scroll="y">
              {s ? (
                <>
                  {isStore(s) ? (
                    <StoreRow
                      machine={machine}
                      s={s}
                      mine={mine}
                      ui={ui}
                      onSlot={onSlot}
                      onDrag={onDrag}
                    />
                  ) : (
                    <MachineRow
                      machine={machine}
                      s={s}
                      mine={mine}
                      ui={ui}
                      onSlot={onSlot}
                      onDrag={onDrag}
                    />
                  )}
                  <p className="mod-mhint">
                    {kind === "mine" ? "Tap the ore to take it" : "Tap an item, then a slot"}
                  </p>
                </>
              ) : (
                <p className="mod-mhint">Opening…</p>
              )}
            </div>
          </div>
          {yours}
        </>
      )}
    </section>
  );
}
