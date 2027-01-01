/** The picture of a car from above, on a card of an app. */
import { useEffect, useRef } from "react";
import { carPicture } from "../draw/thumb";
import { vehicleOf } from "../drive/vehicles";
import type { WantedCar } from "../features/dealers/types";

/** Its picture from above, twice as sharp as it is big. */
const [WIDE, HIGH] = [104, 52] as const;
export function Picture({ name, colour }: Pick<WantedCar, "name" | "colour">) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [red, green, blue] = colour;
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (c) carPicture(c, vehicleOf(name), [red, green, blue], [WIDE * 2, HIGH * 2]);
  }, [name, red, green, blue]);
  return <canvas ref={canvas} width={WIDE * 2} height={HIGH * 2} />;
}
