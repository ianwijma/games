/**
 * What the police know of you, as icons beside the lights of your heat (feedback 193): how you look, and the car you sit in.
 * Point at one, or tap it, and it says what it means and how you get rid of it. The first time it says so by itself.
 */
import { type ReactElement, useEffect, useRef, useState } from "react";
import type { Law } from "../play/law";
import { KNOWN } from "../shops/lawconsts";
import { countdown } from "./clock";

type What = "looks" | "known";
interface Thing {
  what: What;
  title: string;
  /** What helps while they look for you, and what ends it after that. */
  change: string;
  until: string;
  icon: ReactElement;
}
const ALL: readonly Thing[] = [
  {
    ...{ what: "looks", title: "They know how you look" },
    change: "Other clothes or other hair, and they only know you from close by",
    until: "until you wear other clothes or other hair",
    icon: (
      <>
        <circle cx="12" cy="7" r="5" />
        <path d="M3 22c0-6 4-9 9-9s9 3 9 9z" />
      </>
    ),
  },
  {
    ...{ what: "known", title: "They know this car" },
    change: "Another car or another colour, and they only know you from close by",
    until: "until it gets another colour",
    icon: (
      <path d="M1 17v-5l3-1 3-5h9l4 5 3 1v5h-3a3 3 0 0 1-6 0h-4a3 3 0 0 1-6 0zM7 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
    ),
  },
];
/** Milliseconds that it says what an icon means, after a tap and the first time. */
const SAYS = 5000;

export function Knows({ law }: { law: Pick<Law, "heat" | "seen" | "known" | "looks"> }) {
  const { heat, seen } = law;
  const [open, setOpen] = useState<What | null>(null);
  /** What it told them already by itself. */
  const told = useRef(new Set<What>());
  const fresh = ALL.find(({ what }) => law[what] > 0 && !told.current.has(what))?.what ?? null;
  useEffect(() => {
    if (!fresh) return;
    told.current.add(fresh);
    setOpen(fresh);
  }, [fresh]);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setOpen(null), SAYS);
    return () => clearTimeout(timer);
  }, [open]);
  const own = ALL.filter(({ what }) => law[what] > 0);
  const shown = own.find(({ what }) => what === open);
  if (own.length === 0) return null;
  return (
    <>
      {own.map(({ what, title, icon }) => (
        <button
          key={what}
          type="button"
          className="cod-knows"
          aria-label={title}
          aria-expanded={open === what}
          // It runs empty while they forget. As long as they are after somebody they do not.
          style={{ "--left": heat > 0 ? 1 : law[what] / KNOWN } as Record<string, number>}
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(what)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(null)}
          onClick={(e) => {
            // A mouse is on it already.
            const { pointerType } = e.nativeEvent as unknown as globalThis.PointerEvent;
            if (pointerType !== "mouse") setOpen(open === what ? null : what);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {icon}
          </svg>
        </button>
      ))}
      {shown && (
        <p className="cod-knows-says" role="status">
          <strong>{shown.title}</strong>
          <span>
            {heat === 0
              ? `For ${countdown(law[shown.what])} more, or ${shown.until}`
              : seen
                ? "Get out of their sight first"
                : shown.change}
          </span>
        </p>
      )}
    </>
  );
}
