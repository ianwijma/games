//! A bare table for the checks that need no machine around it.

use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::{Kit, Prize};
use chip_pusher::sizes;
use chip_pusher::world::*;

pub struct Rig(pub World);

impl Rig {
    pub fn empty() -> Rig {
        Rig(World::new(Machine::FULL))
    }
    /// A table of a metre. Its front edge is at z = 0.
    pub fn floor() -> Rig {
        let mut r = Rig::empty();
        r.block(v3(0.0, -2.0, -50.0), v3(60.0, 2.0, 50.0), false);
        r
    }
    pub fn chip(&mut self, p: V3, q: Quat) -> usize {
        add_chip(&mut self.0, p, q)
    }
    pub fn block(&mut self, c: V3, h: V3, driven: bool) -> usize {
        self.0.blocks.push(Block { c, h, v: V3::ZERO, mu: MU_DECK, driven });
        self.0.blocks.len() - 1
    }
    pub fn drive(&mut self, block: usize, v: V3) {
        self.0.blocks[block].v = v;
    }
    pub fn run(&mut self, frames: usize) {
        for _ in 0..frames {
            self.0.frame(1.0 / 60.0);
        }
    }
    pub fn at(&self, i: usize) -> V3 {
        self.0.bodies[i].pos
    }
    /// The way its face looks.
    pub fn face(&self, i: usize) -> V3 {
        self.0.bodies[i].q.axes().1
    }
    pub fn speed(&self, i: usize) -> f32 {
        self.0.motion(i).0.len()
    }
    /// The lowest point of a chip above the table, whatever its tilt.
    pub fn under(&self, i: usize) -> f32 {
        let n = self.face(i).y.abs().min(1.0);
        self.at(i).y - CHIP_H * n - CHIP_R * (1.0 - n * n).sqrt()
    }
}

/// For what a check says, when it plays with all sizes.
pub fn about(kit: &Kit) -> &'static str {
    if kit.chips.is_empty() {
        ""
    } else {
        " with all sizes"
    }
}
/// Nothing but a tray.
pub fn bare() -> Kit {
    Kit { tray: true, ..Kit::default() }
}

/// The machine of most checks has no parts, except for a tray: another number is another table.
pub fn machine(seed: u32, size: f32, tray: bool) -> Machine {
    fitted(seed, size, &Kit { tray, ..Kit::default() })
}
/// Every part at once, as the coin pusher game had it before there were chip sizes and towers.
pub fn full() -> Kit {
    Kit { tray: true, pins: 5, dispensers: [true; 2], ..Kit::default() }
}
/// With chips of five sizes, and everything else that a machine can have.
pub fn sized() -> Kit {
    Kit { pins: sizes::ROWS, chips: sizes::SIZES.to_vec(), lift: true, flaps: true, prizes: vec![PRESENT], ..full() }
}
/// What stands on a tower.
pub const PRESENT: Prize = Prize { h: v3(2.1, 1.5, 2.1), weight: 30.0 };
/// Chips for a machine with this kit: usual ones, or a mix of all its sizes.
pub fn some(kit: &Kit, n: usize) -> Vec<Chip> {
    sizes::mixed(if kit.chips.is_empty() { &[1] } else { &sizes::OFTEN }, n)
}
pub fn fitted(seed: u32, size: f32, kit: &Kit) -> Machine {
    let mut m = Machine::new(Machine::FULL, size, kit);
    m.build = Build::Bricks;
    m.rng = Rng(0x1234_5678 ^ seed.wrapping_mul(7919));
    m
}

pub fn run(m: &mut Machine, frames: usize) {
    for _ in 0..frames {
        m.frame();
    }
}
