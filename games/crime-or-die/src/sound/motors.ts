/** Everything that drives, floats or flies: engines, tyres, horns and sirens. */
import { engine, type Fires, type Hiss, RATE, Tape } from "./dsp";
import { bubbles, deep, hum } from "./soft";
import { type Bank, once, round } from "./sound";

const TAU = Math.PI * 2;

/** Noise that goes on and on. `more`: how much longer than the loop it is, to lay the end over the start. */
function steady(seconds: number, seed: number, ...all: Omit<Hiss, "lasts">[]): Tape {
  const lasts = seconds * 1.4;
  const tape = new Tape(lasts, seed);
  for (const h of all) tape.hiss({ attack: 0.0001, hold: 999, ...h, lasts });
  return tape;
}
/** Gets louder and softer, a whole number of times in the loop. */
function swell(data: Float32Array, times: number, deep: number, sharp = 1): Float32Array {
  for (let i = 0; i < data.length; i++) {
    const wave = 0.5 + 0.5 * Math.sin((Math.PI * 2 * times * i) / data.length);
    data[i] = (data[i] ?? 0) * (1 - deep + deep * wave ** sharp);
  }
  return data;
}

/** How often the engine on a loop fires in a second, for who wants to play it at another speed. */
export const FIRES = {
  carLow: 46,
  carHigh: 120,
  sportLow: 62,
  sportHigh: 170,
  muscleLow: 44,
  muscleHigh: 118,
  diesel: 48,
  bikeLow: 56,
  bikeHigh: 150,
  scooter: 92,
  outboard: 84,
  ship: 15,
  tank: 40,
} as const;
export type MotorLoop = keyof typeof FIRES;

const FOUR = [
  [1, 0],
  [0.84, 0.01],
  [0.95, 0],
  [0.8, -0.01],
] as const;
/** A V8 with a cam: it stumbles, and people pay for that. */
const EIGHT = [
  [1, 0],
  [0.62, 0.09],
  [0.95, -0.04],
  [0.7, 0.05],
  [1, 0],
  [0.55, 0.1],
  [0.85, -0.05],
  [0.75, 0.03],
] as const;
/** Two cylinders that do not fire evenly. */
const TWO = [
  [1, 0],
  [0.86, -0.17],
] as const;

const motor = (name: MotorLoop, how: Omit<Fires, "hertz" | "seconds">, drive: number, cut = 6000) =>
  engine({ seconds: 0.9, hertz: FIRES[name], ...how })
    .drive(drive)
    .through("low", cut, 0.7, true)
    .through("high", 32, 0.7, true);

