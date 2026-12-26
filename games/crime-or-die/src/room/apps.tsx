/** The apps on the phone that need a room: who plays along, the chat, and the settings with the way out. */
import { useSound } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import { useEffect } from "react";
import { APP_ICONS, type App } from "../designer/phone";
import { cardsOf, NO_JOBS } from "../play/jobs";
import { NOTHING_WANTED } from "../play/wanted";
import type { Config } from "./config";
import type { Action, Gone, Head } from "./game";
import { YourHits } from "./hitlist";
import type { useUnread } from "./news";
import { OddJobs, type Wants } from "./oddjobs";
import { COLOURS, type RoomPage } from "./page";
import { Today } from "./today";
import { WantedCars } from "./wanted";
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
  const [sound, setSound] = useSound();
  return (
    <>
      <Switch
        id="cod-sound"
        name="Sound"
        about="Sirens, and who dials. The rest is still to come"
        on={sound}
        set={setSound}
      />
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

/** In the order of the drawing. A new app is one more entry here. `wants`: in or out of a job for the whole group. */
export function roomApps(
  props: Props,
  own: Flashes,
  news: News,
  page: RoomPage | null,
  wants: Wants,
): App[] {
  const { chat, view, me, players, handle } = props;
  const head = view.game?.game ?? null;
  const [run, jobs] = [head?.run ?? null, head?.jobs ?? NO_JOBS];
  const cards = cardsOf(head?.code ?? "", run?.day ?? null, head?.police !== "off");
  const name = (id: string) => (id === me ? "You" : (head?.players[id]?.name ?? "Somebody"));
  const here = (view.game?.seats ?? []).filter(
    (id) => players.find((p) => p.id === id)?.connected !== false,
  );
  const say = (on: boolean) => void handle.act({ type: "ready", on }).catch(() => {});
  /** Others want to end the day, and wait for this one. */
  const asked = run !== null && run.yes.length > 0 && me !== null && !run.yes.includes(me);
  return [
    ...(run
      ? [
          {
            ...{ id: "today", name: "Today", colour: "#ffc76a", icon: APP_ICONS.today },
            news: asked ? 1 : 0,
            screen: () => <Today run={run} page={page} me={me} here={here} say={say} />,
          },
        ]
      : []),
    {
      ...{ id: "jobs", name: "Odd Jobs", colour: "#ffd65c", icon: APP_ICONS.jobs },
      // Somebody wants to do one, and waits for a friend.
      news: jobs.now?.phase === "asks" && me !== null && !jobs.now.crew.includes(me) ? 1 : 0,
      screen: (_close, _open, lead) => (
        <OddJobs {...{ jobs, cards, run, me, here, name, wants, page, lead }} />
      ),
    },
    {
      ...{ id: "hits", name: "Hit List", colour: "#ff8b7c", icon: APP_ICONS.hits },
      screen: (_close, _open, lead) => (
        <YourHits
          hits={head?.hits[me ?? ""]?.hits ?? []}
          days={run !== null}
          page={page}
          lead={lead}
        />
      ),
    },
    {
      ...{ id: "wanted", name: "Wanted", colour: "#8fe09a", icon: APP_ICONS.wanted },
      screen: (_close, _open, lead) => (
        <WantedCars
          wanted={head?.wanted ?? NOTHING_WANTED}
          better={run?.ups.cars ?? 0}
          page={page}
          lead={lead}
        />
      ),
    },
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
