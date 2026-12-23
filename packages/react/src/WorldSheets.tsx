"use client";
import { useState, useSyncExternalStore } from "react";
import { type OwnerTheme, ownerThemeStyle } from "./owner";
import { Button } from "./ui";
import type { WorldController, WorldState } from "./world-controller";
import {
  FENCED_LEAVE_CLOSES,
  FENCED_MESSAGE,
  FENCED_STOPPED,
  SAVE_ERROR_HELP,
  SAVE_ERROR_TITLE,
  SAVING_TEXT,
} from "./worlds";

const noop = () => () => {};
const idle: WorldState = {
  writing: false,
  waiting: null,
  leaveNow: false,
  error: null,
  fenced: false,
  savedAt: null,
  notice: null,
};

/** The world's state as React state (a world-less page reads an idle one). */
export function useWorldState(controller: WorldController | null): WorldState {
  return useSyncExternalStore(
    controller ? controller.subscribe : noop,
    controller ? controller.getState : () => idle,
    () => idle,
  );
}

/** The error sheet's pieces, apart from the screen so a test can read them. */
export function SaveSheet({
  error,
  controller,
  theme,
}: {
  error: NonNullable<WorldState["error"]>;
  controller: WorldController;
  theme?: OwnerTheme | undefined;
}) {
  const [exported, setExported] = useState<"idle" | "done" | "failed">("idle");
  const [busy, setBusy] = useState(false);
  const once = (fn: () => Promise<unknown>) => {
    // Two taps on one choice: the first runs; the sheet is gone until it settles.
    if (busy) return;
    setBusy(true);
    void fn().finally(() => setBusy(false));
  };
  return (
    <div className="owner-slip save-slip" style={ownerThemeStyle(theme)}>
      <div className="slip-card" role="alertdialog" aria-labelledby="save-error-title">
        <h1 id="save-error-title">{SAVE_ERROR_TITLE}</h1>
        <p className="muted">{SAVE_ERROR_HELP}</p>
        <Button variant="primary" disabled={busy} onClick={() => once(() => controller.retry())}>
          Retry
        </Button>
        {error.canExport && (
          <Button
            disabled={busy}
            onClick={() =>
              once(async () => setExported((await controller.exportBackup()) ? "done" : "failed"))
            }
          >
            Export backup
          </Button>
        )}
        {exported === "done" && <p className="muted">The backup file was saved.</p>}
        {exported === "failed" && (
          <p className="muted" role="alert">
            The backup could not be made.
          </p>
        )}
        {error.canDiscard ? (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => once(() => controller.leaveWithoutSaving())}
          >
            Leave without saving
          </Button>
        ) : (
          error.phase === "move" && (
            <Button variant="danger" disabled={busy} onClick={() => controller.cancelFinalize()}>
              Stay here
            </Button>
          )
        )}
      </div>
    </div>
  );
}

/**
 * What the owner's page shows about saving, over the table: "Saving…" while Leave, Back to lobby or
 * the move waits for the write, the save error sheet (d152), and the fenced notice. Nothing here can
 * be selected, and nothing scrolls the page.
 */
export function WorldSlips({
  controller,
  theme,
}: {
  controller: WorldController;
  theme?: OwnerTheme | undefined;
}) {
  const state = useWorldState(controller);
  if (state.error) return <SaveSheet error={state.error} controller={controller} theme={theme} />;
  if (state.waiting) {
    return (
      <div className="owner-slip save-slip" style={ownerThemeStyle(theme)}>
        <div className="slip-card" role="status" aria-live="polite">
          <h1>{SAVING_TEXT}</h1>
          {/* A slow save: after a few seconds the owner may go without it (the save goes on). */}
          {state.leaveNow && (
            <Button variant="danger" onClick={() => void controller.leaveWithoutSaving()}>
              Leave without saving
            </Button>
          )}
        </div>
      </div>
    );
  }
  if (state.fenced) return <FencedBar controller={controller} theme={theme} />;
  if (state.notice) {
    return (
      <div className="save-bar" style={ownerThemeStyle(theme)} role="status">
        <span className="grow">{state.notice}</span>
        <Button size="small" onClick={() => controller.dismissNotice()}>
          OK
        </Button>
      </div>
    );
  }
  return null;
}

const reloadPage = () => window.location.reload();

/**
 * "This world is now saved in another tab. This tab no longer saves." The world is stopped here
 * (the other tab owns it now). Reload first: if the other tab has closed, a reload takes the world
 * back. Export backup, and Leave as the second choice; while this tab still hosts, a line says
 * that leaving closes the room for everyone.
 */
export function FencedBar({
  controller,
  theme,
  onReload = reloadPage,
}: {
  controller: WorldController;
  theme?: OwnerTheme | undefined;
  onReload?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const hosting = controller.hosting?.() === true;
  return (
    <div className="save-bar" style={ownerThemeStyle(theme)} role="alert">
      <span className="grow">
        {FENCED_MESSAGE} {FENCED_STOPPED}
        {hosting && <> {FENCED_LEAVE_CLOSES}</>}
      </span>
      {failed && <span className="muted">The backup could not be made.</span>}
      <Button size="small" variant="primary" onClick={onReload}>
        Reload
      </Button>
      <Button
        size="small"
        onClick={() => {
          void controller.exportBackup().then((ok) => setFailed(!ok));
        }}
      >
        Export backup
      </Button>
      <Button size="small" variant="danger" onClick={() => void controller.leaveWithoutSaving()}>
        Leave
      </Button>
    </div>
  );
}
