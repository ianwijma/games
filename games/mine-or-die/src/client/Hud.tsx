"use client";
/**
 * The play screen's own pieces besides the world and the hotbar (spec 1B, "Screens and controls"):
 * the HUD with the menu button, the menu sheet (the end-day vote, reports, seed and, for the owner,
 * the world settings), the price slip, the turn and confirm buttons with the ore picker, and the
 * options menu of a building. Plain buttons, all `data-control`, in the dark skin of the inventory sheet.
 */
import type { PlayerId } from "@games/game";
import { SoundToggle, useFeedback, useTestTools, useWorldSave } from "@games/react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { AreaCache } from "../area/guest";
import type { ItemId } from "../items";
import { PIT_VALUES } from "../tuning";
import type { BuildingKind, PriceMode, State } from "../types";
import { type ReportsGame, ReportsSection } from "./dayend";
import { formatClock, formatMoney, groupDigits, quotaShare } from "./format";
import { useSheetGuard } from "./guard";
import { type JoinControls, JoinSection } from "./Join";
import { ITEM_NAMES } from "./slots";
import { ItemIcon } from "./Ui";

/** What the HUD shows, read from the snapshot. Whole numbers on the x100 scale (d148). */
export interface HudState {
  money: number;
  earned: number;
  quota: number;
  day: number;
  left: number;
  /** Players who voted to end the day early. */
  votes: number;
  /** Players the vote needs: those in the room now. */
  voters: number;
  /** You are one of them. */
  voted: boolean;
}

