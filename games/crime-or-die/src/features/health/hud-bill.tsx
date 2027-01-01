/**
 * The bill at the end of a life, from the hospital or from the police (rows 412 and 413). It is there as long as it is black, and
 * nobody can skip it. What is on it comes from `play/lives.ts`.
 */
import { BLACK } from "../../people/health";
import { lastsText, type Past, SAYS } from "../../play/lives";

const number = (n: number) => n.toLocaleString("en");

export function Bill({
  bill,
  left,
  lost,
  prison = false,
}: {
  bill: Past;
  /** Seconds until they wake up. */
  left: number;
  /** What became of the cash they had on them. */
  lost: string;
  /** They wake up in the prison. */
  prison?: boolean;
}) {
  const { how, seconds, people, police, fbi, army, bullets, damage } = bill;
  const caught = how === "arrest";
  const lasts = lastsText(seconds);
  return (
    <section
      className="cod-bill"
      data-police={caught || undefined}
      aria-label={caught ? "What you did before they caught you" : "What you did in this life"}
    >
      <header>
        <strong>{caught ? "You are arrested" : "You went down"}</strong>
        <span>{caught ? `After ${lasts}` : `${SAYS[how]}, after ${lasts}`}</span>
      </header>
      <div className="cod-receipt">
        <h2>{caught ? "Police report" : "Hospital bill"}</h2>
        <p>
          {caught ? "One suspect" : "One patient"}, {lasts}
        </p>
        <dl>
          <div>
            <dt>People</dt>
            <dd>{number(people)}</dd>
          </div>
          <div data-part>
            <dt>of them police</dt>
            <dd>{number(police)}</dd>
          </div>
          <div data-part>
            <dt>of them FBI</dt>
            <dd>{number(fbi)}</dd>
          </div>
          {/* Most lives never see them. */}
          {army > 0 && (
            <div data-part>
              <dt>of them army</dt>
              <dd>{number(army)}</dd>
            </div>
          )}
          <div>
            <dt>Bullets</dt>
            <dd>{number(bullets)}</dd>
          </div>
          <div data-total>
            <dt>Damage</dt>
            <dd>${number(damage)}</dd>
          </div>
        </dl>
      </div>
      <footer>
        <span>{caught ? "Off to the cell" : prison ? "Off to prison" : "Off to the hospital"}</span>
        <i>
          <i style={{ scale: `${Math.min(1, Math.max(0, 1 - left / BLACK))} 1` }} />
        </i>
        <small>{lost}</small>
      </footer>
    </section>
  );
}
