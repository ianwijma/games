//! The pin board: a short board between the slot and the shelf. A chip slides down it on its flat side
//! and bounces off the pins, so nobody can say where it comes down.
//!
//! A chip here can only go over the board, so it is a circle in a flat plane. That is far less work
//! than a chip among others. This is the one place where something bounces: steel pins, and nothing
//! lies on the chip.

use super::Led;
use crate::machine::{chip_h, CHIP_R};
use crate::math::*;
use crate::world::{Knock, With, GRAVITY};

/// The board leans back this far from upright (radians): a player looks down on it.
pub const LEAN: f32 = 0.6;
/// Its lower edge: how high, and how far in front of the back wall.
const LOW: f32 = 8.4;
const AHEAD: f32 = 2.4;
pub const PIN_R: f32 = 0.17;
/// From pin to pin in a row, and from row to row. Every way through is wider than a chip, or it would
/// stay there: `check pins` looks at that.
const APART: f32 = 3.75;
const ROW: f32 = 2.45;
/// The lowest row, above the edge. And the slot, above the highest row.
const FIRST: f32 = 2.0;
const ENTRY: f32 = 2.4;
/// More rows than this is no short board.
pub const MOST_ROWS: usize = 8;

/// How much of its speed a chip keeps when it hits a pin. Slower than `DEAD` (cm/s) it keeps nothing.
const BOUNCE: f32 = 0.55;
const DEAD: f32 = 10.0;
const GRIP: f32 = 0.2;
/// The way it bounces is off by this much (radians) at most. A real chip wobbles and has a worn rim, and
/// this is a bit more than that, on purpose: the board is short. Without it, some places in the slot
/// send 85% of the chips to the same spot, and `check pins` says 33% at most with it.
const WOBBLE: f32 = 0.6;
/// Sliding over the board takes this off its speed, cm/s every second.
const DRAG: f32 = 130.0;
/// Small steps in a picture.
const SUBS: usize = 8;
/// A chip that did not come lower for this many pictures gets a push.
const STUCK: u8 = 30;
/// It leaves the edge a little loose: this much spin (radians a second) at most.
const TUMBLE: f32 = 5.0;

/// A chip on the pins: how far to the right, and how far up the board from its lower edge.
#[derive(Clone, Copy)]
pub struct Slider {
    pub i: u32,
    pub x: f32,
    pub up: f32,
    /// Half as wide as it is.
    pub r: f32,
    vx: f32,
    vup: f32,
    /// Its spin on the board, against the clock.
    w: f32,
    low: f32,
    stuck: u8,
}

pub struct Pins {
    pub at: Vec<(f32, f32)>,
    pub on: Vec<Slider>,
    /// Where a chip comes out of the slot, above the edge.
    pub start: f32,
    half_w: f32,
    /// The middle of its lower edge, and the ways up the board and out of it.
    pub edge: V3,
    up: V3,
    out: V3,
}

impl Pins {
    /// `chips`: half as wide as the smallest one and the widest one that come here.
    pub fn new(half_w: f32, back: f32, rows: usize, chips: (f32, f32)) -> Pins {
        // For wider chips the ways between the pins are as much wider as those are. Then there is less
        // room for rows: a game with wide chips takes fewer of them.
        let more = chips.1 - CHIP_R;
        let way = (APART * APART * 0.25 + ROW * ROW).sqrt();
        // Whole steps from wall to wall, and every other row stands half a step further. Its outer pins
        // would be half a step from the wall, and a chip stays there: too narrow to go through. So they
        // stand closer to the wall than the middle of any chip can come, and push it back in.
        let steps = (half_w * 2.0 / (APART * (1.0 + 2.0 * more / way))).round() as usize;
        let apart = half_w * 2.0 / steps as f32;
        let next = if more > 0.0 { ((way + 2.0 * more).powi(2) - apart * apart * 0.25).sqrt() } else { ROW };
        // Among wider chips a small one that comes along the wall has to touch them as well.
        let last = half_w - chips.0 + if more > 0.0 { 0.05 } else { 0.2 };
        let mut at = vec![];
        for row in 0..rows {
            let up = FIRST + row as f32 * next;
            if row % 2 == 0 {
                at.extend((0..=steps).map(|k| (-half_w + k as f32 * apart, up)));
            } else {
                at.push((-last, up));
                at.extend((1..steps - 1).map(|k| (-half_w + (k as f32 + 0.5) * apart, up)));
                at.push((last, up));
            }
        }
        let (s, c) = (libm::sinf(LEAN), libm::cosf(LEAN));
        let start = FIRST + (rows.max(1) - 1) as f32 * next + ENTRY + more;
        Pins { at, on: vec![], start, half_w, edge: v3(0.0, LOW, back + AHEAD), up: v3(0.0, c, -s), out: v3(0.0, s, c) }
    }

