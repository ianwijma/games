//! What can lie around, and what stands still. And what it takes to turn each of them.
use crate::math::*;

pub const G: f32 = 981.0;

/// Whole sizes, with the round edges.
#[derive(Clone, Copy, Debug)]
pub enum Shape {
    Ball { r: f32 },
    Block { size: V3, r: f32 },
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
        }
    }
    /// How far it sticks out from its middle.
    pub fn reach(&self) -> f32 {
        match self.shape {
            Shape::Ball { r } => r,
            Shape::Block { size, r } => (size * 0.5 - V3::all(r)).len() + r,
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
