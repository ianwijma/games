//! The lift: a round place in the table that comes up with a tower on it. What lay there goes up as well,
//! on the head of the tower, and slides off or stays. So nothing has to make room, and nothing is gone.
//!
//! The chips of the tower stand under the table until they are up: the world does not touch them. What
//! pushes the pile is a few straight blocks, as wide as the tower where it is round. They stand in the
//! table when nothing comes, and there they touch nobody.

use crate::math::*;
use crate::world::{Block, World};

/// How fast it comes up, cm/s.
const SPEED: f32 = 3.0;
/// Where the top of the blocks waits, under the table.
const DOWN: f32 = -1.0;
/// Half of the sides of a few blocks that together are nearly round, for a circle of 1. With fewer of them,
/// chips of the pile lie where the tower is going to stand free, and get pressed into it.
const ROUND: [(f32, f32); 5] = [(1.0, 0.21), (0.89, 0.5), (0.72, 0.72), (0.5, 0.89), (0.21, 1.0)];
/// And one more for what stands on the tower.
const TOP: usize = ROUND.len();

struct Rise {
    /// Who goes up, and where they are when it is done.
    on: Vec<(usize, V3)>,
    /// How far it still has to go.
    left: f32,
    /// So many of the blocks go along.
    blocks: usize,
}

pub struct Lift {
    /// The middle of its place on the table.
    pub at: V3,
    blocks: [usize; TOP + 1],
    rise: Option<Rise>,
}

impl Lift {
    pub fn new(world: &mut World, at: V3, mu: f32) -> Lift {
        let blocks = [0; TOP + 1].map(|_| {
            world.blocks.push(Block { c: at + v3(0.0, DOWN - 1.0, 0.0), h: v3(0.5, 1.0, 0.5), v: V3::ZERO, mu, driven: false });
            world.blocks.len() - 1
        });
        Lift { at, blocks, rise: None }
    }
    pub fn busy(&self) -> bool {
        self.rise.is_some()
    }

    /// Goes up with these, `(who, where it stands in the end)`: a tower with this radius and this high, and
    /// something with half this size on it.
    pub fn go(&mut self, world: &mut World, on: Vec<(usize, V3)>, radius: f32, high: f32, top: Option<V3>) {
        let left = high + top.map_or(0.0, |h| 2.0 * h.y);
        let mut set = |k: usize, h: V3, end: f32| {
            let block = &mut world.blocks[self.blocks[k]];
            block.h = h;
            block.c = self.at + v3(0.0, end - left - h.y, 0.0);
        };
        for (k, (x, z)) in ROUND.into_iter().enumerate() {
            set(k, v3(x * radius, high * 0.5 + 1.0, z * radius), high);
        }
        if let Some(h) = top {
            set(TOP, v3(h.x, h.y + 0.5, h.z), high + 2.0 * h.y);
        }
        self.rise = Some(Rise { on, left, blocks: TOP + top.is_some() as usize });
    }

    /// It was on its way already, and has only this far to go.
    pub fn skip(&mut self, world: &mut World, left: f32) {
        let Some(rise) = &mut self.rise else { return };
        let done = rise.left - left;
        rise.left = left;
        for &k in &self.blocks[..rise.blocks] {
            world.blocks[k].c.y += done;
        }
    }

    /// Before the world takes a step: the blocks go up in it. Gives back how far from the middle things have
    /// to be awake.
    pub fn push(&mut self, world: &mut World) -> Option<f32> {
        let rise = self.rise.as_ref()?;
        let mut wide = 0.0f32;
        for &k in &self.blocks[..rise.blocks] {
            let block = &mut world.blocks[k];
            block.v = v3(0.0, SPEED, 0.0);
            wide = wide.max(block.h.x.hypot(block.h.z));
        }
        Some(wide)
    }

    /// And after it: the tower goes as far. When it is up, gives back who is free from now on.
    pub fn step(&mut self, dt: f32, world: &mut World) -> Vec<usize> {
        let Some(rise) = &mut self.rise else { return vec![] };
        rise.left -= SPEED * dt;
        let up = rise.left <= 0.0;
        let left = rise.left.max(0.0);
        for (i, end) in &rise.on {
            let q = world.bodies[*i].q;
            world.lead(*i, *end - v3(0.0, left, 0.0), q, V3::ZERO, V3::ZERO);
        }
        if !up {
            return vec![];
        }
        for k in self.blocks {
            let block = &mut world.blocks[k];
            block.v = V3::ZERO;
            block.h = v3(0.5, 1.0, 0.5);
            block.c = self.at + v3(0.0, DOWN - 1.0, 0.0);
        }
        self.rise.take().map_or(vec![], |r| r.on.into_iter().map(|(i, _)| i).collect())
    }
}
