"use client";
/**
 * Who plays which character, in the lobby of a room that continues a saved world (2B, d123): the
 * slot on each of the shell's seat cards, and the list of characters nobody plays. The owner picks
 * (`Config.picks`; a seat without a pick gets a new character); everyone else reads it. The device
 * that played a character last is only a hint.
 */
import type { LobbySeat, LobbySlotProps } from "@games/react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { suggestFor } from "../characters";
import type { Character, Config, Pick, SavedLobby } from "../types";
import { countText, itemCount } from "./Join";

type Picks = NonNullable<Config["picks"]>;

/** The picks of the seats that are in the lobby: a player who left holds no character. */
export function presentPicks(picks: Config["picks"], seats: readonly LobbySeat[]): Picks {
  const out: Picks = {};
  for (const seat of seats) {
    const pick = picks?.[seat.id];
    if (pick) out[seat.id] = pick;
  }
  return out;
}

/**
 * What the owner's own seat starts on (d331): the character this device played last, or the only
 * one there is. Null once the seat has a pick ("New character" included), or when there is no
 * good guess. Guests are only hinted.
 */
export function ownerDefault(
  seats: readonly LobbySeat[],
  saved: readonly Character[],
  picks: Picks,
): { seat: string; pick: Pick } | null {
  const seat = seats.find((s) => s.isOwner);
  if (!seat || picks[seat.id]) return null;
  const c = suggestFor(saved, seat.device) ?? (saved.length === 1 ? (saved[0]?.id ?? null) : null);
  if (c === null || Object.values(presentPicks(picks, seats)).some((p) => p.c === c)) return null;
  return { seat: seat.id, pick: { c, device: seat.device ?? "" } };
}

/** What the guests see of the picked characters (`Config.played`): their save is not theirs. */
export function playedOf(picks: Picks, saved: readonly Character[]): NonNullable<Config["played"]> {
  const out: NonNullable<Config["played"]> = {};
  for (const { c } of Object.values(picks)) {
    const found = saved.find((s) => s.id === c);
    if (found) out[found.id] = { name: found.name, items: itemCount(found) };
  }
  return out;
}

/** The character a seat without a pick is offered: this device's last one, when nobody has it. */
function suggestion(seat: LobbySeat, saved: readonly Character[], picks: Picks): Character | null {
  if (picks[seat.id]) return null;
  const id = suggestFor(saved, seat.device);
  if (id === null || Object.values(picks).some((p) => p.c === id)) return null;
  return saved.find((c) => c.id === id) ?? null;
}

const savedCharacters = (saved: unknown): readonly Character[] =>
  (saved as SavedLobby | undefined)?.characters ?? [];

/** A seat card's name and second line. */
function Face({ name, sub }: { name: string; sub: string }) {
  return (
    <span className="mod-pick-text">
      <span className="mod-pick-name">{name}</span>
      <span className="mod-pick-sub">{sub}</span>
    </span>
  );
}

/** "New character", on one line in a full lobby. */
function NewFace() {
  return (
    <span className="mod-pick-text">
      <span className="mod-pick-name">New</span> <span className="mod-pick-more">character</span>
    </span>
  );
}

