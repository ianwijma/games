//! The dispensers: a pile that stands up on a side wall, and a spring behind it. The front one is thrown
//! into the machine, every time a little harder or softer, so nobody can say where it lands.
//!
//! All of it is beside the table and nothing hangs over it: a player always sees all chips.
//!
//! They do not care what they throw: a card, a chip or a prize of the game. It has to be flat, and it
//! stands on its long side.

use super::Led;
use crate::math::*;
use crate::world::GRAVITY;

/// The pile stands this steep (radians, 0 is flat), and leans away from the table.
pub const SLOPE: f32 = 1.26;
/// The edge it stands on: just outside the side wall, this high, and beside the middle of the shelf.
const OUT: f32 = 0.05;
const HIGH: f32 = 8.2;
const Z: f32 = 0.0;
/// Pictures between two from the same side.
const NEXT: u8 = 7;
/// How hard it is thrown (cm/s): to the middle, up, and along the wall.
const IN: (f32, f32) = (38.0, 105.0);
const UP: (f32, f32) = (35.0, 60.0);
const ALONG: f32 = 28.0;
/// It falls over to the middle (radians a second), and spins like a card that is dealt.
const TIPS: (f32, f32) = (5.0, 10.0);
const SPINS: f32 = 7.0;

struct Going {
    i: u32,
    /// -1 on the left, 1 on the right.
    side: f32,
    /// Half its size.
    h: V3,
    pos: V3,
    q: Quat,
    v: V3,
    w: V3,
    /// Pictures until it is thrown, once it is at the front. None: it is in the air.
    wait: Option<u8>,
}

pub struct Dispensers {
    pub has: [bool; 2],
    half_w: f32,
    on: Vec<Going>,
}

impl Dispensers {
    pub fn new(has: [bool; 2], half_w: f32) -> Dispensers {
        Dispensers { has, half_w, on: vec![] }
    }
    /// The middle of the edge that the front one stands on.
    pub fn foot(&self, side: f32) -> V3 {
        v3(side * (self.half_w + OUT), HIGH, Z)
    }
    /// How something that lies flat with its face up has to turn to stand in the pile.
    pub fn turn(side: f32) -> Quat {
        Quat::axis_angle(v3(0.0, 0.0, 1.0), side * SLOPE)
    }

    /// The front one of the pile, turned as `q`. It waits there until the one before it is gone. Gives
    /// back where it is.
    pub fn enter(&mut self, i: u32, side: f32, h: V3, q: Quat) -> V3 {
        let (sin, cos) = (libm::sinf(SLOPE), libm::cosf(SLOPE));
        let pos = self.foot(side) + v3(side * cos, sin, 0.0) * h.x - v3(-side * sin, cos, 0.0) * h.y;
        self.on.push(Going { i, side, h, pos, q, v: V3::ZERO, w: V3::ZERO, wait: Some(0) });
        pos
    }
    /// Something that was in the pile or in the air when the table was saved.
    pub fn put(&mut self, i: u32, at: V3, q: Quat, v: V3, w: V3, h: V3) {
        let side = if at.x < 0.0 { -1.0 } else { 1.0 };
        self.on.push(Going { i, side, h, pos: at, q, v, w, wait: (v.len2() < 1.0).then_some(0) });
    }

    /// One picture. What is past the wall with its whole size is free: from there it can hit the chips.
    pub fn step(&mut self, dt: f32, rng: &mut Rng, led: &mut Vec<Led>) {
        let mut first = [true; 2];
        for g in &mut self.on {
            let mine = &mut first[(g.side > 0.0) as usize];
            let at_front = std::mem::replace(mine, false);
            let mut free = false;
            match g.wait {
                Some(0) if at_front => {
                    g.wait = None;
                    g.v = v3(-g.side * rng.range(IN.0, IN.1), rng.range(UP.0, UP.1), rng.range(-ALONG, ALONG));
                    g.w = v3(0.0, 0.0, -g.side * rng.range(TIPS.0, TIPS.1));
                }
                Some(n) if at_front => g.wait = Some(n - 1),
                Some(_) => {}
                None => {
                    g.v.y += GRAVITY * dt;
                    g.pos += g.v * dt;
                    g.q = g.q.spin(g.w * dt);
                    let (x, y, z) = g.q.axes();
                    let wide = g.h.x * x.x.abs() + g.h.y * y.x.abs() + g.h.z * z.x.abs();
                    // With room for the spin that it gets now, or a corner would go through the wall.
                    free = g.pos.x * g.side + wide + g.h.z * SPINS * dt < self.half_w - 0.05;
                }
            }
            if free {
                g.w.y += rng.range(-SPINS, SPINS);
            }
            led.push(Led { i: g.i, pos: g.pos, v: g.v, w: g.w, free });
        }
        // The next one of that side gets to the front, and waits for a moment.
        for l in led.iter().filter(|l| l.free) {
            let Some(at) = self.on.iter().position(|g| g.i == l.i) else { continue };
            let side = self.on.remove(at).side;
            if let Some(next) = self.on.iter_mut().find(|g| g.side == side && g.wait.is_some()) {
                next.wait = Some(NEXT);
            }
        }
    }
}
