//! What can be on a machine besides its table and its shelf. Every part is a file of its own and has to
//! be asked for in a `Kit`. Without it nothing of it runs, and the drawing gets no measures of it.
//!
//! | Part            | What                                                              |
//! | --------------- | ----------------------------------------------------------------- |
//! | `tray.rs`       | In front: where you see what you won                              |
//! | `pins.rs`       | Between the slot and the shelf: a chip bounces down               |
//! | `dispensers.rs` | On the side walls: throws a card or a prize onto the pile         |
//!
//! A part never touches the engine in `world/`. There are two ways to be a part:
//!
//! - It stands still and is made of straight boxes (`tray.rs`): add blocks, and chips lie on it.
//! - It leads pieces over a way of its own (the other two): the world keeps its hands off those pieces
//!   until the part sets them free (`Led`).

pub mod dispensers;
pub mod pins;
pub mod tray;

use crate::math::*;

/// The size of a prize: half of its width, thickness and length, and what it weighs in grams.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Prize {
    pub h: V3,
    pub weight: f32,
}
impl Prize {
    /// How round its edges are. Up to a centimetre thick it is flat, with an edge like that of a card.
    /// What is thicker is a box with straight sides (`touch/solid.rs`).
    pub fn edge(&self) -> f32 {
        const FLAT: f32 = 0.5;
        const BOX: f32 = 0.15;
        if self.h.y > FLAT {
            BOX
        } else {
            self.h.y
        }
    }
}

/// The parts of one machine. The default is a bare table with a shelf.
#[derive(Clone, Default, PartialEq, Debug)]
pub struct Kit {
    pub tray: bool,
    /// Rows of pins. None: a chip falls straight out of the slot.
    pub pins: usize,
    /// On the left and on the right.
    pub dispensers: [bool; 2],
    /// Flat things of other sizes than a card.
    pub prizes: Vec<Prize>,
}

/// A piece that a part leads: where it is after this picture, how fast it goes and how it spins.
pub struct Led {
    pub i: u32,
    pub pos: V3,
    pub v: V3,
    pub w: V3,
    /// From now on it is a piece like any other.
    pub free: bool,
}