export const MOTORS = {
  carLow: round(0.3, () =>
    motor(
      "carLow",
      {
        strokes: FOUR,
        pipes: [
          [92, 0.05, 1],
          [184, 0.03, 0.5],
          [410, 0.014, 0.3],
        ],
        knock: [0.25, 1300],
      },
      1.6,
      2600,
    ).finishLoop(),
  ),
  carHigh: round(0.26, () =>
    motor(
      "carHigh",
      {
        strokes: FOUR,
        pipes: [
          [150, 0.02, 1],
          [330, 0.014, 0.7],
          [780, 0.007, 0.4],
        ],
        knock: [0.4, 2100],
      },
      2,
      3800,
    ).finishLoop(),
  ),
  sportLow: round(0.32, () =>
    motor(
      "sportLow",
      {
        strokes: [...FOUR, [0.9, 0], [0.98, 0.01]],
        pipes: [
          [112, 0.04, 1],
          [246, 0.026, 0.8],
          [560, 0.012, 0.5],
        ],
        knock: [0.25, 1900],
      },
      2.2,
      3800,
    ).finishLoop(),
  ),
  sportHigh: round(0.27, () =>
    motor(
      "sportHigh",
      {
        strokes: [...FOUR, [0.9, 0], [0.98, 0.01]],
        pipes: [
          [210, 0.014, 1],
          [520, 0.01, 0.9],
          [1250, 0.005, 0.6],
        ],
        knock: [0.4, 2900],
      },
      2.6,
      5600,
    ).finishLoop(),
  ),
  muscleLow: round(0.4, () =>
    motor(
      "muscleLow",
      {
        strokes: EIGHT,
        pipes: [
          [68, 0.07, 1.2],
          [137, 0.045, 0.8],
          [300, 0.018, 0.5],
        ],
        knock: [0.3, 900],
      },
      2.4,
      2600,
    ).finishLoop(),
  ),
  muscleHigh: round(0.33, () =>
    motor(
      "muscleHigh",
      {
        strokes: EIGHT,
        pipes: [
          [118, 0.026, 1.2],
          [262, 0.018, 0.8],
          [640, 0.009, 0.5],
        ],
        knock: [0.4, 1700],
      },
      2.8,
      4200,
    ).finishLoop(),
  ),
  /** Trucks and buses knock. */
  diesel: round(0.36, () =>
    motor(
      "diesel",
      {
        strokes: [
          [1, 0],
          [0.9, 0.02],
          [0.95, -0.01],
          [0.85, 0],
          [1, 0.01],
          [0.88, -0.02],
        ],
        pipes: [
          [58, 0.06, 1.2],
          [121, 0.04, 0.6],
          [355, 0.01, 0.4],
        ],
        knock: [1.3, 1650],
      },
      1.9,
      3000,
    ).finishLoop(),
  ),
  bikeLow: round(0.3, () =>
    motor(
      "bikeLow",
      {
        strokes: TWO,
        pipes: [
          [98, 0.034, 1],
          [230, 0.02, 0.8],
          [620, 0.01, 0.5],
        ],
        knock: [0.4, 2000],
      },
      2.6,
      4200,
    ).finishLoop(),
  ),
  bikeHigh: round(0.26, () =>
    motor(
      "bikeHigh",
      {
        strokes: TWO,
        pipes: [
          [190, 0.014, 1],
          [560, 0.009, 1],
          [1480, 0.005, 0.7],
        ],
        knock: [0.5, 3200],
      },
      3,
      6500,
    ).finishLoop(),
  ),
  /** A wasp in a tin. */
  scooter: round(0.2, () =>
    motor(
      "scooter",
      {
        strokes: [[1, 0]],
        pipes: [
          [240, 0.011, 1],
          [690, 0.007, 0.9],
          [1650, 0.004, 0.5],
        ],
        knock: [0.5, 2600],
      },
      2.2,
      5200,
    ).finishLoop(),
  ),
  outboard: round(0.3, () =>
    motor(
      "outboard",
      {
        strokes: [
          [1, 0],
          [0.88, 0.01],
          [0.95, -0.01],
        ],
        pipes: [
          [128, 0.024, 1],
          [290, 0.014, 0.6],
          [820, 0.006, 0.3],
        ],
        knock: [0.7, 1100],
      },
      1.9,
      3000,
    ).finishLoop(),
  ),
  ship: round(0.42, () =>
    motor(
      "ship",
      {
        strokes: [
          [1, 0],
          [0.9, 0],
          [0.96, 0],
        ],
        pipes: [
          [41, 0.12, 1.3],
          [83, 0.08, 0.7],
          [190, 0.03, 0.2],
        ],
        knock: [0.5, 500],
      },
      1.6,
      900,
    ).finishLoop(),
  ),
  /** A turbine, and tracks that clank over the street. */
  tank: round(0.46, () =>
    motor(
      "tank",
      {
        strokes: [
          [1, 0],
          [0.8, 0.02],
          [0.92, 0],
          [0.76, -0.02],
          [0.97, 0],
        ],
        pipes: [
          [47, 0.08, 1.3],
          [96, 0.05, 0.8],
          [263, 0.02, 0.3],
          [1430, 0.004, 0.24],
        ],
        knock: [1, 2400],
      },
      2.3,
      3400,
    ).finishLoop(),
  ),
  /** A tram or a train: a motor that sings, and wheels on iron. */
  rails: round(0.3, () => {
    const seconds = 1.5;
    const tape = new Tape(seconds * 1.4, 307);
    for (const [hertz, loud] of [
      [96, 0.5],
      [192, 0.36],
      [576, 0.14],
      [864, 0.08],
    ] as const) {
      tape.tone({ lasts: seconds * 1.4, loud, from: hertz, attack: 0.0001, hold: 999 });
    }
    const wheels = deep(seconds, 311, 1.4, { loud: 0.7, pass: "low", from: 210 });
    // Two axles go over every joint of the rail.
    const joints = new Tape(seconds, 313);
    for (const at of [0.08, 0.21, 0.83, 0.96]) {
      joints.ring({ at, lasts: 0.09, loud: 0.5, notes: [240, 430, 910], spread: 0.03 });
    }
    return new Tape(seconds)
      .lay(tape.loop(seconds, 0.4, true))
      .lay(swell(wheels.loop(seconds, 0.4), 6, 0.35))
      .lay(joints)
      .finishLoop();
  }),
  /** Tyres that roll: a low drone, that goes up with how fast they go. Never a hiss: it is there all the time. */
  rolls: round(0.15, () => {
    const seconds = 2;
    const tyres = hum(seconds, [
      [71, 0.6],
      [106.5, 0.3],
      [142, 0.22],
      [213, 0.07],
    ]);
    const street = deep(seconds, 313, 1.4, { loud: 1, pass: "low", from: 130 }).loop(seconds, 0.5);
    return new Tape(seconds)
      .lay(swell(tyres.data, 6, 0.2))
      .lay(street)
      .finishLoop();
  }),
  /** The bow through the water: it gurgles along the hull. */
  wash: round(0.24, () => {
    const seconds = 3;
    const water = bubbles(seconds, 90, 317, [150, 640], (u) => 0.55 + 0.45 * Math.sin(u * TAU * 5));
    const under = deep(seconds, 319, 1.4, { loud: 1, pass: "low", from: 170 }).loop(seconds, 0.4);
    return new Tape(seconds)
      .lay(water.finish(), 0.8)
      .lay(swell(under, 5, 0.6))
      .finishLoop();
  }),
  skid: round(0.34, () => {
    const tape = steady(
      1.1,
      331,
      { loud: 0.9, pass: "band", from: 760, q: 22 },
      { loud: 0.7, pass: "band", from: 1130, q: 26 },
      { loud: 0.4, pass: "band", from: 1690, q: 24 },
    ).drive(3);
    return swell(tape.loop(1.1), 9, 0.25);
  }),
  /** On rims: iron on the street. */
  rims: round(0.24, () => {
    const tape = steady(
      0.8,
      337,
      { loud: 0.6, pass: "band", from: 1850, q: 26 },
      { loud: 0.6, pass: "band", from: 640, q: 16 },
    );
    return swell(tape.loop(0.8), 11, 0.8, 3);
  }),
  /** A flame out of the exhaust: a roar with a note in it. */
  nitro: round(0.32, () => {
    const roar = steady(
      1,
      347,
      { loud: 0.7, pass: "band", from: 330, q: 7 },
      { loud: 0.5, pass: "band", from: 720, q: 11 },
      { loud: 0.8, pass: "low", from: 170 },
    ).loop(1, 0.7);
    const note = new Tape(1.4);
    for (const [from, loud] of [
      [88, 0.4],
      [132, 0.25],
    ] as const) {
      note.tone({ lasts: 1.4, loud, shape: "saw", from, cut: 900, attack: 0.001, hold: 999 });
    }
    const sings = note.loop(1, 0.5, true);
    return new Tape(1).lay(roar).lay(sings).drive(1.6).finishLoop();
  }),
  /** The starter, and then it runs. */
  start: once(0.3, () => {
    const tape = new Tape(0.95, 349);
    for (let n = 0; n < 5; n++) {
      const at = n * 0.095;
      const turns = { at, lasts: 0.085, loud: 0.5, falls: 2 };
      tape
        .tone({ ...turns, shape: "saw", from: 150, to: 205, cut: 1500 })
        .hiss({ at, lasts: 0.05, loud: 0.3, pass: "band", from: 1500, q: 2 });
    }
    return tape
      .tone({
        ...{ at: 0.47, lasts: 0.45, loud: 1, shape: "saw", from: 135, to: 52 },
        ...{ bends: 1.6, cut: 900, attack: 0.02, falls: 2.5 },
      })
      .hiss({ at: 0.47, lasts: 0.3, loud: 0.5, pass: "low", from: 900, to: 260, attack: 0.02 })
      .drive(1.6)
      .finish();
  }),
  /** Air brakes. */
  hissing: once(0.2, () =>
    new Tape(0.7, 353)
      .hiss({ lasts: 0.55, loud: 1, pass: "high", from: 2400, attack: 0.02, falls: 3 })
      .hiss({ at: 0.55, lasts: 0.05, loud: 0.5, pass: "band", from: 1300 })
      .finish(),
  ),

  // Horns. Every one of them goes on for as long as somebody leans on it.
  horn: round(0.34, () => horn([392, 494], 2600)),
  hornSmall: round(0.24, () => horn([620, 784], 3400)),
  hornBig: round(0.46, () => horn([164, 206, 246], 1500)),
  hornShip: round(0.62, () => horn([78, 117], 620)),

  // Sirens.
  police: round(0.2, () => wail(2.4, 620, 1240, "sine", 4100)),
  /** The one that says: out of the way, now. */
  yelp: round(0.2, () => wail(0.36, 680, 1320, "sine", 4100)),
  ambulance: round(0.2, () => {
    const seconds = 1;
    const tape = new Tape(seconds, 359);
    for (const [k, hertz] of [960, 720].entries()) {
      const own = { at: k * 0.5, lasts: 0.5, attack: 0.012, hold: 0.47, falls: 1 };
      tape
        .tone({ ...own, loud: 0.7, shape: "triangle", from: hertz })
        .tone({ ...own, loud: 0.24, shape: "square", from: hertz, cut: 3000 });
    }
    return tape.finishLoop();
  }),
  brigade: round(0.22, () => wail(4, 340, 880, "saw", 1900)),

  /** A helicopter: air in pieces, and a turbine far above it. */
  rotor: round(0.5, () => chops(11, 320, 0.05)),
  gunship: round(0.62, () => chops(14, 230, 0.09)),
  /** An airliner that comes over. */
  jet: round(0.4, () =>
    steady(
      3,
      367,
      { loud: 1, pass: "low", from: 170 },
      { loud: 0.3, pass: "band", from: 410, q: 9 },
      { loud: 0.1, pass: "band", from: 2300, q: 40 },
    ).loop(3),
  ),
} as const satisfies Bank;

