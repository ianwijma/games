//! The flaps: a board in each side wall that slides to the front and closes the gap. As long as it is
//! there, nothing is lost at the sides.
//!
//! They wait inside the side walls, a little further from the table than the wall itself: there nobody
//! touches them.

use crate::math::*;
use crate::world::{Block, World};

/// From where to where they go up, and how thick they are.
pub const LOW: f32 = -0.9;
pub const HIGH: f32 = 2.6;
const THICK: f32 = 2.0;
/// Seconds to slide out, and back.
const SLIDE: f32 = 0.8;
const HIDDEN: f32 = 0.5;

pub struct Flaps {
    blocks: [usize; 2],
    /// Should they be closed?
    pub closed: bool,
    /// How far they are out: 0 is in the wall, 1 is all the way to the front.
    pub out: f32,
    half_w: f32,
    wall_end: f32,
    /// How long the gap is.
    pub long: f32,
}

impl Flaps {
    pub fn new(world: &mut World, half_w: f32, wall_end: f32, front: f32) -> Flaps {
        let long = front - wall_end;
        let blocks = [0; 2].map(|_| {
            let h = v3(THICK * 0.5, (HIGH - LOW) * 0.5, long * 0.5);
            // Perfectly smooth. A board with grip takes a chip that stands against it along into the wall.
            world.blocks.push(Block { c: V3::ZERO, h, v: V3::ZERO, mu: 0.0, driven: true });
            world.blocks.len() - 1
        });
        let flaps = Flaps { blocks, closed: false, out: 0.0, half_w, wall_end, long };
        flaps.place(world, 0.0);
        flaps
    }
    /// Puts them where they are, with this speed.
    fn place(&self, world: &mut World, speed: f32) {
        let hidden = if self.out > 0.0 || speed > 0.0 { 0.0 } else { HIDDEN };
        for (side, k) in [-1.0, 1.0].into_iter().zip(self.blocks) {
            let block = &mut world.blocks[k];
            block.c = v3(side * (self.half_w + THICK * 0.5 + hidden), (HIGH + LOW) * 0.5, self.wall_end + (self.out - 0.5) * self.long);
            block.v = v3(0.0, 0.0, speed);
        }
    }
    /// Before the world takes a step: it moves them by their speed.
    pub fn step(&mut self, dt: f32, world: &mut World) {
        let to = if self.closed { 1.0 } else { 0.0 };
        let next = self.out + (to - self.out).clamp(-dt / SLIDE, dt / SLIDE);
        self.place(world, (next - self.out) * self.long / dt);
        self.out = next;
    }
}
