/** The settings on the phone, and the screens behind them. */
import { useSound } from "@games/react";
import { ComfortApp } from "../../designer/comfort-app";
import { GraphicsApp, picksDetail } from "../../designer/graphics-app";
import { KeyList } from "../../designer/ownkeys";
import { PadList } from "../../designer/padmenus";
import { APP_ICONS } from "../../designer/phone";
import { Loudness } from "../../designer/radio";
import { SteeringApp } from "../../designer/steering-app";
import { Switch } from "../../designer/switch";
import type { Does } from "../../play/keys";
import { WAITS } from "../acts/rules";
import type { RoomApp, RoomScreen } from "../apppart";

const LOOK = { colour: "#a5a3b3", icon: APP_ICONS.settings };

/** An arrow: this one goes to another screen. */
const NEXT = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9.5 5 7 7-7 7" />
  </svg>
);
/** The other screens of the settings, in the order in which they stand there, each with what it says about itself. */
const MORE: readonly (RoomApp & { about: string })[] = [
  {
    ...{ id: "graphics", name: "Graphics", about: "How good the picture is" },
    ...{ ...LOOK, under: "settings", Screen: () => <GraphicsApp /> },
  },
  {
    ...{ id: "comfort", name: "Easier to play", about: "Bigger text, clear lights, and hints" },
    ...{ ...LOOK, under: "settings", Screen: () => <ComfortApp /> },
  },
  {
    ...{ id: "steer", name: "Steering", about: "Point the way, or turn the wheel" },
    ...{ ...LOOK, under: "settings", Screen: () => <SteeringApp /> },
  },
  {
    ...{ id: "keys", name: "Your own keys", about: "For a keyboard. Everything can have one" },
    ...{ ...LOOK, under: "settings" },
    Screen: ({ run, chat }) => {
      /** No key for an app that is not in this kind of game. */
      const has = (does: Does) =>
        does === "today" ? run !== null : does !== "chat" || Boolean(chat);
      return <KeyList has={has} />;
    },
  },
  {
    ...{ id: "pad", name: "Controller", about: "What every button on it does" },
    ...{ ...LOOK, under: "settings", Screen: () => <PadList /> },
  },
];

/** How long the others wait when the connection of the owner is gone (rows 52 and 84). */
function Waits({ head, act }: Pick<RoomScreen, "head" | "act">) {
  const now = head?.wait;
  return (
    <div className="cod-steers">
      <fieldset className="cod-sizes" data-many>
        <legend>They wait for you</legend>
        {WAITS.map((minutes) => (
          <label key={minutes}>
            <input
              type="radio"
              name="cod-wait"
              checked={now === minutes}
              onChange={() => act({ type: "wait", minutes })}
            />
            {minutes} min
          </label>
        ))}
      </fieldset>
      <p>For this long, when your connection is gone. After that the room closes</p>
    </div>
  );
}

function Settings({ head, isOwner, act, backToLobby, flashes, setFlashes, open }: RoomScreen) {
  const friendly = head?.friendly ?? true;
  const hurts = friendly ? "You can hurt each other" : "You cannot hurt each other";
  const [sound, setSound] = useSound();
  return (
    <>
      <Switch
        id="cod-sound"
        name="Sound"
        about="For every game on this device"
        on={sound}
        set={setSound}
      />
      {sound && <Loudness />}
      <Switch
        id="cod-flashes"
        name="Flashes"
        about="Lightning, and the light of guns and explosions"
        on={flashes}
        set={setFlashes}
      />
      {isOwner ? (
        <Switch
          id="cod-friendly"
          name="Friendly fire"
          about={hurts}
          on={friendly}
          // Refused only when they are not the owner any more. Then the switch stays as it was.
          set={(on) => act({ type: "friendly", on })}
        />
      ) : (
        <p className="cod-app-rule">
          <strong>Friendly fire is {friendly ? "on" : "off"}</strong>
          <span>{hurts}. The owner of the room decides.</span>
        </p>
      )}
      {MORE.filter(({ id }) => id !== "graphics" || picksDetail()).map(({ id, name, about }) => (
        <button key={id} type="button" className="cod-app-next" onClick={() => open(id)}>
          <span>
            <strong>{name}</strong>
            <span>{about}</span>
          </span>
          {NEXT}
        </button>
      ))}
      {isOwner && <Waits head={head} act={act} />}
      {isOwner && (
        <button type="button" className="cod-round-ends" onClick={() => backToLobby()}>
          End this round
        </button>
      )}
    </>
  );
}
export const settings: RoomApp = {
  ...{ id: "settings", name: "Settings", ...LOOK },
  Screen: Settings,
};
/** Those have no tile. */
export const behindSettings: readonly RoomApp[] = MORE.map(({ about: _, ...app }) => app);