    /// The middle of a usual chip that lies on the board here.
    pub fn place(&self, x: f32, up: f32) -> V3 {
        self.lies(x, up, CHIP_R)
    }
    /// And of one that is `r` wide, half of it: a wider one is thicker.
    fn lies(&self, x: f32, up: f32, r: f32) -> V3 {
        self.edge + self.up * up + self.out * chip_h(r) + v3(x, 0.0, 0.0)
    }
    /// Its turn: flat on the board.
    pub fn flat(&self) -> Quat {
        Quat::axis_angle(v3(1.0, 0.0, 0.0), std::f32::consts::FRAC_PI_2 - LEAN)
    }

    /// A chip out of the slot, and where it is then. When there is still one in the way, it comes in
    /// above that one.
    pub fn enter(&mut self, i: u32, r: f32, x: f32) -> V3 {
        let x = x.clamp(r - self.half_w, self.half_w - r);
        let mut up = self.start;
        for o in &self.on {
            let (dx, wide) = (o.x - x, o.r + r);
            if dx.abs() < wide {
                up = up.max(o.up + (wide * wide - dx * dx).sqrt());
            }
        }
        let at = self.lies(x, up, r);
        self.put(i, r, at, V3::ZERO, V3::ZERO);
        at
    }
    /// A chip that is on the board already: out of a save.
    pub fn put(&mut self, i: u32, r: f32, at: V3, v: V3, w: V3) {
        let up = (at - self.edge).dot(self.up);
        self.on.push(Slider { i, x: at.x, up, r, vx: v.x, vup: v.dot(self.up), w: w.dot(self.out), low: up, stuck: 0 });
    }

    /// One picture. Who passes the edge with its middle is free.
    pub fn step(&mut self, dt: f32, rng: &mut Rng, led: &mut Vec<Led>, knocks: &mut Vec<Knock>) {
        let h = dt / SUBS as f32;
        for _ in 0..SUBS {
            for k in 0..self.on.len() {
                self.slide(k, h, rng, knocks);
            }
            // Twice: in a full board a push goes on to the next chip.
            self.meet();
            self.meet();
        }
        for s in &mut self.on {
            s.stuck = if s.up < s.low - 0.05 { 0 } else { s.stuck + 1 };
            s.low = s.low.min(s.up);
            if s.stuck > STUCK {
                s.stuck = 0;
                s.vx += rng.range(25.0, 45.0) * if rng.next() < 0.5 { -1.0 } else { 1.0 };
            }
        }
        for s in &self.on {
            let free = s.up <= 0.0;
            let mut w = self.out * s.w;
            if free {
                w += v3(rng.range(-TUMBLE, TUMBLE), 0.0, 0.0) + self.up * rng.range(-TUMBLE, TUMBLE);
            }
            led.push(Led { i: s.i, pos: self.lies(s.x, s.up, s.r), v: v3(s.vx, 0.0, 0.0) + self.up * s.vup, w, free });
        }
        self.on.retain(|s| s.up > 0.0);
    }