export function Hud({
  hud,
  menuOpen,
  onMenu,
}: {
  hud: HudState;
  menuOpen: boolean;
  onMenu(): void;
}) {
  const share = quotaShare(hud.earned, hud.quota);
  const hit = hud.earned >= hud.quota;
  return (
    <header className="mod-hud" data-control>
      <div className="mod-tile">
        <span className="mod-tile-label">Money</span>
        <span className="mod-tile-value">{formatMoney(hud.money)}</span>
      </div>
      <div className="mod-tile" data-hit={hit || undefined}>
        <span className="mod-tile-label">Quota</span>
        <span className="mod-tile-value">
          {groupDigits(hud.earned)} / {groupDigits(hud.quota)}
        </span>
        <span
          className="mod-quota"
          role="progressbar"
          aria-label="Quota"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
        >
          <i className="mod-quota-fill" style={{ width: `${share * 100}%` }} />
        </span>
      </div>
      <div className="mod-tile">
        <span className="mod-tile-label">Day {hud.day}</span>
        <span className="mod-tile-value">{formatClock(hud.left)}</span>
      </div>
      <button
        type="button"
        className="mod-menubtn"
        data-control
        data-open={menuOpen || undefined}
        aria-expanded={menuOpen}
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        onClick={onMenu}
      >
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false">
          <path
            d={menuOpen ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </header>
  );
}

/** The items the pit pays for, in the order of the price table. */
const PRICED = Object.keys(PIT_VALUES) as ItemId[];

/** How a price stands against the pit value: a direction, a whole percentage and words for a screen reader. */
export interface PriceChange {
  dir: "up" | "down" | "same";
  percent: number;
  text: string;
}

/** The change of `price` against the item's pit value, rounded to a whole percent; "same" when it rounds to none. */
export function priceChange(item: ItemId, price: number): PriceChange {
  const pit = (PIT_VALUES as Partial<Record<ItemId, number>>)[item] ?? 0;
  const percent = pit > 0 ? Math.round(((price - pit) * 100) / pit) : 0;
  if (percent === 0) return { dir: "same", percent: 0, text: "same as normal" };
  const dir = percent > 0 ? "up" : "down";
  return {
    dir,
    percent,
    text: `${Math.abs(percent)} percent ${dir === "up" ? "above" : "below"} normal`,
  };
}

/**
 * Item and name on the left, price on the right. Shared by the slip and the menu. In the random and
 * the demand mode each row also shows the change against the pit value: an arrow and a percentage, so
 * colour is never the only signal.
 */
export function PriceList({
  prices,
  mode = "fixed",
}: {
  prices: State["prices"];
  mode?: PriceMode;
}) {
  return (
    <ul className="mod-prices" data-mode={mode}>
      {PRICED.map((item) => {
        const price = prices[item] ?? 0;
        const change = mode === "fixed" ? null : priceChange(item, price);
        return (
          <li key={item} data-item={item}>
            <ItemIcon item={item} />
            <span className="mod-price-name">{ITEM_NAMES[item]}</span>
            {change && (
              <span
                className="mod-change"
                data-dir={change.dir}
                role="img"
                aria-label={change.text}
              >
                <span aria-hidden="true">
                  {change.dir === "up" ? "▲" : change.dir === "down" ? "▼" : "="}
                  {change.dir !== "same" && ` ${Math.abs(change.percent)}%`}
                </span>
              </span>
            )}
            <span className="mod-price">{formatMoney(price)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** How long after its last scroll event the slip counts as scrolled (a flick keeps on a moment). */
const SLIP_SCROLL_MS = 250;

/**
 * Today's prices, a slip over the world for a few seconds or until it is tapped (Defaults). While a
 * finger is on it or it scrolls (a short phone shows 3 of its 14 rows) `onHold(true)` says so, and
 * `onHold(false)` when it is let go; the board runs the time out only while it is not held.
 */
export function PriceSlip({
  prices,
  mode,
  onClose,
  onHold,
}: {
  prices: State["prices"];
  mode?: PriceMode;
  onClose(): void;
  onHold?(held: boolean): void;
}) {
  const touches = useRef(new Set<number>());
  const scrolling = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hold = useRef(onHold);
  hold.current = onHold;
  const held = useRef(false);
  const update = (): void => {
    const now = touches.current.size > 0 || scrolling.current;
    if (now === held.current) return;
    held.current = now;
    hold.current?.(now);
  };
  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current);
      // Gone while held (the menu opened over it): the board must not wait for a release.
      if (held.current) hold.current?.(false);
    },
    [],
  );
  const lift = (e: { pointerId: number }): void => {
    touches.current.delete(e.pointerId);
    update();
  };
  return (
    <button
      type="button"
      className="mod-slip"
      data-control
      onClick={onClose}
      onPointerDown={(e) => {
        touches.current.add(e.pointerId);
        update();
      }}
      onPointerUp={lift}
      onPointerCancel={lift}
      onPointerLeave={lift}
      onScroll={() => {
        scrolling.current = true;
        update();
        if (settle.current) clearTimeout(settle.current);
        settle.current = setTimeout(() => {
          settle.current = null;
          scrolling.current = false;
          update();
        }, SLIP_SCROLL_MS);
      }}
    >
      <span className="mod-slip-title">Today's prices</span>
      <PriceList prices={prices} {...(mode && { mode })} />
      <span className="mod-slip-hint">Tap to close</span>
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mod-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/**
 * "End day early (1/3)" once the quota is met: pressed while you have voted, tap again to take it
 * back. Before that it says why it cannot be used.
 */
export function EndDayVote({
  hud,
  onVote,
}: {
  hud: Pick<HudState, "earned" | "quota" | "votes" | "voters" | "voted">;
  onVote(on: boolean): void;
}) {
  if (hud.earned < hud.quota) {
    return (
      <button type="button" className="mod-menu-btn" data-control disabled>
        <span>End day early</span>
        <span>Meet the quota first</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className="mod-menu-btn"
      data-control
      aria-pressed={hud.voted}
      onClick={() => onVote(!hud.voted)}
    >
      <span>
        End day early ({hud.votes}/{hud.voters})
      </span>
      <span>{hud.voted ? "Voted" : "Vote"}</span>
    </button>
  );
}

/**
 * The menu sheet: the vote to end the day, the sound switch, "Waiting to join" (owner, while anyone
 * is pending), reports, the seed, and (owner) the world settings.
 */
export function Menu({
  game,
  hud,
  reports,
  cache,
  onOpenReport,
  colours,
  me,
  isOwner,
  joins,
  onVote,
  onWorldSettings,
  onPlayers,
  onClose,
}: {
  game: State;
  hud: HudState;
  /** The report ids and phase the list reads (the head's). */
  reports: ReportsGame;
  /** The page's area cache, where the reports land. */
  cache?: AreaCache | undefined;
  /** Sends `openReport`: a day's id, or null when the screen closed. */
  onOpenReport(id: number | null): void;
  colours(p: PlayerId): string;
  me?: PlayerId | null;
  isOwner: boolean;
  /** The owner's let-in control; the section shows while someone waits. Absent: none. */
  joins?: JoinControls | undefined;
  onVote(on: boolean): void;
  onWorldSettings(): void;
  /** Opens the players sheet (owner). Absent: no button. */
  onPlayers?: (() => void) | undefined;
  onClose(): void;
}) {
  const ref = useRef<HTMLElement>(null);
  useSheetGuard(ref);
  // Null unless this is a test build: the "Cheats" row exists only then (d203).
  const tools = useTestTools();
  // The owner's world api (2B): null for a guest, local play and a game without saves.
  const world = useWorldSave();
  const feedback = useFeedback();
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <section ref={ref} className="mod-menu" data-control aria-label="Menu">
      <div className="mod-menu-scroll" data-scroll="y">
        <Section title="Day">
          <EndDayVote hud={hud} onVote={onVote} />
        </Section>
        <Section title="Sound">
          <div className="mod-menu-sound">
            <SoundToggle />
          </div>
        </Section>
        {isOwner && joins && joins.joiners.length > 0 && (
          // The shell's own banner steps aside while this is on screen (`mine-or-die.css`).
          <div className="mod-menu-joins">
            <JoinSection game={game} controls={joins} />
          </div>
        )}
        <Section title="Reports">
          <ReportsSection
            game={reports}
            cache={cache}
            colours={colours}
            me={me}
            onOpen={onOpenReport}
          />
        </Section>
        {feedback && (
          <Section title="Feedback">
            <button type="button" className="mod-menu-btn" data-control onClick={feedback.open}>
              <span>Report a bug or an idea</span>
              <span aria-hidden="true">{"▸"}</span>
            </button>
          </Section>
        )}
        <Section title="World seed">
          <p className="mod-seed">{game.seed}</p>
        </Section>
        {isOwner && (
          <Section title="World">
            {onPlayers && (
              <button type="button" className="mod-menu-btn" data-control onClick={onPlayers}>
                <span>Players</span>
                <span aria-hidden="true">{"▸"}</span>
              </button>
            )}
            <button type="button" className="mod-menu-btn" data-control onClick={onWorldSettings}>
              <span>World settings</span>
              <span aria-hidden="true">{"▸"}</span>
            </button>
            {world && (
              // Captures, writes, then leaves; the shell shows "Saving…" and the save error.
              <button
                type="button"
                className="mod-menu-btn"
                data-control
                onClick={() => {
                  onClose();
                  void world.saveAndLeave().catch(() => {});
                }}
              >
                <span>Save and leave</span>
              </button>
            )}
          </Section>
        )}
        {tools && (
          <button
            type="button"
            className="mod-menu-row"
            data-control
            onClick={() => {
              onClose();
              tools.open();
            }}
          >
            {tools.label}
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * The confirm button's words: "Place belt", "Place 4 belts", and with belts of the line turned,
 * "Place 3 belts, turn 2". Only turning (`count` 0): "Turn belt" or "Turn 2 belts".
 */
export function confirmLabel(what: string, count: number, turns: number): string {
  const placed = count > 1 ? `Place ${count} ${what}s` : `Place ${what}`;
  if (turns === 0) return placed;
  if (count === 0) return turns > 1 ? `Turn ${turns} ${what}s` : `Turn ${what}`;
  return `${placed}, turn ${turns}`;
}

/**
 * A building's name in the confirm button: the kind as it is ("belt", "smelter"), but a crafter by
 * the name it has everywhere else ("Crafter II", not "crafter-2").
 */
export const buildName = (kind: BuildingKind): string =>
  kind.startsWith("crafter-") ? ITEM_NAMES[kind as ItemId] : kind;

/** Turn and confirm for the building held (d138). The turn button turns a single ghost only. */
export function BuildBar({
  kind,
  count,
  turns = 0,
  canTurn,
  canConfirm,
  pending,
  ores,
  ore,
  onOre,
  onTurn,
  onConfirm,
}: {
  kind: BuildingKind;
  /** Buildings the confirm will place: 1, or the length of a line. */
  count: number;
  /** Belts of the line that turn a belt already there: "Place 3 belts, turn 2" (d219). */
  turns?: number;
  canTurn: boolean;
  canConfirm: boolean;
  /** Buildings of a line sent and not yet accepted (0: nothing is being laid). */
  pending: number;
  /** A mine over several ore kinds: the kinds and how many tiles hold each, and the one chosen. */
  ores?: readonly { item: ItemId; n: number }[];
  ore?: ItemId | null;
  onOre?(ore: ItemId): void;
  onTurn(): void;
  onConfirm(): void;
}) {
  const what = buildName(kind);
  const busy = pending > 0;
  return (
    <>
      {ores && ores.length > 1 && (
        <fieldset className="mod-ores" data-control aria-label="Ore to mine">
          {ores.map((o) => (
            <button
              key={o.item}
              type="button"
              className="mod-ore"
              data-control
              aria-pressed={o.item === ore}
              onClick={() => onOre?.(o.item)}
            >
              <ItemIcon item={o.item} />
              <span className="mod-ore-name">{ITEM_NAMES[o.item]}</span>
              <span className="mod-ore-n">{o.n}</span>
            </button>
          ))}
        </fieldset>
      )}
      <div className="mod-buildbar" data-control data-pending={pending}>
        <button
          type="button"
          className="mod-turn"
          data-control
          disabled={!canTurn || busy}
          aria-label={`Turn the ${what} (R)`}
          title="Turn (R)"
          onClick={onTurn}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
            <path
              d="M19 8a8 8 0 1 0 1 6M19 3v5h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Turn</span>
        </button>
        <button
          type="button"
          className="mod-confirm"
          data-control
          // A red ghost mutes the button but still answers a tap, with the reason.
          data-muted={!canConfirm || undefined}
          aria-disabled={!canConfirm}
          disabled={busy}
          onClick={onConfirm}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{busy ? "Placing..." : confirmLabel(what, count, turns)}</span>
        </button>
      </div>
    </>
  );
}

/** The point held: where the options menu opens (px from the board's top left). */
export interface OptionsAnchor {
  x: number;
  y: number;
}

/**
 * The small menu of a building held (or right-clicked): "Grab all items" for every kind that holds
 * items, "Mine: Iron ore" for a mine (opens the other kinds under it), and "Remove". It opens near the
 * building and closes on a tap outside it or Escape. Remove takes the building with everything in it.
 * The styles keep it whole between the HUD row and the hotbar (`.mod-opts-area`), also when the
 * phone is turned or the ore list opens while it is up: no size is measured here.
 */
export function OptionsMenu({
  kind,
  at,
  canGrab,
  ore,
  onRemove,
  onGrab,
  onOre,
  onClose,
}: {
  kind: BuildingKind;
  at: OptionsAnchor;
  canGrab: boolean;
  /** A mine: the ore it takes and the kinds under it now. */
  ore?: { current: ItemId; options: readonly { item: ItemId; n: number }[] };
  onRemove(): void;
  onGrab(): void;
  onOre(ore: ItemId): void;
  onClose(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState(false);
  useSheetGuard(ref);
  // The hold that opened this menu ends in a `click` over the scrim (or a button), which closed the
  // menu at once or pressed a button. Only a press that started here, after the menu opened, counts;
  // a click with no pointer behind it (`detail` 0: the keyboard, assistive tech) always counts.
  const pressed = useRef(false);
  const press = (): void => {
    pressed.current = true;
  };
  const only =
    (act: () => void) =>
    (e: { detail: number }): void => {
      const mine = pressed.current || e.detail === 0;
      pressed.current = false;
      if (mine) act();
    };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const place = { "--opts-x": `${at.x}px`, "--opts-y": `${at.y}px` } as CSSProperties;
  const several = (ore?.options.length ?? 0) > 1;
  return (
    <div className="mod-opts-area" style={place}>
      <button
        type="button"
        className="mod-opts-scrim"
        data-control
        tabIndex={-1}
        aria-label="Close"
        onPointerDown={press}
        onClick={only(onClose)}
      />
      <div
        ref={ref}
        className="mod-opts"
        data-control
        onPointerDownCapture={press}
        role="menu"
        aria-label={`${kind} options`}
      >
        {canGrab && (
          <button
            type="button"
            role="menuitem"
            className="mod-opts-btn"
            data-control
            onClick={only(onGrab)}
          >
            Grab all items
          </button>
        )}
        {ore && (
          <button
            type="button"
            role="menuitem"
            className="mod-opts-btn"
            data-control
            disabled={!several}
            aria-expanded={several ? picking : undefined}
            onClick={only(() => setPicking((p) => !p))}
          >
            <span>Mine: {ITEM_NAMES[ore.current]}</span>
            {several && <span aria-hidden="true">{picking ? "▾" : "▸"}</span>}
          </button>
        )}
        {ore && picking && (
          <fieldset className="mod-opts-ores" aria-label="Ore to mine">
            {ore.options.map((o) => (
              <button
                key={o.item}
                type="button"
                className="mod-opts-ore"
                data-control
                aria-pressed={o.item === ore.current}
                onClick={only(() => onOre(o.item))}
              >
                <ItemIcon item={o.item} />
                <span className="mod-ore-name">{ITEM_NAMES[o.item]}</span>
                <span className="mod-ore-n">{o.n}</span>
              </button>
            ))}
          </fieldset>
        )}
        <button
          type="button"
          role="menuitem"
          className="mod-opts-btn"
          data-danger
          data-control
          onClick={only(onRemove)}
        >
          Remove
        </button>
      </div>
    </div>
  );
}
