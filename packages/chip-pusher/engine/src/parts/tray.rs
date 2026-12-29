//! The tray in front, where you see what you won.

use std::collections::VecDeque;

use crate::machine::MU_DECK;
use crate::math::*;
use crate::world::{Block, World};

/// Its floor, and how far it goes to the front.
pub const FLOOR: f32 = -9.0;
pub const DEEP: f32 = 12.0;
/// How thick its walls are.
pub const WALL: f32 = 0.6;
/// It shows the last ones. Older ones are taken out from under them.
const HOLDS: usize = 110;

pub struct Tray {
    /// Those that lie in it (or are on their way down), the oldest first.
    pub on: VecDeque<u32>,
    /// The block that is its floor.
    pub floor: usize,
}

impl Tray {
    pub fn new(world: &mut World, half_w: f32, front: f32) -> Tray {
        let mut block = |c: V3, h: V3| {
            world.blocks.push(Block { c, h, v: V3::ZERO, mu: MU_DECK, driven: false });
            world.blocks.len() - 1
        };
        let (deep, wall, foot) = (DEEP * 0.5, WALL * 0.5, FLOOR - 4.0);
        // Its floor, and a back that goes on where the front of the table ends.
        let floor = block(v3(0.0, FLOOR - 2.0, front + deep), v3(half_w + 2.0, 2.0, deep + 2.0));
        block(v3(0.0, (foot - 2.0) * 0.5, front - 1.0), v3(half_w, (-2.0 - foot) * 0.5, 1.0));
        // The board you look over. Lower than the table, so a card can never lie across.
        block(v3(0.0, (foot - 1.5) * 0.5, front + DEEP + 1.0), v3(half_w + 2.0, (-1.5 - foot) * 0.5, 1.0));
        // What falls at the side cannot roll into the tray.
        for s in [-1.0, 1.0] {
            block(v3(s * (half_w + wall), (foot - 2.5) * 0.5, front + deep), v3(wall, (-2.5 - foot) * 0.5, deep));
        }
        Tray { on: VecDeque::new(), floor }
    }

    /// Those that have to go, so that it does not fill up.
    pub fn old(&mut self) -> Vec<u32> {
        self.on.drain(..self.on.len().saturating_sub(HOLDS)).collect()
    }
}
