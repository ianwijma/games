/** The apps on the phone that need a room: who plays along, the chat, and the settings with the way out. */
import type { RealtimeBoardProps } from "@games/realtime";
import { useEffect } from "react";
import { APP_ICONS, type App } from "../designer/phone";
import type { Config } from "./config";
import type { Action, Gone, Head } from "./game";
import type { useUnread } from "./news";
import { COLOURS } from "./page";
import type { Controls, Snapshot, TownEvent } from "./wire";

type Props = RealtimeBoardProps<Head, Controls, Action, Config, Snapshot, TownEvent, Gone>;

const css = (i: number) => `rgb(${(COLOURS[i % COLOURS.length] ?? [255, 255, 255]).join(" ")})`;

/** Everybody in the city, with what they have on them. */
function Team({ view, me, players }: Pick<Props, "view" | "me" | "players">) {
  const { seats = [], game: head } = view.game ?? {};
  return (
    <ul className="cod-team">
      {seats.map((id, i) => {
        const away = players.find((p) => p.id === id)?.connected === false;
        const p = head?.players[id];
        return (
          <li key={id} data-away={away || undefined}>
            <i style={{ background: css(i) }} />
            <span>
              {p?.name ?? "?"}
              {id === me && <small>You</small>}
              {away && <small>Away</small>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** A switch as in the lobby. */
function Switch({
  id,
  name,
  about,
  on,
  set,
}: {
  id: string;
  name: string;
  about: string;
  on: boolean;
  set: (on: boolean) => void;
}) {
  return (
    <label className="switch" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={(e) => set(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">{name}</span>
        <span>{about}</span>
      </span>
    </label>
  );
}

function Settings({
  view,
  isOwner,
  handle,
  leave,
  backToLobby,
  flashes,
  setFlashes,
}: Pick<Props, "view" | "isOwner" | "handle" | "leave" | "backToLobby"> & Flashes) {
  const friendly = view.game?.game.friendly ?? true;
  const hurts = friendly ? "You can hurt each other" : "You cannot hurt each other";
  return (
    <>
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
          set={(on) => void handle.act({ type: "friendly", on }).catch(() => {})}
        />
      ) : (
        <p className="cod-app-rule">
          <strong>Friendly fire is {friendly ? "on" : "off"}</strong>
          <span>{hurts}. The owner of the room decides.</span>
        </p>
      )}
      <div className="cod-ways-out">
        {isOwner && (
          <button type="button" onClick={() => backToLobby()}>
            End this round
          </button>
        )}
        <button type="button" onClick={() => leave()}>
          Leave the city
        </button>
      </div>
    </>
  );
}

/** Whether this device shows flashes. */
interface Flashes {
  flashes: boolean;
  setFlashes: (on: boolean) => void;
}

/** The chat of the room. As long as it is open nothing in it is news. */
function Talk({ chat, news }: { chat: NonNullable<Props["chat"]>; news: News }) {
  const { read } = news;
  // Also for every message that comes in while they look at it: then `read` is another one.
  useEffect(() => read(), [read]);
  return chat.inline();
}
type News = ReturnType<typeof useUnread>;

/** In the order of the drawing. A new app is one more entry here. */
export function roomApps(props: Props, own: Flashes, news: News): App[] {
  const { chat } = props;
  return [
    {
      ...{ id: "team", name: "Team", colour: "#6fbf52", icon: APP_ICONS.team },
      screen: () => <Team {...props} />,
    },
    ...(chat
      ? [
          {
            ...{ id: "chat", name: "Chat", colour: "#4fdcff", icon: APP_ICONS.chat },
            news: news.unread,
            screen: () => <Talk chat={chat} news={news} />,
          },
        ]
      : []),
    {
      ...{ id: "settings", name: "Settings", colour: "#a5a3b3", icon: APP_ICONS.settings },
      screen: () => <Settings {...props} {...own} />,
    },
  ];
}
