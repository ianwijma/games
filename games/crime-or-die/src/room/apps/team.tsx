/** Team, on the phone: everybody in the city. */
import { APP_ICONS } from "../../designer/phone";
import type { RoomApp, RoomScreen } from "../apppart";
import { COLOURS } from "../page";

const css = (i: number) => `rgb(${(COLOURS[i % COLOURS.length] ?? [255, 255, 255]).join(" ")})`;

/** Everybody in the city, with what they have on them. */
function Team({ head, seats, me, players }: RoomScreen) {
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
export const team: RoomApp = {
  ...{ id: "team", name: "Team", colour: "#6fbf52", icon: APP_ICONS.team },
  Screen: Team,
};
