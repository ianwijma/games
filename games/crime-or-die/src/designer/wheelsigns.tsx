/**
 * The picture of everything that somebody can do, on the action wheel and on its button. **One list, written by hand.** Which names there
 * are follows from the lines of `play/actions.ts`: a picture that is missing, too many or there twice does not compile.
 *
 * A feature draws its own in `icons.tsx` of its folder, `export const race = <path … />`, and has one line here: `race,`. **By its name,
 * and never a whole row with `...`:** of those the types do not see one too many, nor one that was there already. It is not `hud.tsx`
 * that has them: this file would load the style sheet of that one, and then the sheets come in another order. What more than one of
 * them shows, such as the sack, stays here.
 */
import type { ReactElement } from "react";
import type { Sign } from "../play/actions";

/** A duffel bag from the side: two handles, and a strap on each end. */
const BAG =
  "M8 11V8a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3v3h-2V8a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3zM3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 10v10M17 10v10";
const SIGNS: Record<Sign, ReactElement> = {
  tram: (
    <>
      <path d="M8 2h8v2h-3v2h-2V4H8zM7 6h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2l2 3h-3l-2-3h-4l-2 3H5l2-3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
      <path d="M8 9h8v4H8zM8 16h1M15 16h1" />
    </>
  ),
  car: (
    <>
      <path d="M2 16v-4l3-1 3-4h8l3 4 3 1v4zM9 7v4M5 11h14" />
      <circle cx="7" cy="16" r="2" />
      <circle cx="17" cy="16" r="2" />
    </>
  ),
  seat: <path d="M6 3h4l2 9h6a2 2 0 0 1 2 2v5h-1v2h-2v-2h-6v2H9v-2a3 3 0 0 1-3-3z" />,
  out: <path d="M3 3h10v18H3zM10 12h1M15 10V7l7 5-7 5v-3h-4v-4z" />,
  sell: (
    <path d="M3 11l8-8h9a1 1 0 0 1 1 1v9l-8 8a1 1 0 0 1-2 0l-8-8a1 1 0 0 1 0-2zM17 7h1M14 11l-4 4" />
  ),
  bank: <path d="M2 9l10-6 10 6zM4 9h3v8H4zM11 9h2v8h-2zM17 9h3v8h-3zM2 17h20v4H2z" />,
  bag: <path d={BAG} />,
  put: (
    <>
      <path d={BAG} transform="translate(2.4 7) scale(.8)" />
      <path d="M10 1h4v4h3l-5 5-5-5h3z" />
    </>
  ),
  rob: (
    <>
      <path d={BAG} transform="translate(7 4) scale(.7)" />
      <path d="M1 12l5-5v3h5v4H6v3z" />
    </>
  ),
  crane: <path d="M4 21V3h4l13 3v3H8v12zM4 8h4M4 14h4M16 9h2v4h2v3a3 3 0 0 1-6 0v-3h2z" />,
  down: <path d="M4 2h2v3h5V2h2v20h-2v-3H6v3H4zM6 8v3h5V8zM6 14v2h5v-2zM17 4h3v9h3l-5 6-4-6h3z" />,
  trailer: (
    <>
      <path d="M2 5h14v9h6v2H2z" />
      <circle cx="6" cy="17" r="2.5" />
      <circle cx="12" cy="17" r="2.5" />
    </>
  ),
  play: (
    <>
      <path d="M3 4h15v16H3zM5.500 8h2.500v5H5.500zM9.300 8h2.500v5H9.300zM13 8h2.500v5H13zM6 16h9M18 14h3V7" />
      <circle cx="21" cy="5.500" r="1.800" />
    </>
  ),
  cough: (
    <>
      <path d="M4 20v-3c-1.500-1.500-2-3.300-2-5a7 7 0 0 1 14-.5l1.500 3.500H16v2.500a1.500 1.500 0 0 1-1.500 1.500H12v1z" />
      <path d="M19 9l3-2M19.500 12H23M19 15l3 2" />
    </>
  ),
  gate: <path d="M3 21V4h18v17M6 13h12V8H6zM6 10.500h12M12 21v-5M9 18.500l3-3 3 3" />,
  talk: (
    <path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4.500V17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 5.500h2v5.500h-2zM11 12.500h2v2h-2z" />
  ),
  report: (
    <path d="M2 3h20v14H2zM4.500 5.500v9h15v-9zM6 13V10h2.500v3zM10.500 13V7h2.500v6zM15 13V8.500h2.500V13zM8 19h8v2H8z" />
  ),
  ladder: <path d="M5 2h3v4h8V2h3v20h-3v-4H8v4H5zM8 8.500v2.500h8V8.500zM8 13.500V16h8v-2.500z" />,
  anchor: (
    <path
      fillRule="evenodd"
      d="M12 1.500a3.300 3.300 0 0 1 1.500 6.200V10H17v2.600h-3.500v6.500c2.600-.5 4.500-2 5.300-4.300L16.500 15.500 20 10.500l2.500 5.200-1.900-.5C19.600 19.700 16.200 22 12 22s-7.600-2.300-8.600-6.800l-1.900.5L4 10.500l3.500 5-2.300-.7c.8 2.300 2.700 3.800 5.300 4.300v-6.500H7V10h3.500V7.700A3.300 3.300 0 0 1 12 1.500zm0 2a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z"
    />
  ),
  // The flag at the end of a race.
  race: (
    <path
      fillRule="evenodd"
      d="M3 2h2.500v20H3zM7 3h15v12H7zM9.500 5v2.500H12V5zM14.500 5v2.500H17V5zM12 7.500V10h2.500V7.500zM17 7.500V10h2.500V7.500zM9.500 10v2.500H12V10zM14.500 10v2.500H17V10z"
    />
  ),
  // A ladder that goes down through a frame, and water.
  hatch: (
    <path d="M2 3h20v3H2zM7 7h2.500v2h5V7H17v9h-2.500v-1.500h-5V16H7zM9.500 11v1.500h5V11zM2 20c2-2 4-2 6 0s4 2 6 0 4-2 8 0v2H2z" />
  ),
  sack: (
    <path d="M9 2h6l-1.200 3.500C18.500 7.500 21 12 21 16a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5c0-4 2.500-8.500 7.200-10.500zM9 6h6M12 10v7M10 12h4M10 15h4" />
  ),
  // Somebody with a strap over their chest.
  belt: (
    <>
      <circle cx="12" cy="6" r="4" />
      <path d="M4 22v-5c0-3 3-5 8-5s8 2 8 5v5zM8 12.500 17 22M6 22h12" />
    </>
  ),
  helmet: <path d="M3 15a9 9 0 0 1 18 0v4h-7l-2-3H3zM12 16v-4h9M6 9l3 3" />,
  wheel: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="6" />
      <path d="M6 11h12v3h-4v4h-4v-4H6z" />
    </>
  ),
};
export const SignIcon = ({ sign }: { sign: Sign }) => (
  <svg className="cod-arm cod-sign" viewBox="0 0 24 24" aria-hidden="true">
    {SIGNS[sign]}
  </svg>
);
