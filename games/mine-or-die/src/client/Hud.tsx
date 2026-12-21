"use client";
/**
 * The play screen's own pieces besides the world and the hotbar (spec 1B, "Screens and controls"):
 * the HUD with the menu button, the menu sheet, the price slip, the turn and confirm buttons and the
 * remove confirm. Plain buttons, all `data-control`, in the dark skin of the inventory sheet.
 */
import type { PlayerId } from "@games/game";
import { type ReactNode, useEffect, useRef } from "react";
import type { ItemId } from "../items";
import { PIT_VALUES, TUNING } from "../tuning";
import type { State } from "../types";
import { ReportsSection, type ReportsSectionProps } from "./dayend";
import { formatClock, formatMoney, groupDigits, quotaShare } from "./format";
import { useSheetGuard } from "./guard";
import { ITEM_NAMES } from "./slots";
import { ItemIcon } from "./Ui";

/** What the HUD shows, read from the snapshot. Whole numbers on the x100 scale (d148). */
export interface HudState {
  money: number;
  earned: number;
  quota: number;
  day: number;
  left: number;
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

/** Item and name on the left, price on the right. Shared by the slip and the menu. */
export function PriceList({ prices }: { prices: State["prices"] }) {
  return (
    <ul className="mod-prices">
      {PRICED.map((item) => (
        <li key={item}>
          <ItemIcon item={item} />
          <span className="mod-price-name">{ITEM_NAMES[item]}</span>
          <span className="mod-price">{formatMoney(prices[item] ?? 0)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Today's prices, a slip over the world for a few seconds or until it is tapped (Defaults). */
export function PriceSlip({ prices, onClose }: { prices: State["prices"]; onClose(): void }) {
  return (
    <button type="button" className="mod-slip" data-control onClick={onClose}>
      <span className="mod-slip-title">Today's prices</span>
      <PriceList prices={prices} />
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

/** The menu sheet: the price list, the reports, the seed, and the owner's day length. */
export function Menu({
  game,
  kept,
  colours,
  me,
  isOwner,
  onDayLength,
  onClose,
}: {
  game: State;
  kept: ReportsSectionProps["kept"];
  colours(p: PlayerId): string;
  me?: PlayerId | null;
  isOwner: boolean;
  onDayLength(minutes: number): void;
  onClose(): void;
}) {
  const ref = useRef<HTMLElement>(null);
  useSheetGuard(ref);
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
        <Section title="Prices">
          <PriceList prices={game.prices} />
        </Section>
        <Section title="Reports">
          <ReportsSection game={game} kept={kept} colours={colours} me={me} />
        </Section>
        <Section title="World seed">
          <p className="mod-seed">{game.seed}</p>
        </Section>
        <Section title="Day length">
          {isOwner ? (
            <>
              <fieldset className="mod-chips-row" aria-label="Day length">
                {TUNING.dayMinutesChoices.map((m) => (
                  <button
                    type="button"
                    key={m}
                    className="mod-choice"
                    data-control
                    aria-pressed={game.nextDayMinutes === m}
                    onClick={() => onDayLength(m)}
                  >
                    {m} min
                  </button>
                ))}
              </fieldset>
              <p className="mod-caption">Applies from next day</p>
            </>
          ) : (
            <p className="mod-caption">
              {game.nextDayMinutes} minutes. Only the owner changes it, from the next day.
            </p>
          )}
        </Section>
      </div>
    </section>
  );
}

/** Turn and confirm for the building held (d138). The turn button turns a single ghost only. */
export function BuildBar({
  kind,
  count,
  canTurn,
  canConfirm,
  pending,
  onTurn,
  onConfirm,
}: {
  kind: "belt" | "mine";
  /** Buildings the confirm will place: 1, or the length of a line. */
  count: number;
  canTurn: boolean;
  canConfirm: boolean;
  /** Buildings of a line sent and not yet accepted (0: nothing is being laid). */
  pending: number;
  onTurn(): void;
  onConfirm(): void;
}) {
  const what = kind === "belt" ? "belt" : "mine";
  const busy = pending > 0;
  return (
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
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false">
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
        {busy ? "Placing..." : count > 1 ? `Place ${count} ${what}s` : `Place ${what}`}
      </button>
    </div>
  );
}

/** Asks before a building is removed; warns when what its belt holds will not fit. */
export function RemoveConfirm({
  kind,
  lost,
  onCancel,
  onConfirm,
}: {
  kind: "belt" | "mine";
  /** True when the items on the belt will not all fit in the inventory. */
  lost: boolean;
  onCancel(): void;
  onConfirm(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useSheetGuard(ref);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div ref={ref} className="mod-remove" data-control role="alertdialog" aria-label="Remove">
      <p className="mod-remove-title">Remove this {kind}?</p>
      {lost && (
        <p className="mod-remove-warn">
          Your inventory is full: some of what it carries will be lost.
        </p>
      )}
      <div className="mod-remove-row">
        <button type="button" className="mod-cancelbtn" data-control onClick={onCancel}>
          Keep
        </button>
        <button type="button" className="mod-confirm" data-control onClick={onConfirm}>
          Remove
        </button>
      </div>
    </div>
  );
}
