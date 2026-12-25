/**
 * How much the people of one casino suspect somebody who plays. Nobody ever sees that as a number: only that everybody who
 * works there looks at them. Whoever does too much is thrown out. See docs/crime-or-die/casino.md, "Cheating". Pure.
 */

/** So much is too much. And from when on they look at somebody, and from when on it is nearly over. */
const [ENOUGH, LOOKS, NEARLY] = [100, 30, 65] as const;
/**
 * What it adds. A second:
 * - pit: they stand behind a table, where only who works there comes. peek: and look at a hidden card.
 * At once:
 * - cough: they tell the table which card it is. hears: somebody at that table hears it.
 * - scene: they hit somebody in there. late: they put down a chip when it is known already what came out.
 */
const ADDS = { pit: 1.5, peek: 3, cough: 12, hears: 5, scene: 34, late: 45 } as const;
export type Trick = keyof typeof ADDS;
/** What it goes down again in a second, and for how many seconds all of them look at a scene. */
const [FADES, SCENE] = [1.2, 6] as const;

export class Eyes {
  private readonly marks = new Map<string, number>();
  private away = 0;

  step(dt: number) {
    this.away = Math.max(0, this.away - dt);
    for (const [who, much] of this.marks) {
      if (much > FADES * dt) this.marks.set(who, much - FADES * dt);
      else this.marks.delete(who);
    }
  }
  /** Everybody who works here looks at something else now. */
  get blind(): boolean {
    return this.away > 0;
  }
  /** Somebody does this, for so many seconds. True: that was too much, and they are thrown out. */
  does(who: string, what: Trick, seconds = 1): boolean {
    // Of what goes on behind their back they see nothing. A chip too many they always find, when they count.
    if (this.blind && what !== "late") return false;
    const much = (this.marks.get(who) ?? 0) + ADDS[what] * seconds;
    this.marks.set(who, much);
    return much >= ENOUGH;
  }
  /** Somebody goes down in here, or something bangs, and everybody looks at that. True: this one is thrown out for it. */
  scene(who: string): boolean {
    const out = this.does(who, "scene");
    this.away = SCENE;
    return out;
  }
  /** 0: nobody minds them. 1: they look at them. 2: once more, and they are out. */
  nerves(who: string): 0 | 1 | 2 {
    const much = this.marks.get(who) ?? 0;
    return much >= NEARLY ? 2 : much >= LOOKS ? 1 : 0;
  }
  /** They look like somebody else now, or were thrown out for it already. */
  forget(who: string) {
    this.marks.delete(who);
  }
}

/** What somebody in a casino sees of all that. */
export interface Watched {
  nerves: 0 | 1 | 2;
  blind: boolean;
  /** Behind a table of blackjack: the hidden card, or -1 when there is none now. Null: they do not stand there. */
  card: number | null;
  /** They told the table already. */
  told: boolean;
}