function horn(notes: readonly number[], cut: number): Float32Array {
  // As long as all notes need to fit a whole number of times.
  const seconds = 0.5;
  const tape = new Tape(seconds * 1.4, 373);
  for (const hertz of notes) {
    const from = Math.round(hertz * seconds) / seconds;
    const own = { lasts: seconds * 1.4, attack: 0.0001, hold: 999, from };
    tape
      .tone({ ...own, loud: 0.6, shape: "saw", cut })
      .tone({ ...own, loud: 0.3, shape: "square", cut: cut * 0.7 });
  }
  return tape.drive(1.7).loop(seconds, 0.9, true);
}

function wail(seconds: number, low: number, high: number, shape: "sine" | "saw", cut: number) {
  const tape = new Tape(seconds, 379);
  const { data } = tape;
  /** The pitch goes up quickly and comes down slowly, and what it adds up to is a whole number of waves. */
  const pitch = (u: number) => {
    const up = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6;
    return low * (high / low) ** (0.5 - 0.5 * Math.cos(Math.PI * up));
  };
  let whole = 0;
  for (let i = 0; i < data.length; i++) whole += pitch(i / data.length) / RATE;
  const fit = Math.round(whole) / whole;
  let phase = 0;
  for (let i = 0; i < data.length; i++) {
    phase += (pitch(i / data.length) * fit) / RATE;
    const at = phase * Math.PI * 2;
    // A horn is no pure tone: it has everything above it as well, softer and softer.
    const more = shape === "saw" ? [0.6, 0.45, 0.35, 0.28, 0.2] : [0.34, 0.3, 0.08, 0.1];
    data[i] = more.reduce((sum, part, k) => sum + part * Math.sin(at * (k + 2)), Math.sin(at));
  }
  return tape.drive(1.4).through("low", cut, 0.7, true).finishLoop();
}

function chops(every: number, low: number, turbine: number): Float32Array {
  const seconds = Math.round(every) / every;
  const blades = Math.round(every * seconds);
  const tape = steady(seconds, 383, { loud: 1, pass: "low", from: low, q: 1.2 });
  const { data } = new Tape(seconds).lay(tape.loop(seconds, 0.9));
  for (let i = 0; i < data.length; i++) {
    const u = ((i / data.length) * blades) % 1;
    data[i] = (data[i] ?? 0) * (0.12 + 0.88 * (1 - u) ** 2.2 * Math.min(1, u * 12));
  }
  const out = new Tape(seconds).lay(data);
  const own = { lasts: seconds, loud: turbine, attack: 0, hold: 999 };
  const fits = (hertz: number) => Math.round(hertz * seconds) / seconds;
  out.tone({ ...own, from: fits(1210) }).tone({ ...own, from: fits(1815), loud: turbine * 0.6 });
  return out.drive(1.6).finishLoop();
}
