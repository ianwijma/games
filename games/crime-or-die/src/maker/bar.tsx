/** The bar of the map maker's page: the preset, the seed, and what goes in and out. On a phone it opens from the button in the middle. */
import type { ReactNode, RefObject } from "react";
import { PRESETS, type Preset } from "../map/presets";
import type { Settings, Value } from "../map/settings";
import type { FromLobby } from "../room/lobbymaker";
import { Code } from "./code";
import { Menu } from "./popups";
import { newSeed, surprise } from "./surprise";
import type { Asked, Chosen, Info, Opened, Panel } from "./types";

const NO_LINK = "Not for a level: send its file";
const LOCKED = "Built-in presets stay as they are";

export function Bar({
  lobby,
  panel,
  setPanel,
  values,
  locks,
  chosen: { all, mine, current, own, altered, title },
  level,
  levelTitle,
  info,
  busy,
  showCode,
  setShowCode,
  picker,
  levelPicker,
  regenerate,
  back,
  use,
  linkFor,
  onChange,
  onGo,
  onPreset,
  onNoPreset,
  onAsk,
  onExport,
  onImport,
  onShare,
  onImage,
  onLevel,
}: {
  lobby?: FromLobby;
  panel: Panel;
  setPanel: (panel: Panel) => void;
  values: Settings;
  /** What Surprise me leaves alone. */
  locks: Set<string>;
  chosen: Chosen;
  level: Opened | null;
  levelTitle: string | null;
  info: Info | null;
  /** A map is being made. */
  busy: boolean;
  showCode: boolean;
  setShowCode: (on: boolean) => void;
  /** The fields that open the file of a preset and that of a level. */
  picker: RefObject<HTMLInputElement | null>;
  levelPicker: RefObject<HTMLInputElement | null>;
  /** The buttons that are at the foot of a phone too. */
  regenerate: ReactNode;
  back: ReactNode;
  use: ReactNode;
  linkFor: (how: { changedOnly: boolean }) => string;
  onChange: (name: string, value: Value) => void;
  onGo: (settings: Settings, fit?: boolean) => void;
  onPreset: (preset: Preset, fit?: boolean) => void;
  onNoPreset: () => void;
  onAsk: (what: Asked) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onShare: (whole: boolean) => void;
  onImage: () => void;
  onLevel: (file: File) => void;
}) {
  return (
    <header className="cod-top">
      <button
        type="button"
        className="cod-corner"
        aria-label="Map settings"
        aria-expanded={panel === "map"}
        onClick={() => setPanel(panel === "map" ? null : "map")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <button
        type="button"
        className="cod-corner cod-middle"
        aria-expanded={panel === "file"}
        onClick={() => setPanel(panel === "file" ? null : "file")}
      >
        <span>{levelTitle ?? (current ? title : String(values.seed))}</span>
        <span aria-hidden="true">{panel === "file" ? "▴" : "▾"}</span>
      </button>
      <div className="cod-file" data-open={panel === "file" || undefined}>
        {back && <span className="cod-wide-only">{back}</span>}
        <strong className="cod-title">{lobby?.name ?? "Crime or Die map"}</strong>
        <div className="cod-preset">
          <label className="cod-field">
            <span>Preset</span>
            <select
              value={current?.name ?? ""}
              onChange={(e) => {
                const p = all.find((q) => q.name === e.target.value);
                if (p) onPreset(p);
              }}
            >
              {!current && <option value="">{levelTitle ?? title}</option>}
              <optgroup label="Built-in">
                {PRESETS.filter((p) => !p.like).map((p) => (
                  <option key={p.name} value={p.name}>
                    {p === current ? title : p.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="In the style of">
                {PRESETS.filter((p) => p.like).map((p) => (
                  <option key={p.name} value={p.name}>
                    {p === current ? title : `${p.name} (${p.like})`}
                  </option>
                ))}
              </optgroup>
              {mine.length > 0 && (
                <optgroup label="Yours">
                  {mine.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p === current ? title : p.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <Menu
            label="Preset options"
            className="cod-dots"
            items={[
              {
                label: "Save…",
                note: "Keep these settings under a name",
                onPick: () => onAsk("save"),
              },
              {
                label: "Rename…",
                note: own ? undefined : LOCKED,
                disabled: !own,
                onPick: () => onAsk("rename"),
              },
              {
                label: "Reset",
                note: `Back to ${current?.name ?? "Dusk City"}`,
                disabled: current !== undefined && !altered,
                onPick: () => onPreset(current ?? (PRESETS[0] as Preset), false),
              },
              { label: "Export", note: "Save as a file", onPick: onExport },
              {
                label: "Import…",
                note: "Open a preset file",
                onPick: () => picker.current?.click(),
              },
              {
                label: "Delete…",
                note: own ? undefined : LOCKED,
                disabled: !own,
                onPick: () => onAsk("delete"),
              },
            ]}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="5" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="12" cy="19" r="2" />
            </svg>
          </Menu>
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Emptied, so the same file can be picked again.
              e.target.value = "";
              if (file) onImport(file);
            }}
          />
        </div>
        <label className="cod-field">
          <span>Seed</span>
          <input
            type="text"
            value={String(values.seed)}
            maxLength={60}
            spellCheck={false}
            onChange={(e) => onChange("seed", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onGo(values);
            }}
          />
        </label>
        <button type="button" onClick={() => onGo({ ...values, seed: newSeed() })}>
          New seed
        </button>
        <button
          type="button"
          title="Random settings. Locked ones stay as they are"
          onClick={() => {
            onNoPreset();
            onGo(surprise(values, locks), true);
          }}
        >
          Surprise me
        </button>
        <span className="cod-wide-only">{regenerate}</span>
        <span className="cod-space" />
        {use && <span className="cod-wide-only">{use}</span>}
        {lobby === undefined && (
          <>
            <button type="button" aria-expanded={showCode} onClick={() => setShowCode(!showCode)}>
              QR code
            </button>
            <button type="button" onClick={onImage}>
              Save image
            </button>
            <Menu
              className="cod-main"
              items={[
                {
                  label: "Link to this spot",
                  note: level ? NO_LINK : "Opens exactly where you look now",
                  disabled: level !== null,
                  onPick: () => onShare(false),
                },
                {
                  label: "Link to the whole map",
                  note: level ? NO_LINK : "Opens with everything in view",
                  disabled: level !== null,
                  onPick: () => onShare(true),
                },
                {
                  label: "Save as level…",
                  note: "This map, in a file, for good",
                  disabled: !info || busy,
                  onPick: () => onAsk("level"),
                },
                {
                  label: "Open level…",
                  note: "A .codmap file",
                  disabled: busy,
                  onPick: () => levelPicker.current?.click(),
                },
              ]}
            >
              Share or save ▾
            </Menu>
          </>
        )}
        <input
          ref={levelPicker}
          // No `accept`: a phone does not know this kind of file, and would let you pick none at all.
          type="file"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Emptied, so the same file can be picked again.
            e.target.value = "";
            if (file) onLevel(file);
          }}
        />
        {showCode && (
          <div className="cod-code">
            {level ? (
              <p className="cod-note">A level does not fit in a QR code. Send the file.</p>
            ) : (
              <>
                <Code link={linkFor({ changedOnly: true })} />
                <p className="cod-note">Point your phone's camera here to open this spot.</p>
              </>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        className="cod-corner"
        aria-label="Look settings"
        aria-expanded={panel === "look"}
        onClick={() => setPanel(panel === "look" ? null : "look")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
    </header>
  );
}
