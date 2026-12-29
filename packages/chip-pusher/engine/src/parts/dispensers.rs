//! The dispensers: a pile on a side wall, and a slide from there down to the table. The lowest one of the
//! pile is pushed out, slides down and falls on the chips.
//!
//! They do not care what it is: a card, a chip or a prize of the game. It has to be flat, and its short
//! side goes first.

use super::Led;
use crate::math::*;

/// The slide goes down this steep (radians).
pub const SLOPE: f32 = 0.61;
/// Where the pile ends and the slide begins: so far in from the side wall, so high, and over the
/// middle of the shelf.
const IN: f32 = 1.7;
const HIGH: f32 = 8.8;
const Z: f32 = 0.0;
/// A roller pushes it out from under the others at this speed (cm/s), until half of it hangs out. Then
/// it slides by itself, faster by this much every second.
const FEED: f32 = 16.0;
const SLIDES: f32 = 400.0;
/// It leaves a little askew: this much spin (radians a second) at most.
const TUMBLE: f32 = 1.2;

/// On its way: how far its front edge is past the pile.
struct Going {
    i: u32,
    /// -1 on the left, 1 on the right.
    side: f32,
    past: f32,
    v: f32,
    /// How long it is that way, and half its thickness.
    long: f32,
    thick: f32,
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
    /// The middle of the edge where the pile ends and the slide begins.
    pub fn lip(&self, side: f32) -> V3 {
        v3(side * (self.half_w - IN), HIGH, Z)
    }
    /// How something that lies flat with its face up has to turn to lie on the slide.
    pub fn turn(side: f32) -> Quat {
        Quat::axis_angle(v3(0.0, 0.0, 1.0), side * SLOPE)
    }
    fn down(side: f32) -> V3 {
        v3(-side * libm::cosf(SLOPE), -libm::sinf(SLOPE), 0.0)
    }
    fn place(&self, g: &Going) -> V3 {
        let out = v3(-g.side * libm::sinf(SLOPE), libm::cosf(SLOPE), 0.0);
        self.lip(g.side) + Self::down(g.side) * (g.past - g.long * 0.5) + out * g.thick
    }

    /// Something from the bottom of the pile. It waits there until the one before it is gone. `h`: half
    /// its size. Gives back where it is.
    pub fn enter(&mut self, i: u32, side: f32, h: V3) -> V3 {
        let g = Going { i, side, past: 0.0, v: FEED, long: h.x * 2.0, thick: h.y };
        let at = self.place(&g);
        self.on.push(g);
        at
    }
    /// Something that was on its way when the table was saved.
    pub fn put(&mut self, i: u32, at: V3, v: V3, h: V3) {
        let side = if at.x < 0.0 { -1.0 } else { 1.0 };
        let past = (at - self.lip(side)).dot(Self::down(side)) + h.x;
        self.on.push(Going { i, side, past: past.max(0.0), v: v.len().max(FEED), long: h.x * 2.0, thick: h.y });
    }

    /// One picture. What has left the pile with its whole length is free.
    pub fn step(&mut self, dt: f32, rng: &mut Rng, led: &mut Vec<Led>) {
        let mut busy = [false; 2];
        for k in 0..self.on.len() {
            let g = &mut self.on[k];
            let mine = &mut busy[(g.side > 0.0) as usize];
            let goes = !*mine;
            *mine = true;
            if goes {
                if g.past > g.long * 0.5 {
                    g.v += SLIDES * dt;
                }
                g.past += g.v * dt;
            }
            let g = &self.on[k];
            let free = g.past >= g.long;
            let w = if free { v3(0.0, rng.range(-TUMBLE, TUMBLE), 0.0) } else { V3::ZERO };
            led.push(Led { i: g.i, pos: self.place(g), v: if goes { Self::down(g.side) * g.v } else { V3::ZERO }, w, free });
        }
        self.on.retain(|g| g.past < g.long);
    }
}
