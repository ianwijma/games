import Link from "next/link";
import { catalog } from "../src/catalog";
import { devCatalog } from "../src/dev-catalog";
import { Cover } from "./Cover";

// Unreleased games (dev-catalog.ts) come first under `next dev` and in PR previews, so a tester
// finds them; in a release `devCatalog` is empty and the shelf is the catalog only.
const shelf = [...devCatalog, ...catalog];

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
