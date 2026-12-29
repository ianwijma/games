/** The apps on the phone that need a room: who plays along, the chat and the settings. And the way out. */
import { type FeedbackApi, FeedbackForm, useSound } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import { lazy, Suspense, useEffect } from "react";
import { ComfortApp } from "../designer/comfort-app";
import { GraphicsApp, picksDetail } from "../designer/graphics-app";
import { KeyList } from "../designer/ownkeys";
import { PadList } from "../designer/padmenus";
import { APP_ICONS, type App, type Quit } from "../designer/phone";
import { Loudness } from "../designer/radio";
import { SteeringApp } from "../designer/steering-app";
import { Switch } from "../designer/switch";
import { cardsOf, NO_JOBS } from "../play/jobs";
import type { Does } from "../play/keys";
import { NOTHING_WANTED } from "../play/wanted";
import type { Buzz } from "./buzz";
import type { Config } from "./config";
import { type Action, type Gone, type Head, WAITS } from "./game";
import { YourHits } from "./hitlist";
import type { JobCall } from "./jobcall";
import type { useUnread } from "./news";
import { OddJobs, type Wants } from "./oddjobs";
import { COLOURS, type RoomPage } from "./page";
import { Today } from "./today";
import { WantedCars } from "./wanted";
import type { Controls, Snapshot, TownEvent } from "./wire";

type Props = RealtimeBoardProps<Head, Controls, Action, Config, Snapshot, TownEvent, Gone>;
/** Only loads when somebody opens it (row 414). */
const YourStats = lazy(() => import("./stats").then((m) => ({ default: m.YourStats })));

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

/** The way out, below all apps (feedback 238). Whoever owns the game has the save, and leaving writes it. */
export const quitOf = ({ isOwner, leave }: Pick<Props, "isOwner" | "leave">): Quit => ({
  name: isOwner ? "Save and quit" : "Quit",
  act: async () => {
    await leave();
  },
});

/** An arrow: this one goes to another screen. */
const NEXT = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9.5 5 7 7-7 7" />
  </svg>
);
/** The other screens of the settings, by the name of their app. */
const MORE = [
  ["graphics", "Graphics", "How good the picture is"],
  ["comfort", "Easier to play", "Bigger text, clear lights, and hints"],
  ["steer", "Steering", "Point the way, or turn the wheel"],
  ["keys", "Your own keys", "For a keyboard. Everything can have one"],
  ["pad", "Controller", "What every button on it does"],
] as const;

/** How long the others wait when the connection of the owner is gone (rows 52 and 84). */
function Waits({ view, handle }: Pick<Props, "view" | "handle">) {
  const now = view.game?.game.wait;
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
              onChange={() => void handle.act({ type: "wait", minutes }).catch(() => {})}
            />
            {minutes} min
          </label>
        ))}
      </fieldset>
      <p>For this long, when your connection is gone. After that the room closes</p>
    </div>
  );
}

function Settings({
  view,
  isOwner,
  handle,
  backToLobby,
  flashes,
  setFlashes,
  open,
}: Pick<Props, "view" | "isOwner" | "handle" | "backToLobby"> &
  Flashes & { open: (id: string) => void }) {
  const friendly = view.game?.game.friendly ?? true;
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
          set={(on) => void handle.act({ type: "friendly", on }).catch(() => {})}
        />
      ) : (
        <p className="cod-app-rule">
          <strong>Friendly fire is {friendly ? "on" : "off"}</strong>
          <span>{hurts}. The owner of the room decides.</span>
        </p>
      )}
      {MORE.filter(([id]) => id !== "graphics" || picksDetail()).map(([id, name, about]) => (
        <button key={id} type="button" className="cod-app-next" onClick={() => open(id)}>
          <span>
            <strong>{name}</strong>
            <span>{about}</span>
          </span>
          {NEXT}
        </button>
      ))}
      {isOwner && <Waits view={view} handle={handle} />}
      {isOwner && (
        <button type="button" className="cod-round-ends" onClick={() => backToLobby()}>
          End this round
        </button>
      )}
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
  /** What the app about the day has to say. */
  buzz: Pick<Buzz, "news" | "read">,
  /** Where a job sends them next. */
  call: JobCall,
  /** Null: no report can be sent now, so there is no app for it. */
  feedback: FeedbackApi | null,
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
  /** No key for an app that is not in this kind of game. */
  const has = (does: Does) => (does === "today" ? run !== null : does !== "chat" || Boolean(chat));
  return [
    ...(run
      ? [
          {
            ...{ id: "today", name: "Today", colour: "#ffc76a", icon: APP_ICONS.today },
            // The quota is there, or others want to end the day and wait for this one.
            news: buzz.news ? 1 : 0,
            screen: () => <Today {...{ run, page, me, here, say }} read={buzz.read} />,
          },
        ]
      : []),
    {
      ...{ id: "jobs", name: "Odd Jobs", colour: "#ffd65c", icon: APP_ICONS.jobs },
      // Somebody wants to do one, and waits for a friend. Or theirs goes on somewhere else.
      news:
        call.rings || (jobs.now?.phase === "asks" && me !== null && !jobs.now.crew.includes(me))
          ? 1
          : 0,
      screen: (_close, _open, lead) => (
        <OddJobs {...{ jobs, cards, run, me, here, name, wants, page, lead, call }} />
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
      ...{ id: "stats", name: "Stats", colour: "#e8dcc0", icon: APP_ICONS.stats },
      screen: () => (
        <Suspense fallback={<p className="cod-app-note">One moment</p>}>
          <YourStats page={page} />
        </Suspense>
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
      screen: (_close, open) => <Settings {...{ ...props, ...own, open }} />,
    },
    ...(feedback
      ? [
          {
            ...{ id: "feedback", name: "Feedback", colour: "#ff9d7a", icon: APP_ICONS.feedback },
            screen: (close: () => void) => <FeedbackForm api={feedback} close={close} />,
          },
        ]
      : []),
    {
      ...{ id: "steer", name: "Steering", colour: "#a5a3b3", icon: APP_ICONS.settings },
      ...{ under: "settings", screen: () => <SteeringApp /> },
    },
    {
      ...{ id: "graphics", name: "Graphics", colour: "#a5a3b3", icon: APP_ICONS.settings },
      ...{ under: "settings", screen: () => <GraphicsApp /> },
    },
    {
      ...{ id: "comfort", name: "Easier to play", colour: "#a5a3b3", icon: APP_ICONS.settings },
      ...{ under: "settings", screen: () => <ComfortApp /> },
    },
    {
      ...{ id: "pad", name: "Controller", colour: "#a5a3b3", icon: APP_ICONS.settings },
      ...{ under: "settings", screen: () => <PadList /> },
    },
    {
      ...{ id: "keys", name: "Your own keys", colour: "#a5a3b3", icon: APP_ICONS.settings },
      under: "settings",
      screen: () => <KeyList has={has} />,
    },
  ];
}
