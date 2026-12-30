"use client";
import { GameOver, type GameProps } from "@games/react";
import { useCallback, useEffect, useState } from "react";
import { Standing } from "./Crew";
import type { Action, Config, View } from "./game";
import { Welcome } from "./Learn";
import { Lesson } from "./Lesson";
import { Menu } from "./Menu";
import { Table } from "./Table";
import { bestRun, useIsNew } from "./taught";
import { useTable } from "./useTable";
import { endText, lettersFor, namesAt } from "./words";

type Props = GameProps<Action, View, Config>;

/** An evening in a room. While somebody learns how it goes, their own table is put away. */
export function Board(props: Props) {
  const [learns, setLearns] = useState(false);
  if (!learns) return <Evening {...props} onLearn={() => setLearns(true)} />;
  return <Lesson mode={props.view.config.mode} onClose={() => setLearns(false)} />;
}

function Evening(props: Props & { onLearn(): void }) {
  const { me, players, isOwner, act, backToLobby, serverNow, leave, onLearn } = props;
  const own = props.view.chairs.findIndex((c) => c.player !== null && c.player === me);
  const does = useCallback(
    (action: Action) =>
      act(action).then(
        () => true,
        () => false,
      ),
    [act],
  );
  const table = useTable(props.view, own, does);
  const { hud, seen } = table;
  const { mode } = seen.config;
  const names = namesAt(seen, (id) => players.find((p) => p.id === id)?.name);
  const letters = lettersFor(names);

  const run = seen.runs[own] ?? 0;
  useEffect(() => {
    if (mode === "streak" && run > 0) bestRun(run);
  }, [mode, run]);

  const isNew = useIsNew(mode);
  // With friends nobody has to wait for that: they had the lobby for it.
  const alone = seen.chairs.filter((c) => c.player !== null).length === 1;
  const asks = isNew && alone && own >= 0 && seen.phase === "shake" && seen.n === 0;
  return (
    <Table
      {...{ table, own, names, letters, serverNow }}
      corner={
        <Menu
          {...{ view: seen, names, letters, own, onLearn }}
          onStop={(stop) => void does({ type: "stop", stop })}
          onLeave={leave}
        />
      }
    >
      {asks && hud && <Welcome mode={mode} onLearn={onLearn} />}
      {seen.phase === "over" && hud !== null && !hud.busy && (
        <div className="dm-over">
          <GameOver headline={endText(seen, own, names)} {...{ players, isOwner, backToLobby }}>
            <Standing view={seen} names={names} letters={letters} own={own} />
          </GameOver>
        </div>
      )}
    </Table>
  );
}
