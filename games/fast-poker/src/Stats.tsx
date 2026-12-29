"use client";
import { handText, KINDS } from "@games/cards/poker";
import { useState } from "react";
import { type Book, useBook } from "./book";
import { netOf, standing, type View } from "./game";
import { awardsOf, number, signed } from "./words";

/** Everything of this evening: how it went up and down, who did what, and all the numbers. */
export function Evening({
  view,
  seat,
  name,
}: {
  view: View;
  seat: number;
  name(seat: number): string;
}) {
  const order = standing(view);
  const [picked, setPicked] = useState<number | null>(null);
  const other = picked ?? order.find((s) => s !== seat) ?? 0;
  const awards = awardsOf(view);
  const over = view.stage === "over";
  return (
    <>
      <Lines view={view} seat={seat} other={other} name={name} />
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset does not lay out as a row everywhere */}
      <div className="fp-who" role="group" aria-label="Whose line do you want to see?">
        {order.map((s) =>
          s === seat ? null : (
            <button
              key={s}
              type="button"
              className="btn small"
              aria-pressed={s === other}
              onClick={() => setPicked(s)}
            >
              {name(s)}
            </button>
          ),
        )}
      </div>
      <ul className="fp-awards">
        {awards.map(({ title, seat: who, detail }) => (
          <li key={title} data-you={who === seat || undefined}>
            <span>{title}</span>
            <b>{who === seat ? "You" : name(who)}</b>
            <small>{detail}</small>
          </li>
        ))}
      </ul>
      {!over && (
        <p className="muted">Who lied, and how often, comes out at the end of the evening.</p>
      )}
      <div className="fp-scroll">
        <table className="fp-numbers">
          <thead>
            <tr>
              <th scope="col">Who</th>
              <th scope="col">Chips</th>
              <th scope="col">Hands won</th>
              <th scope="col">Best hand</th>
              <th scope="col">Worst</th>
              <th scope="col">Doubled</th>
              <th scope="col">Followed</th>
              <th scope="col">Out</th>
              {over && <th scope="col">Lied</th>}
              {over && <th scope="col">Caught</th>}
              <th scope="col">Borrowed</th>
            </tr>
          </thead>
          <tbody>
            {order.map((s) => {
              const n = view.notes[s];
              if (!n) return null;
              return (
                <tr key={s} data-you={s === seat || undefined}>
                  <th scope="row">{s === seat ? "You" : name(s)}</th>
                  <td>{signed(netOf(view, s))}</td>
                  <td>
                    {n.won} of {n.hands}
                  </td>
                  <td>{n.best ? signed(n.best.much) : "–"}</td>
                  <td>{n.worst ? signed(-n.worst.much) : "–"}</td>
                  <td>{n.doubles}</td>
                  <td>{n.follows}</td>
                  <td>{n.outs}</td>
                  {over && <td>{n.secrets?.lies ?? 0}</td>}
                  {over && <td>{n.secrets?.caught ?? 0}</td>}
                  <td>{number(view.owes[s] ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

const [WIDE, HIGH] = [340, 150] as const;
const [LEFT, RIGHT, TOP, LOW] = [44, 10, 10, 20] as const;

/** Round numbers for beside the lines: at most four. */
export function marks(lo: number, hi: number): number[] {
  const rough = Math.max(1, hi - lo) / 3;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough) ?? ten * 10;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}

/** The chips of everybody, hand by hand. Yours and one other have a colour, and the rest is quiet. */
function Lines({
  view,
  seat,
  other,
  name,
}: {
  view: View;
  seat: number;
  other: number;
  name(seat: number): string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const lines = view.notes.map((n) => [0, ...n.line]);
  const many = Math.max(...lines.map((l) => l.length));
  if (many < 2) return <p className="muted">After the first hand your chips draw a line here.</p>;
  const all = lines.flat();
  const [lo, hi] = [Math.min(0, ...all), Math.max(0, ...all)];
  const room = Math.max(10, hi - lo) * 0.06;
  const x = (k: number) => LEFT + (k / (many - 1)) * (WIDE - LEFT - RIGHT);
  const y = (v: number) => TOP + ((hi + room - v) / (hi - lo + 2 * room)) * (HIGH - TOP - LOW);
  const path = (line: readonly number[]) =>
    line.map((v, k) => `${k ? "L" : "M"}${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  /** The first hand in here: a very long evening forgets how it began. */
  const first = view.table.hand - (many - 1);
  const shown = at ?? many - 1;
  const two = [...new Set([other, seat])].filter((s) => s >= 0);
  const find = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const part = (((e.clientX - box.left) / box.width) * WIDE - LEFT) / (WIDE - LEFT - RIGHT);
    setAt(Math.max(0, Math.min(many - 1, Math.round(part * (many - 1)))));
  };
  return (
    <figure className="fp-lines">
      <figcaption>
        <b>{shown === 0 ? "At the beginning" : `After hand ${first + shown}`}</b>
        {[...two].reverse().map((s) => (
          <span key={s} data-line={s === seat ? "you" : "other"}>
            {s === seat ? "You" : name(s)} {signed(lines[s]?.[shown] ?? 0)}
          </span>
        ))}
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDE} ${HIGH}`}
        role="img"
        aria-label="What everybody won and lost, hand by hand. The same numbers are in the table below."
        onPointerMove={find}
        onPointerDown={find}
        onPointerLeave={() => setAt(null)}
      >
        {marks(lo - room, hi + room).map((v) => (
          <g key={v}>
            <line
              x1={LEFT}
              x2={WIDE - RIGHT}
              y1={y(v)}
              y2={y(v)}
              data-zero={v === 0 || undefined}
            />
            <text x={LEFT - 6} y={y(v) + 4} textAnchor="end">
              {v === 0 ? "0" : signed(v)}
            </text>
          </g>
        ))}
        {lines.map((line, s) =>
          two.includes(s) ? null : (
            // biome-ignore lint/suspicious/noArrayIndexKey: the place in the list is their seat
            <path key={s} d={path(line)} data-line="rest" />
          ),
        )}
        <line x1={x(shown)} x2={x(shown)} y1={TOP} y2={HIGH - LOW} data-now />
        {two.map((s) => {
          const line = lines[s] ?? [];
          const how = s === seat ? "you" : "other";
          return (
            <g key={s}>
              <path d={path(line)} data-line={how} />
              <circle cx={x(shown)} cy={y(line[shown] ?? 0)} r="5" data-line={how} />
            </g>
          );
        })}
        <text x={LEFT} y={HIGH - 5}>
          {first > 0 ? `Hand ${first}` : "Start"}
        </text>
        <text x={WIDE - RIGHT} y={HIGH - 5} textAnchor="end">
          Hand {view.table.hand}
        </text>
      </svg>
    </figure>
  );
}

const part = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");

/** All your evenings on this device. */
export function BookPage() {
  const book = useBook();
  if (book.evenings === 0) {
    return <p>Nothing in here yet. Play an evening to the end, and it is written down.</p>;
  }
  const rivals = Object.entries(book.rivals);
  return (
    <>
      <dl className="fp-tiles">
        {tilesOf(book).map(([title, value, detail]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>
              <b>{value}</b>
              {detail && <small>{detail}</small>}
            </dd>
          </div>
        ))}
      </dl>
      {rivals.length > 0 && (
        <div className="fp-scroll">
          <table className="fp-numbers">
            <caption>Against your friends</caption>
            <thead>
              <tr>
                <th scope="col">Who</th>
                <th scope="col">Evenings</th>
                <th scope="col">You ended higher</th>
                <th scope="col">They did</th>
              </tr>
            </thead>
            <tbody>
              {rivals.map(([name, r]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{r.evenings}</td>
                  <td>{r.you}</td>
                  <td>{r.they}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">Only on this device. Nobody else can see it.</p>
    </>
  );
}

function tilesOf(book: Book): [title: string, value: string, detail: string][] {
  const { top } = book;
  return [
    ["Evenings won", `${book.won} of ${book.evenings}`, part(book.won, book.evenings)],
    ["In a row", String(book.longest), book.row > 0 ? `now ${book.row}` : ""],
    ["All chips together", signed(book.net), ""],
    ["Best evening", signed(book.best), `worst ${signed(book.worst)}`],
    ["Hands won", part(book.handsWon, book.hands), `of ${number(book.hands)}`],
    ["Most in one hand", signed(book.most), `most lost ${signed(-book.least)}`],
    ["Lies that worked", `${book.worked} of ${book.lies}`, `caught ${number(book.caught)} times`],
    ["Out", part(book.outs, book.hands), `doubled ${number(book.doubles)} times`],
    ["Borrowed", number(book.borrowed), ""],
    ["Best cards ever", top ? handText({ ...top, name: KINDS[top.kind] ?? "" }) : "–", ""],
  ];
}
