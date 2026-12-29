import Link from "next/link";
import { catalog, isBeta } from "../src/catalog";
import { solo } from "../src/solo";
import { Cover } from "./Cover";

const shelf = [...solo, ...catalog];

export default function Home() {
  return (
    <div className="shelf-wrap">
      <div>
        <h1 className="felt-title">Games</h1>
        <p className="mt-1">Pick a game, share the code, play.</p>
      </div>
      <div className="felt-label">On the table</div>
      <ul className="shelf">
        {shelf.map((game) => (
          <li key={game.slug}>
            <Link href={`/${game.slug}/`} className="box">
              <Cover slug={game.slug} />
              {isBeta(game) && <span className="beta">Beta</span>}
              <div className="info">
                <h2>{game.title}</h2>
                <p>{game.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
