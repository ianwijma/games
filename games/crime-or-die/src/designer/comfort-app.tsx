/** The screen in the settings with what makes the game easier to read, see and feel (row 79). */
import { canBuzz } from "./buzz";
import { SIZES, setComfort, useComfort } from "./comfort";
import { Switch } from "./switch";

const NAMES = ["Normal", "Bigger", "Biggest"] as const;

export function ComfortApp() {
  const { text, clear, buzz, hints, told, lift, odds } = useComfort();
  return (
    <>
      <fieldset className="cod-sizes">
        <legend>Text</legend>
        {SIZES.map((size, n) => (
          <label key={size} style={{ fontSize: `${14 * size}px` }}>
            <input
              type="radio"
              name="cod-text"
              checked={text === n}
              onChange={() => setComfort({ text: n })}
            />
            {NAMES[n]}
          </label>
        ))}
      </fieldset>
      <Switch
        id="cod-clear"
        name="Clear police lights"
        about="One bright colour that does not blink, with the number beside it"
        on={clear}
        set={(on) => setComfort({ clear: on })}
      />
      {canBuzz() && (
        <Switch
          id="cod-buzz"
          name="Shaking"
          about="You feel a crash, a blast and your own gun"
          on={buzz}
          set={(on) => setComfort({ buzz: on })}
        />
      )}
      <Switch
        id="cod-hints"
        name="Hints"
        about="What to do, the first time you need it"
        on={hints}
        set={(on) => setComfort({ hints: on })}
      />
      {hints && told.length > 0 && (
        <button type="button" onClick={() => setComfort({ told: [] })}>
          Show all hints again
        </button>
      )}
      <Switch
        id="cod-lift"
        name="Poker: lift your cards"
        about="They lie face down until you hold the table. Off: they open by themselves"
        on={lift}
        set={(on) => setComfort({ lift: on })}
      />
      <Switch
        id="cod-odds"
        name="Poker: how often you win"
        about="In percent, while you see your cards"
        on={odds}
        set={(on) => setComfort({ odds: on })}
      />
    </>
  );
}
