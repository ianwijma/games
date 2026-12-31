/** What somebody does in a shop and in a casino, as parts of the screen: what is for sale, a colour to pick, and the table they play at. */
import { useCallback } from "react";
import { Casino } from "./casino";
import { CasinoEyes } from "./casinoeyes";
import { GoodsList } from "./goods";
import type { HudNow } from "./hudnow";
import { speaks } from "./law";
import { usePad } from "./ownkeys";
import { Shades } from "./shades";

export const WhoStares = ({ seen }: HudNow) =>
  !seen.unwanted && !speaks(seen.law) && <CasinoEyes {...seen.casino} />;

export function CasinoTable({ seen, world, view, fingers, input }: HudNow) {
  const brand = usePad();
  const covers = useCallback(
    (right: number, bottom: number) => {
      view.covered = { right, bottom };
    },
    [view],
  );
  if (!seen.plays) return null;
  return (
    <Casino
      {...seen.plays}
      {...{ covers, cash: seen.score, handle: input.casino, mates: view.others }}
      keys={!fingers && !brand}
      bet={(what, much) => world.bet(what, much)}
      throwDice={(n, hand) => world.throwDice(n, hand)}
      leave={() => world.getUpFromTable()}
    />
  );
}

export function WhichColour({ seen, world, fingers }: HudNow) {
  const brand = usePad();
  if (!seen.fitting) return null;
  return (
    <Shades
      fitting={seen.fitting}
      funds={seen.team ?? seen.score}
      keys={!fingers && !brand}
      pick={(n) => world.wears(n)}
      back={() => world.putsBack()}
    />
  );
}

export function ForSale({ seen, world, fingers }: HudNow) {
  const brand = usePad();
  if (seen.fitting || seen.goods.length === 0) return null;
  return (
    <GoodsList
      goods={seen.goods}
      score={seen.team ?? seen.score}
      keys={!fingers && !brand}
      buy={(n) => world.buy(n)}
    />
  );
}