    /// Down the board, against the pins and the walls.
    fn slide(&mut self, k: usize, h: f32, rng: &mut Rng, knocks: &mut Vec<Knock>) {
        let mut s = self.on[k];
        s.vup += GRAVITY * self.up.y * h;
        let fast = (s.vx * s.vx + s.vup * s.vup).sqrt();
        let keep = 1.0 - (DRAG * h / fast.max(1e-6)).min(1.0);
        s.vx *= keep;
        s.vup *= keep;
        s.x += s.vx * h;
        s.up += s.vup * h;
        for &(px, pup) in &self.at {
            let (dx, dup, reach) = (s.x - px, s.up - pup, s.r + PIN_R);
            let far2 = dx * dx + dup * dup;
            if far2 < reach * reach {
                let far = far2.sqrt().max(1e-4);
                let speed = s.hit(dx / far, dup / far, reach - far);
                if speed > DEAD {
                    knocks.push(Knock { at: self.place(px, pup), speed, a: s.i, with: With::Pin });
                    let a = rng.range(-WOBBLE, WOBBLE);
                    let (sin, cos) = (libm::sinf(a), libm::cosf(a));
                    (s.vx, s.vup) = (s.vx * cos - s.vup * sin, s.vx * sin + s.vup * cos);
                }
            }
        }
        for side in [-1.0f32, 1.0] {
            let deep = side * s.x + s.r - self.half_w;
            if deep > 0.0 {
                s.hit(-side, 0.0, deep);
            }
        }
        self.on[k] = s;
    }

    /// Chips against each other. They share it, and the heavier one gives way less.
    fn meet(&mut self) {
        for b in 1..self.on.len() {
            let (first, rest) = self.on.split_at_mut(b);
            let b = &mut rest[0];
            for a in first {
                let wide = a.r + b.r;
                let (heavy_a, heavy_b) = (a.r * a.r, b.r * b.r);
                let (part_a, part_b) = (heavy_b / (heavy_a + heavy_b), heavy_a / (heavy_a + heavy_b));
                let (dx, dup) = (a.x - b.x, a.up - b.up);
                let far2 = dx * dx + dup * dup;
                if far2 >= wide * wide {
                    continue;
                }
                let far = far2.sqrt().max(1e-4);
                let (nx, nup, deep) = (dx / far, dup / far, wide - far);
                a.x += nx * (deep * part_a);
                a.up += nup * (deep * part_a);
                b.x -= nx * (deep * part_b);
                b.up -= nup * (deep * part_b);
                let towards = (b.vx - a.vx) * nx + (b.vup - a.vup) * nup;
                if towards > 0.0 {
                    let back = 1.0 + if towards > DEAD { BOUNCE * 0.5 } else { 0.0 };
                    let (ja, jb) = (towards * part_a * back, towards * part_b * back);
                    a.vx += nx * ja;
                    a.vup += nup * ja;
                    b.vx -= nx * jb;
                    b.vup -= nup * jb;
                }
            }
        }
    }
}

impl Slider {
    /// Against something that does not give way, `deep` inside it. (nx, nup) points away from it. Gives
    /// back how fast it came.
    fn hit(&mut self, nx: f32, nup: f32, deep: f32) -> f32 {
        self.x += nx * deep;
        self.up += nup * deep;
        let towards = -(self.vx * nx + self.vup * nup);
        if towards <= 0.0 {
            return 0.0;
        }
        let push = towards * (1.0 + if towards > DEAD { BOUNCE } else { 0.0 });
        // Its rim rubs, and that makes it spin. A flat round chip spins half as heavy as it is.
        let (tx, tup) = (-nup, nx);
        let rub = (-(self.vx * tx + self.vup * tup - self.w * self.r) / 3.0).clamp(-GRIP * push, GRIP * push);
        self.vx += nx * push + tx * rub;
        self.vup += nup * push + tup * rub;
        self.w -= 2.0 * rub / self.r;
        towards
    }
}
