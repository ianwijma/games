//! What can lie around, and what stands still. And what it takes to turn each of them.
use crate::math::*;

pub const G: f32 = 981.0;

/// Whole sizes, with the round edges.
#[derive(Clone, Copy, Debug)]
pub enum Shape {
    Ball { r: f32 },
    Block { size: V3, r: f32 },
    /// Its own y goes from the bottom to the top. `hollow`: all of its weight is in its skin, with a bottom and a top.
    Can { high: f32, wide: f32, r: f32, hollow: bool },
}
#[derive(Clone, Copy, Debug)]
pub struct Thing {
    pub shape: Shape,
    /// Gram.
    pub mass: f32,
    /// Two things together: the root of the one times the other.
    pub grip: f32,
    /// How much of its speed it gets back. Two things together: the highest of the two.
    pub bounce: f32,
    /// What holds back rolling and spinning, as a part of its size. 0 for what is hard.
    pub rolls: f32,
}
/// Never moves. It may be turned.
#[derive(Clone, Copy, Debug)]
pub struct Still {
    pub block: Block,
    pub grip: f32,
    pub bounce: f32,
}

/// A ball in the world.
#[derive(Clone, Copy, Debug)]
pub struct Ball {
    pub at: V3,
    pub r: f32,
}
/// A block in the world: a core with sharp edges, and `r` around it everywhere.
#[derive(Clone, Copy, Debug)]
pub struct Block {
    pub at: V3,
    /// Which way its sides look: three unit vectors, square to each other.
    pub axes: [V3; 3],
    /// Half the size of the core.
    pub half: [f32; 3],
    pub r: f32,
}
impl Block {
    /// `size` is the whole of it, with the round edges.
    pub fn new(at: V3, size: V3, r: f32, turn: Quat) -> Block {
        let half = [size.x, size.y, size.z].map(|s| (s * 0.5 - r).max(0.0));
        Block { at, axes: turn.mat().0, half, r }
    }
    /// Corner 0 to 7 of the core. Bit `k` says at which end of axis `k` it is.
    pub fn corner(&self, n: usize) -> V3 {
        (0..3).fold(self.at, |p, k| p + self.axes[k] * if n >> k & 1 == 1 { self.half[k] } else { -self.half[k] })
    }
    /// Half the straight box around it, whichever way it is turned.
    pub fn wide(&self) -> V3 {
        (0..3).fold(V3::all(self.r), |w, k| {
            let a = self.axes[k];
            w + v3(a.x.abs(), a.y.abs(), a.z.abs()) * self.half[k]
        })
    }
}

/// A can in the world: a core with sharp edges, and `r` around it everywhere, so its rim is round.
#[derive(Clone, Copy, Debug)]
pub struct Can {
    pub at: V3,
    /// From its bottom to its top, and a direction square to that which turns along with it.
    pub axis: V3,
    pub side: V3,
    /// Half the height and half the width of the core.
    pub half: f32,
    pub wide: f32,
    pub r: f32,
}
impl Can {
    /// `wide` and `high` are the whole of it, with the round rim.
    pub fn new(at: V3, wide: f32, high: f32, r: f32, turn: Quat) -> Can {
        let m = turn.mat().0;
        Can { at, axis: m[1], side: m[0], half: high * 0.5 - r, wide: wide * 0.5 - r, r }
    }
    /// The middle of its bottom (-1) or its top (1).
    pub fn middle(&self, end: f32) -> V3 {
        self.at + self.axis * (self.half * end)
    }
    /// How far the core sticks out from its middle.
    pub fn core(&self) -> f32 {
        (self.half * self.half + self.wide * self.wide).sqrt()
    }
    /// Half the straight box around it, whichever way it is turned.
    pub fn around(&self) -> V3 {
        let one = |a: f32| a.abs() * self.half + (1.0 - a * a).max(0.0).sqrt() * self.wide + self.r;
        v3(one(self.axis.x), one(self.axis.y), one(self.axis.z))
    }
}

impl Thing {
    /// What it takes to turn it about its own x, y and z.
    pub fn inertia(&self) -> V3 {
        match self.shape {
            Shape::Ball { r } => V3::all(0.4 * self.mass * r * r),
            // As if its edges were sharp.
            Shape::Block { size, .. } => {
                let (x, y, z) = (size.x * size.x, size.y * size.y, size.z * size.z);
                v3(y + z, x + z, x + y) * (self.mass / 12.0)
            }
            Shape::Can { high: h, wide, hollow, .. } => {
                let (m, r) = (self.mass, wide * 0.5);
                if !hollow {
                    let across = m * (r * r / 4.0 + h * h / 12.0);
                    return v3(across, m * r * r / 2.0, across);
                }
                // The side, and two round plates.
                let (side, lid) = (2.0 * r * h, r * r);
                let k = m / (side + 2.0 * lid);
                let (side, lids) = (side * k, 2.0 * lid * k);
                let across = side * (r * r / 2.0 + h * h / 12.0) + lids * (r * r / 4.0 + h * h / 4.0);
                v3(across, side * r * r + lids * r * r / 2.0, across)
            }
        }
    }
    /// How far it sticks out from its middle.
    pub fn reach(&self) -> f32 {
        match self.shape {
            Shape::Ball { r } => r,
            Shape::Block { size, r } => (size * 0.5 - V3::all(r)).len() + r,
            Shape::Can { high, wide, r, .. } => v3(high * 0.5 - r, wide * 0.5 - r, 0.0).len() + r,
        }
    }
}

/// Something came against something, at a place where it did not touch before.
#[derive(Clone, Copy, Debug)]
pub struct Knock {
    /// How fast they came together there, in cm/s.
    pub speed: f32,
    pub at: V3,
    pub a: usize,
    pub b: Other,
}
/// The other one: a thing, or something that stands still. Both by their number.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Other {
    Thing(usize),
    Still(usize),
}
