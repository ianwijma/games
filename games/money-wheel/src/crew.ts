/** The computer players: who they are, how long they dare, and how well they aim. Pure. */

export interface Guest {
  name: string;
  /** What you can read about them, and what is true. */
  habit: string;
  /** 1 weighs exactly what staying on is worth. Less gets off early, and more stays on. */
  nerve: number;
  /** So many wedges they are off, mostly. */
  aim: number;
}

export const CREW: readonly Guest[] = [
  { name: "Bettina", habit: "Off before it gets warm", nerve: 0.5, aim: 3 },
  { name: "Joost", habit: "Counts the red ones", nerve: 1, aim: 2.4 },
  { name: "Amir", habit: "One more. Always one more", nerve: 2.6, aim: 4 },
  { name: "Fenna", habit: "Takes the first good offer", nerve: 0.65, aim: 2 },
  { name: "Oskar", habit: "Closes his eyes", nerve: 1.9, aim: 6 },
  { name: "Lin", habit: "Knows this wheel by heart", nerve: 0.95, aim: 1.4 },
  { name: "Wout", habit: "Never happy with enough", nerve: 2.2, aim: 3.4 },
  { name: "Marta", habit: "Had a wheel at the fair", nerve: 1.1, aim: 1.2 },
  { name: "Senna", habit: "Says nothing, and stays", nerve: 1.6, aim: 2.8 },
  { name: "Kees", habit: "Swings with both hands", nerve: 1.3, aim: 5 },
  { name: "Yara", habit: "Only looks at the gold", nerve: 1.5, aim: 2.2 },
  { name: "Boris", habit: "Afraid of red", nerve: 0.4, aim: 4.4 },
  { name: "Nell", habit: "A little is a lot", nerve: 0.7, aim: 3.2 },
  { name: "Tijn", habit: "Has a feeling about this one", nerve: 1.8, aim: 4.2 },
  { name: "Olga", habit: "Works it out on paper", nerve: 1, aim: 1.8 },
  { name: "Dex", habit: "Will not be the first to go", nerve: 1.4, aim: 3.6 },
  { name: "Hanne", habit: "Cheers for everybody", nerve: 1.2, aim: 3 },
  { name: "Pavel", habit: "Everything or nothing", nerve: 3, aim: 2.6 },
  { name: "Roos", habit: "Goes when it is still fun", nerve: 0.8, aim: 2.6 },
];
