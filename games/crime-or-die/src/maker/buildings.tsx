/** Looks at one building up close: every design of this map, one after the other, also from the inside. */
import { useEffect, useMemo, useState } from "react";
import type { CityView } from "../draw/index";
import { DESIGNS } from "../map/designs";
import type { House } from "../map/finder";
import { levelsOf, towerOf } from "../shops/floors";
import type { Unit } from "../shops/unit";
import { unitsOf } from "../shops/units";

/** What the names in the code look like to people. */
const nice = (name: string) => {
  const text = name.replaceAll("-", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

interface Example {
  house: House;
  unit: Unit | null;
  /** How many shops it has. */
  count: number;
}

/** The buildings of this map per design, those closest to where you look first. */
function byDesign(view: CityView): Map<number, House[]> {
  const out = new Map<number, House[]>();
  const { city, flow, camera } = view;
  if (!city || !flow) return out;
  const far = (h: House) => (h.x - camera.x) ** 2 + (h.y - camera.y) ** 2;
  for (const h of [...flow.finder.everyHouse()].sort((a, b) => far(a) - far(b))) {
    const design = city.islands[h.island]?.buildingKind[h.index] as number;
    const list = out.get(design);
    if (list) list.push(h);
    else out.set(design, [h]);
  }
  return out;
}

export function Buildings({ view, onClose }: { view: CityView; onClose: () => void }) {
  const all = useMemo(() => byDesign(view), [view]);
  const designs = useMemo(
    () =>
      DESIGNS.map((d, i) => ({ i, name: nice(d.name), count: all.get(i)?.length ?? 0 }))
        .filter((d) => d.count > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [all],
  );
  const [design, setDesign] = useState(() => designs[0]?.i ?? 0);
  const [at, setAt] = useState(0);
  const [inside, setInside] = useState(false);
  /** Which of the shops in this building. */
  const [which, setWhich] = useState(0);
  const list = all.get(design) ?? [];
  const house = list[at % Math.max(1, list.length)];
  const shown = useMemo<Example | null>(() => {
    if (!house || !view.city) return null;
    const tower = towerOf(view.city, house);
    const units = [...(tower ? levelsOf(tower) : []), ...unitsOf(view.city, house)];
    return { house, unit: units[which % Math.max(1, units.length)] ?? null, count: units.length };
  }, [house, view, which]);

  useEffect(() => {
    if (!shown) return;
    const { house: h, unit } = shown;
    const wide = view.canvas.clientWidth / Math.max(1, view.canvas.clientHeight);
    const open = inside && unit !== null;
    // From straight above the middle of the shop, or of the building.
    const [a, b] = open ? [unit.wide / 2, unit.deep / 2] : [0, 0];
    view.follow = null;
    view.camera = open
      ? {
          x: unit.x + a * unit.ux - b * unit.uy,
          y: unit.y + a * unit.uy + b * unit.ux,
          height: Math.max(unit.wide, unit.deep) * 1.5 * Math.max(1, 1 / wide),
        }
      : {
          x: h.x,
          y: h.y,
          height: (Math.max(h.width, h.depth) * 1.7 + h.height * 0.4) * Math.max(1, 1 / wide),
        };
    view.peek(open ? unit : null);
  }, [shown, inside, view]);
  useEffect(() => () => view.peek(null), [view]);

  if (!shown) return null;
  const { house: h, unit } = shown;
  const step = (by: number) => setAt((n) => (n + by + list.length) % list.length);
  return (
    <section className="cod-tour cod-building" aria-label="One building up close">
      <select
        aria-label="Kind of building"
        value={design}
        onChange={(e) => {
          setDesign(Number(e.target.value));
          setAt(0);
        }}
      >
        {designs.map((d) => (
          <option key={d.i} value={d.i}>
            {d.name} ({d.count})
          </option>
        ))}
      </select>
      <p>
        <strong>{unit ? unit.title.name : "No open shop"}</strong>
        <span>
          {Math.round(h.width)} × {Math.round(h.depth)} m, {Math.round(h.height)} m high · {at + 1}{" "}
          of {list.length}
        </span>
      </p>
      <button type="button" aria-pressed={inside} onClick={() => setInside(!inside)}>
        Inside
      </button>
      {shown.count > 1 && (
        <button type="button" onClick={() => setWhich((which % shown.count) + 1)}>
          Shop {(which % shown.count) + 1}/{shown.count}
        </button>
      )}
      <button type="button" aria-label="The one before" onClick={() => step(-1)}>
        ‹
      </button>
      <button type="button" aria-label="The next one" onClick={() => step(1)}>
        ›
      </button>
      <button type="button" aria-label="Stop looking at buildings" onClick={onClose}>
        ✕
      </button>
    </section>
  );
}
