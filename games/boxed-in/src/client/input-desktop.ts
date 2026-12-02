/**
 * Keyboard and mouse (plan C3). WASD or the arrows move, the mouse aims, the left button fires while
 * held, everything else comes from the table in bindings.ts. Mouse pointers only: touch pointers
 * belong to input-touch.ts, so a laptop with a touch screen works with both.
 */
import { COMMANDS, type CommandId, commandForKey, MOVE_KEYS } from "./bindings";

/** What both input modules drive. The Board implements it. */
export interface InputHost {
  /** False while gameplay input is off (overlay, spectating, knocked out, round over). */
  enabled(): boolean;
  /** Move vector, each -1..1, length at most 1. */
  move(x: number, y: number): void;
  /** Mouse aim: the pointer's position in client pixels. */
  aimPointer(clientX: number, clientY: number): void;
  /** Stick aim: an angle in radians. `assist` turns light aim assist on. */
  aimAngle(angle: number, assist: boolean): void;
  fire(on: boolean): void;
  command(id: CommandId): void;
  /** A tap without a drag (touch), or any mouse press while input is off (spectating). */
  tap(clientX: number, clientY: number, kind: "touch" | "mouse"): void;
  /**
   * A left click while input is on. True when it landed on a card in reach and was used to look at
   * or take it (so it does not fire); false otherwise (it fires and the host drops any selection).
   */
  cardClick?(clientX: number, clientY: number): boolean;
}

export interface InputModule {
  /** Forget every held key, button and finger. Does not tell the host. */
  reset(): void;
  destroy(): void;
}

const CODE_TO_COMMAND_IGNORE = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** The command the table puts on the right mouse button. */
const RIGHT_CLICK: CommandId | null =
  (Object.entries(COMMANDS).find(([, b]) => b.mouse === "right")?.[0] as CommandId | undefined) ??
  null;

/** The move vector for a set of held key codes: diagonals are normalised. */
export function moveVector(held: ReadonlySet<string>): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const [code, dx, dy] of MOVE_KEYS) {
    if (!held.has(code)) continue;
    x += dx;
    y += dy;
  }
  x = Math.max(-1, Math.min(1, x));
  y = Math.max(-1, Math.min(1, y));
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

export function createDesktopInput(layer: HTMLElement, host: InputHost): InputModule {
  const held = new Set<string>();
  let firing = false;

  function pushMove(): void {
    const v = moveVector(held);
    host.move(v.x, v.y);
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && CODE_TO_COMMAND_IGNORE.has(t.tagName)) return;
    if (MOVE_KEYS.some(([c]) => c === e.code)) {
      e.preventDefault();
      if (!held.has(e.code)) {
        held.add(e.code);
        pushMove();
      }
      return;
    }
    const id = commandForKey(e.code);
    if (!id) return;
    // Keys on a focused button would also click it; the game owns these keys.
    e.preventDefault();
    if (!e.repeat) host.command(id);
  }

  function onKeyUp(e: KeyboardEvent): void {
    if (held.delete(e.code)) pushMove();
  }

  function onPointerMove(e: PointerEvent): void {
    if (e.pointerType !== "mouse") return;
    host.aimPointer(e.clientX, e.clientY);
  }

  function onPointerDown(e: PointerEvent): void {
    if (e.pointerType !== "mouse") return;
    host.aimPointer(e.clientX, e.clientY);
    if (!host.enabled()) {
      host.tap(e.clientX, e.clientY, "mouse");
      return;
    }
    if (e.button === 0) {
      if (host.cardClick?.(e.clientX, e.clientY)) return;
      firing = true;
      layer.setPointerCapture?.(e.pointerId);
      host.fire(true);
    } else if (e.button === 2 && RIGHT_CLICK) {
      host.command(RIGHT_CLICK);
    }
  }

  function onPointerUp(e: PointerEvent): void {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if (firing) {
      firing = false;
      host.fire(false);
    }
  }

  function onPointerCancel(e: PointerEvent): void {
    if (e.pointerType !== "mouse") return;
    if (firing) {
      firing = false;
      host.fire(false);
    }
  }

  function onContextMenu(e: Event): void {
    e.preventDefault();
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  layer.addEventListener("pointermove", onPointerMove);
  layer.addEventListener("pointerdown", onPointerDown);
  layer.addEventListener("pointerup", onPointerUp);
  layer.addEventListener("pointercancel", onPointerCancel);
  layer.addEventListener("contextmenu", onContextMenu);

  return {
    reset() {
      held.clear();
      firing = false;
    },
    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      layer.removeEventListener("pointermove", onPointerMove);
      layer.removeEventListener("pointerdown", onPointerDown);
      layer.removeEventListener("pointerup", onPointerUp);
      layer.removeEventListener("pointercancel", onPointerCancel);
      layer.removeEventListener("contextmenu", onContextMenu);
    },
  };
}
