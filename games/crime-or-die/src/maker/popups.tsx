/** Small menus and pop-ups. The browser closes them on Escape, and the menus on a click outside. */
import { type ReactNode, type SyntheticEvent, useEffect, useId, useRef, useState } from "react";
import { tidyName } from "./shelf";

export interface Item {
  label: string;
  note?: string;
  disabled?: boolean;
  onPick: () => void;
}

const MENU_WIDTH = 270;

export function Menu({
  label,
  items,
  className,
  children,
}: {
  label?: string;
  items: Item[];
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Under its button, and always inside the screen. */
  const place = () => {
    const box = button.current?.getBoundingClientRect();
    if (!box || !list.current) return;
    const left = Math.min(box.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8);
    list.current.style.left = `${Math.max(8, left)}px`;
    list.current.style.top = `${box.bottom + 6}px`;
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={label}
        title={label}
        popoverTarget={id}
      >
        {children}
      </button>
      <div ref={list} id={id} popover="auto" className="cod-menu" onBeforeToggle={place}>
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={item.disabled}
            onClick={() => {
              list.current?.hidePopover();
              item.onPick();
            }}
          >
            {item.label}
            {item.note && <span className="cod-note">{item.note}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

function Popup({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="cod-popup" aria-labelledby={id} onClose={onClose}>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}

/** Asks for a name. `check` says what is wrong with it, or what the button should say. */
export function NamePopup({
  title,
  start,
  check,
  onDone,
  onClose,
}: {
  title: string;
  start: string;
  check: (name: string) => { problem?: string; button: string };
  onDone: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(start);
  const id = useId();
  const clean = tidyName(name);
  const { problem, button } = check(clean);
  const done = (e: SyntheticEvent) => {
    e.preventDefault();
    if (clean === "" || problem) return;
    onDone(clean);
    onClose();
  };
  return (
    <Popup title={title} onClose={onClose}>
      <form onSubmit={done}>
        <label htmlFor={id}>Name</label>
        <input
          id={id}
          type="text"
          value={name}
          maxLength={40}
          autoComplete="off"
          aria-describedby={`${id}-problem`}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        <p id={`${id}-problem`} className="cod-problem" role="status">
          {problem}
        </p>
        <div className="cod-choices">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="cod-main"
            disabled={clean === "" || problem !== undefined}
          >
            {button}
          </button>
        </div>
      </form>
    </Popup>
  );
}

export function SurePopup({
  title,
  text,
  button,
  onDone,
  onClose,
}: {
  title: string;
  text: string;
  button: string;
  onDone: () => void;
  onClose: () => void;
}) {
  return (
    <Popup title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="cod-choices">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="cod-main"
          onClick={() => {
            onDone();
            onClose();
          }}
        >
          {button}
        </button>
      </div>
    </Popup>
  );
}
