import Link from "next/link";
import type { Players } from "../src/catalog";
import { playersShort, playersSpoken, shelf } from "../src/shelf";
import { Cover } from "./Cover";

export default function Home() {
  return (
    <div className="shelf-wrap">
      <div>
        <h1 className="felt-title">Games</h1>
        <p className="mt-1">Pick a game, share the code, play.</p>
      </div>
      {shelf.map((group) => (
        <section key={group.id} className="shelf-group" aria-labelledby={`group-${group.id}`}>
          <h2 id={`group-${group.id}`}>{group.title}</h2>
          <ul className={group.id === "full" ? "shelf big" : "shelf"}>
            {group.games.map((game) => (
              <li key={game.slug}>
                <Link href={`/${game.slug}/`} className="box">
                  <Cover slug={game.slug} />
                  <div className="info">
                    <h3>{game.title}</h3>
                    <p>{game.description}</p>
                  </div>
                  <PlayerCount players={game.players} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** In the top left corner of the box. It comes last, so a screen reader says the name first. */
function PlayerCount({ players }: { players: Players }) {
  return (
    <span className="players">
      <svg viewBox="0 0 13 15" fill="currentColor" aria-hidden="true">
        <circle cx="6.5" cy="3.6" r="3.4" />
        <path d="M4.4 7h4.2c.2 2.700 1 4.300 3 5.600.5.4.8.9.8 1.500 0 .5-.3.9-.8.9H1.400c-.5 0-.8-.4-.8-.9 0-.6.3-1.100.8-1.500 2-1.300 2.800-2.900 3-5.600Z" />
      </svg>
      <span aria-hidden="true">{playersShort(players)}</span>
      <span className="sr-only">{playersSpoken(players)}</span>
    </span>
  );
}