export function LobbySeatSlot({
  seat,
  seats,
  config,
  onChange,
  disabled,
  saved,
}: LobbySlotProps<Config> & { seat: LobbySeat }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picks = presentPicks(config.picks, seats);
  const current = picks[seat.id]?.c ?? null;

  if (disabled) {
    // Only what the owner published: nothing in a new world's lobby.
    if (!config.played) return null;
    const played = current === null ? undefined : config.played[current];
    return (
      // Not "fixed" or "static": the site's Tailwind would position it.
      <div className={`mod-pick readonly${played ? "" : " new"}`}>
        {played ? <Face name={played.name} sub={countText(played.items)} /> : <NewFace />}
      </div>
    );
  }

  const characters = savedCharacters(saved);
  if (characters.length === 0) return null;
  const mine = characters.find((c) => c.id === current);
  const hinted = suggestion(seat, characters, picks);

  // The owner's "New character" is kept as a pick too, so no default or hint comes back over it.
  // The guests' copy goes in the same write as the pick.
  const set = (character: string | null): void => {
    const next = { ...picks, [seat.id]: { c: character, device: seat.device ?? "" } };
    onChange({ ...config, picks: next, played: playedOf(next, characters) });
  };
  const close = (): void => setOpen(false);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`mod-pick${mine ? "" : hinted ? " hint" : " new"}`}
        data-control
        aria-haspopup={hinted ? undefined : "dialog"}
        aria-label={
          hinted
            ? `${hinted.name}? Confirm for ${seat.name}`
            : `${mine ? `${mine.name}, ${countText(itemCount(mine))}` : "New character"}, change for ${seat.name}`
        }
        onClick={() => (hinted ? set(hinted.id) : setOpen(true))}
      >
        {hinted ? (
          <Face name={`${hinted.name}?`} sub="Confirm" />
        ) : mine ? (
          <Face name={mine.name} sub={countText(itemCount(mine))} />
        ) : (
          <>
            <NewFace />
            <span aria-hidden="true">▾</span>
          </>
        )}
      </button>
      {open && (
        <Picker
          anchor={trigger.current}
          seat={seat}
          seats={seats}
          characters={characters}
          picks={picks}
          onPick={(c) => {
            set(c);
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}

/** A phone, upright or on its side: the picker is a sheet at the bottom. Elsewhere a popover. */
const SHEET = "(max-width: 559px), (max-height: 520px)";

/** Space between the popover and its card, and between it and the screen's edge. */
const GAP = 6;
const EDGE = 8;

/**
 * Where the popover goes so the seat's name stays visible: below the card, else beside it, else
 * above it, else along the bottom of the window, scrolling there. Always wholly on screen.
 */
export function placePopover(
  card: { left: number; right: number; top: number; bottom: number },
  size: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number; maxHeight?: number } {
  const { width: w, height: h } = size;
  const within = (value: number, room: number) => Math.max(EDGE, Math.min(value, room - EDGE));
  const centred = within((card.left + card.right - w) / 2, view.width - w);
  const onScreen = (start: number, length: number, room: number) =>
    start >= EDGE && start + length <= room - EDGE;
  const below = card.bottom + GAP;
  if (onScreen(below, h, view.height)) return { left: centred, top: below };
  const beside = [card.right + GAP, card.left - GAP - w].find((x) => onScreen(x, w, view.width));
  if (beside !== undefined && h <= view.height - 2 * EDGE) {
    return { left: beside, top: within(card.top, view.height - h) };
  }
  const above = card.top - GAP - h;
  if (onScreen(above, h, view.height)) return { left: centred, top: above };
  return {
    left: centred,
    top: Math.max(EDGE, view.height - EDGE - h),
    maxHeight: view.height - 2 * EDGE,
  };
}

function Picker({
  anchor,
  seat,
  seats,
  characters,
  picks,
  onPick,
  onClose,
}: {
  anchor: HTMLElement | null;
  seat: LobbySeat;
  seats: readonly LobbySeat[];
  characters: readonly Character[];
  picks: Picks;
  onPick(character: string | null): void;
  onClose(): void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    // A modal dialog keeps the focus inside and the page behind it still.
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
    const place = () => {
      el.style.left = el.style.top = el.style.maxHeight = "";
      if (!anchor || window.matchMedia?.(SHEET).matches) return;
      const at = placePopover(
        (anchor.closest(".seat-card") ?? anchor).getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      el.style.left = `${at.left}px`;
      el.style.top = `${at.top}px`;
      if (at.maxHeight !== undefined) el.style.maxHeight = `${at.maxHeight}px`;
    };
    place();
    el.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      // The page behind a modal dialog takes no focus: close it first, then go back.
      if (typeof el.close === "function") el.close();
      anchor?.focus();
    };
  }, [anchor]);

  const playedBy = (c: string) => seats.find((s) => s.id !== seat.id && picks[s.id]?.c === c)?.name;
  const suggestedFor = (c: string) =>
    seats.find((s) => suggestion(s, characters, picks)?.id === c)?.name;
  const current = picks[seat.id]?.c ?? null;
  // Free ones first, the ones somebody plays at the end.
  const sorted = [...characters].sort(
    (a, b) => Number(playedBy(a.id) !== undefined) - Number(playedBy(b.id) !== undefined),
  );
  const option = (id: string | null, name: string, sub: string, taken: boolean) => (
    <li key={id ?? ""}>
      <button
        type="button"
        className="mod-picker-option"
        data-control
        aria-pressed={current === id}
        disabled={taken}
        onClick={() => onPick(id)}
      >
        <span className="mod-pick-name">
          {current === id && <span aria-hidden="true">✓ </span>}
          {name}
        </span>
        <span className="mod-pick-sub">{sub}</span>
      </button>
    </li>
  );

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click is on the backdrop; Escape is handled
    <dialog
      ref={dialog}
      className="mod-picker"
      aria-labelledby={title}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="mod-picker-card">
        <h2 id={title}>{seat.name} plays</h2>
        <ul className="mod-picker-list">
          {option(null, "New character", "Starts empty", false)}
          {sorted.map((c) => {
            const by = playedBy(c.id);
            const hint = suggestedFor(c.id);
            const sub = by
              ? `played by ${by}`
              : `${countText(itemCount(c))} · ${hint ? `suggested for ${hint}` : "free"}`;
            return option(c.id, c.name, current === c.id ? countText(itemCount(c)) : sub, !!by);
          })}
        </ul>
      </div>
    </dialog>
  );
}

/** The players panel's line: the saved characters no seat has picked. The owner's page only. */
export function LobbyUnplayed({ seats, config, disabled, saved }: LobbySlotProps<Config>) {
  if (disabled) return null;
  const picks = Object.values(presentPicks(config.picks, seats));
  const free = savedCharacters(saved).filter((c) => !picks.some((p) => p.c === c.id));
  if (free.length === 0) return null;
  return <p className="mod-unplayed">Not played by anyone: {free.map((c) => c.name).join(", ")}</p>;
}
