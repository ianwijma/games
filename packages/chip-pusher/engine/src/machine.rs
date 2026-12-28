//! The coin pusher itself: a table, a moving shelf, a back wall, side walls with a gap, and a tray.
//!
//! It knows no rules and no money. Every piece carries a number of the game (`tag`), and the machine
//! only says what happened to it.

use std::collections::VecDeque;

use crate::math::*;
use crate::world::*;

// The pieces. `WORLD` has numbers that belong to this size of chip: see `pairs.rs`.
pub const CHIP_R: f32 = 1.2;
/// Half the thickness.
pub const CHIP_H: f32 = 0.095;
pub const BEVEL: f32 = 0.03;
/// Half the size of a card.
pub const CARD: V3 = v3(3.15, 0.05, 4.4);
const STEEL: f32 = 7.8;
const PLASTIC: f32 = 1.4;
// Friction. Assumed: nobody published numbers for chips.
pub const MU_CHIP: f32 = 0.25;
pub const MU_CARD: f32 = 0.22;
pub const MU_DECK: f32 = 0.20;

// The machine at size 1. A bigger one is wider and deeper, with the same chips.
pub const HALF_W: f32 = 15.0;
pub const FRONT: f32 = 20.0;
pub const WALL_END: f32 = 13.0;
pub const SHELF_TOP: f32 = 2.6;
pub const BACK: f32 = -11.0;
pub const REST: f32 = 4.5;
pub const STROKE: f32 = 2.6;
/// Pictures in one round of the shelf: four seconds.
pub const ROUND: u32 = 240;
const DT: f32 = 1.0 / 60.0;

/// The tray in front, where you see what you won: its floor, and how far it goes to the front.
pub const TRAY_FLOOR: f32 = -9.0;
pub const TRAY_DEEP: f32 = 12.0;
/// How thick the walls of the tray are.
pub const TRAY_WALL: f32 = 0.6;
/// Its floor is this block: after the table, the shelf, the back wall and the two side walls.
#[cfg(target_arch = "wasm32")]
pub(crate) const TRAY_BLOCK: u32 = 5;
/// The tray shows the last ones. Older ones are taken out from under them.
const TRAY_HOLDS: usize = 110;

/// Under this height a piece has left the table, and nothing can bring it back.
const FELL: f32 = -5.0;
/// Under this height nobody sees it any more.
const DEEP: f32 = -16.0;
/// A piece that hangs under the table top for this many pictures is stuck there: it counts as fallen.
const STUCK: u8 = 90;

/// Where a piece is.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Place {
    Table,
    /// Over the front, in the tray (or on its way down).
    Tray,
    /// Over the side, on its way down.
    Side,
    /// Nothing is here: the place waits for a new piece.
    Empty,
}

#[derive(Clone, Copy)]
pub struct Piece {
    pub place: Place,
    pub card: bool,
    /// Whatever the game wants to know it by: a value, a picture. The machine never looks at it.
    pub tag: u16,
    /// Counts up with every piece: a place can be used again, this number never.
    pub serial: u32,
    under: u8,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum What {
    /// Over the front: won.
    Front = 0,
    /// Over the side: lost.
    Side = 1,
    /// Taken off the table to make room for a tower.
    Taken = 2,
}

#[derive(Clone, Copy)]
pub struct Event {
    pub what: What,
    pub piece: Piece,
    pub at: V3,
}

/// How a tower is stacked.
#[derive(Clone, Copy, PartialEq)]
pub enum Build {
    /// Every chip lies on two others, as in a wall: it holds together as one piece.
    Bricks,
    /// The same, but laid by sloppy hands.
    Sloppy,
    /// Every ring is turned a little further, so the tower winds up like stairs.
    Stairs,
    /// Six stacks next to each other. Nothing holds one to the other.
    Stacks,
    /// The same, but every chip lies up to 1.5 mm beside its place, as people stack.
    Crooked,
}
impl Build {
    pub fn of(n: u32) -> Build {
        [Build::Bricks, Build::Sloppy, Build::Stairs, Build::Stacks, Build::Crooked][n.min(4) as usize]
    }
}

pub struct Machine {
    pub world: World,
    pub pieces: Vec<Piece>,
    /// What happened in the last picture.
    pub events: Vec<Event>,
    pub build: Build,
    pub moving: bool,
    pub rng: Rng,
    /// How many went over the front, and over the side.
    pub won: u32,
    pub lost: u32,
    pub(crate) serial: u32,
    /// Pictures since the shelf began its round, under `ROUND`.
    pub(crate) tick: u32,
    pub(crate) size: f32,
    /// Those in the tray, the oldest first.
    pub(crate) tray: Option<VecDeque<u32>>,
    pub shelf: usize,
    /// Where the front of the shelf is.
    pub shelf_z: f32,
    pub half_w: f32,
    pub front: f32,
    pub wall_end: f32,
    pub back: f32,
    pub rest: f32,
    pub stroke: f32,
}

pub fn add_chip(world: &mut World, p: V3, q: Quat) -> usize {
    world.add_chip(CHIP_R, CHIP_H, BEVEL, STEEL, MU_CHIP, p, q)
}
pub fn add_card(world: &mut World, p: V3, q: Quat) -> usize {
    world.add_card(CARD, PLASTIC, MU_CARD, p, q)
}

impl Machine {
    /// Full quality: 4 looks of 8 small steps a picture.
    pub const FULL: Steps = Steps { looks: 4, subs: 8 };
    /// A little faster from 2,500 chips on. A thin stack of 40 chips falls on it.
    pub const LIGHTER: Steps = Steps { looks: 2, subs: 12 };

    pub fn new(steps: Steps, size: f32, tray: bool) -> Machine {
        let mut world = World::new(steps);
        let mut block = |c: V3, h: V3, driven: bool| {
            world.blocks.push(Block { c, h, v: V3::ZERO, mu: MU_DECK, driven });
            world.blocks.len() - 1
        };
        let (half_w, front, back) = (HALF_W * size, REST + (FRONT - REST) * size, REST + (BACK - REST) * size);
        let wall_end = front - (FRONT - WALL_END) * size.min(1.5);
        let far = back - 19.0;
        // Table: 0 is its top. Its front edge is where you win.
        block(v3(0.0, -2.0, (front + far) * 0.5), v3(half_w, 2.0, (front - far) * 0.5), false);
        let len = (REST - far) * 0.5;
        // The shelf stands in the table and the back wall stands in the shelf: these parts never push
        // each other. A part that ends just above another one has a bottom side, and for a chip that is
        // pressed 1.5 mm into it that is the nearest way out: under it.
        const FOOT: f32 = -2.0;
        let shelf = block(v3(0.0, (SHELF_TOP + FOOT) * 0.5, REST - len), v3(half_w - 0.02, (SHELF_TOP - FOOT) * 0.5, len), true);
        // The back wall holds the coins while the shelf goes back.
        block(v3(0.0, FOOT + 20.0, back - 9.0), v3(half_w + 3.0, 20.0, 9.0), false);
        for s in [-1.0, 1.0] {
            block(v3(s * (half_w + 2.0), 10.0, (wall_end + far) * 0.5), v3(2.0, 14.0, (wall_end - far) * 0.5), false);
        }
        if tray {
            let (deep, wall, foot) = (TRAY_DEEP * 0.5, TRAY_WALL * 0.5, TRAY_FLOOR - 4.0);
            // Its floor, and a back that goes on where the front of the table ends.
            block(v3(0.0, TRAY_FLOOR - 2.0, front + deep), v3(half_w + 2.0, 2.0, deep + 2.0), false);
            block(v3(0.0, (foot - 2.0) * 0.5, front - 1.0), v3(half_w, (-2.0 - foot) * 0.5, 1.0), false);
            // The board you look over. Lower than the table, so a card can never lie across.
            block(v3(0.0, (foot - 1.5) * 0.5, front + TRAY_DEEP + 1.0), v3(half_w + 2.0, (-1.5 - foot) * 0.5, 1.0), false);
            // What falls at the side cannot roll into the tray.
            for s in [-1.0, 1.0] {
                block(v3(s * (half_w + wall), (foot - 2.5) * 0.5, front + deep), v3(wall, (-2.5 - foot) * 0.5, deep), false);
            }
        }
        Machine {
            world,
            pieces: vec![],
            events: vec![],
            build: Build::Crooked,
            moving: true,
            rng: Rng(0x1234_5678),
            won: 0,
            lost: 0,
            serial: 0,
            tick: 0,
            size,
            tray: tray.then(VecDeque::new),
            shelf,
            shelf_z: REST,
            half_w,
            front,
            wall_end,
            back,
            rest: REST,
            stroke: STROKE * size.sqrt(),
        }
    }

    // ------------------------------------------------------------ pieces

    pub(crate) fn put(&mut self, i: usize, card: bool, tag: u16) -> usize {
        self.serial += 1;
        let piece = Piece { place: Place::Table, card, tag, serial: self.serial, under: 0 };
        if i == self.pieces.len() {
            self.pieces.push(piece);
        } else {
            self.pieces[i] = piece;
        }
        i
    }
    pub fn chip(&mut self, p: V3, q: Quat, tag: u16) -> usize {
        let i = add_chip(&mut self.world, p, q);
        self.put(i, false, tag)
    }
    pub fn card(&mut self, p: V3, q: Quat, tag: u16) -> usize {
        let i = add_card(&mut self.world, p, q);
        self.put(i, true, tag)
    }
    pub fn pose(&self, i: usize) -> (V3, Quat) {
        (self.world.bodies[i].pos, self.world.bodies[i].q)
    }
    pub(crate) fn take(&mut self, i: usize) {
        self.pieces[i].place = Place::Empty;
        self.world.remove(i);
    }

    /// Chips in loose layers on the table and the shelf, ready to settle: one for every tag.
    /// `keep` says where a chip may lie, so a tower gets a free spot.
    pub fn fill_where(&mut self, tags: &[u16], keep: impl Fn(f32, f32) -> bool) {
        let mut left = tags.iter();
        let mut layer = 0;
        let (half_w, front, back, rest, stroke) = (self.half_w, self.front, self.back, self.rest, self.stroke);
        while left.len() > 0 && layer < 40 {
            let y = 0.35 + layer as f32 * 0.42;
            let odd = (layer % 2) as f32;
            for (z0, z1, base) in [(rest + stroke + 1.5, front - 1.4, 0.0), (back + 1.3, rest - 1.4, SHELF_TOP)] {
                let mut z = z0 + odd * 0.9;
                let mut row = 0;
                while z < z1 {
                    let mut x = -half_w + 1.4 + (row % 2) as f32 * 1.25 + odd * 0.6;
                    while x < half_w - 1.3 {
                        if left.len() == 0 {
                            return;
                        }
                        let (jx, jz) = (self.rng.range(-0.03, 0.03), self.rng.range(-0.03, 0.03));
                        let q = Quat::axis_angle(v3(jx, 0.3, jz), self.rng.range(0.0, 1.0));
                        // Leave a few holes, so the chips end up over each other.
                        if self.rng.next() > 0.12 && (base > 0.0 || keep(x, z)) {
                            if let Some(tag) = left.next() {
                                self.chip(v3(x + jx, base + y, z + jz), q, *tag);
                            }
                        }
                        x += 2.52;
                    }
                    z += 2.2;
                    row += 1;
                }
            }
            layer += 1;
        }
    }
    pub fn fill(&mut self, n: usize) {
        self.fill_where(&vec![0; n], |_, _| true);
    }

    /// A chip through a slot above the shelf: it leaves on its edge and tips over.
    pub fn drop(&mut self, x: f32, tag: u16) -> usize {
        let tilt = self.rng.range(1.1, 1.5);
        let turn = self.rng.range(-0.5, 0.5);
        let q = Quat::axis_angle(v3(0.0, 1.0, 0.0), turn).mul(Quat::axis_angle(v3(1.0, 0.0, 0.0), tilt));
        self.chip(v3(x, 11.0, self.back + 3.0), q, tag)
    }

    /// A card that is laid on the pile: it falls flat, a little askew, from just above.
    pub fn deal(&mut self, x: f32, z: f32, turn: f32, face_down: bool, tag: u16) -> usize {
        let askew = v3(self.rng.range(-1.0, 1.0), 0.0, self.rng.range(-1.0, 1.0));
        let mut q = Quat::axis_angle(askew, 0.12).mul(Quat::axis_angle(v3(0.0, 1.0, 0.0), turn));
        if face_down {
            q = q.mul(Quat { x: 0.0, y: 0.0, z: 1.0, w: 0.0 });
        }
        self.card(v3(x, 9.0, z), q, tag)
    }

    /// Many chips at once, spread over the shelf.
    pub fn rain(&mut self, tags: &[u16]) {
        let across = ((self.half_w * 2.0 - 3.0) / 2.6) as usize;
        let deep = (((self.rest - self.back - 3.0) / 2.6) as usize).max(1);
        for (k, tag) in tags.iter().enumerate() {
            let (x, z, y) = (k % across, k / across % deep, k / across / deep);
            let (jx, jz) = (self.rng.range(-0.1, 0.1), self.rng.range(-0.1, 0.1));
            let q = Quat::axis_angle(v3(jx * 5.0, 0.3, jz * 5.0), self.rng.range(0.0, 1.5));
            self.chip(v3(-self.half_w + 1.7 + x as f32 * 2.6 + jx, 13.0 + y as f32 * 2.6, self.back + 1.7 + z as f32 * 2.6 + jz), q, *tag);
        }
    }

    // ------------------------------------------------------------ towers

    /// Clears a round spot on the table and builds a ring tower there: six stacks, one chip per tag
    /// (they start again when there are too few).
    pub fn tower_on_table(&mut self, x: f32, z: f32, layers: usize, tags: &[u16]) {
        for i in 0..self.pieces.len() {
            let p = self.pose(i).0;
            let room = if self.pieces[i].card { 8.5 } else { 5.0 };
            if self.pieces[i].place == Place::Table && p.z > self.shelf_z && (p.x - x).powi(2) + (p.z - z).powi(2) < room * room {
                self.events.push(Event { what: What::Taken, piece: self.pieces[i], at: p });
                self.take(i);
            }
        }
        self.tower(v3(x, 0.0, z), 6, layers, 2.42, tags);
    }

    /// Several towers next to each other, as far to the back as the shelf allows.
    pub fn towers_on_table(&mut self, count: usize, layers: usize, tags: &[u16]) {
        let z = (self.rest + 2.0 * self.stroke + 4.2).max(self.front - 5.5 - 2.0 * (self.front - FRONT) * 0.25).min(self.front - 4.2);
        // Never into each other: a ring tower is 7.24 cm wide.
        let apart = (self.half_w * 2.0 / count as f32).clamp(7.3, 14.0);
        for k in 0..count {
            self.tower_on_table((k as f32 - (count as f32 - 1.0) * 0.5) * apart, z, layers, tags);
        }
    }

    /// Rings of chips on top of each other. How they lie decides how strong the tower is, see `Build`.
    pub fn tower(&mut self, c: V3, per_ring: usize, layers: usize, ring_r: f32, tags: &[u16]) {
        // Sloppy hands lay a chip up to this far beside its place.
        let sloppy = match self.build {
            Build::Sloppy => 0.12,
            Build::Crooked => 0.3,
            _ => 0.0,
        };
        // And then there has to be room between them.
        let ring_r = ring_r + sloppy;
        for l in 0..layers {
            let turn = match self.build {
                Build::Bricks | Build::Sloppy => 0.5 * (l % 2) as f32,
                Build::Stairs => 0.1 * l as f32,
                Build::Stacks => 0.0,
                // It is wider. With a flat side to its neighbour four still fit on the small table.
                Build::Crooked => 0.5,
            };
            for k in 0..per_ring {
                let a = (k as f32 + turn) * std::f32::consts::TAU / per_ring as f32;
                let mut p = c + v3(ring_r * libm::cosf(a), CHIP_H + 0.001 + l as f32 * (2.0 * CHIP_H + 0.001), ring_r * libm::sinf(a));
                if self.build == Build::Crooked {
                    // In a circle, so two neighbours never start inside each other.
                    let (way, far) = (self.rng.range(0.0, std::f32::consts::TAU), 0.5 * sloppy * self.rng.next().sqrt());
                    p += v3(libm::cosf(way), 0.0, libm::sinf(way)) * far;
                } else if sloppy > 0.0 {
                    p += v3(self.rng.range(-sloppy, sloppy), 0.0, self.rng.range(-sloppy, sloppy)) * 0.5;
                }
                // Nobody lines up the blocks on the rims. Lined up, a stack looks like one solid piece.
                let a = if self.build == Build::Crooked { self.rng.range(0.0, std::f32::consts::TAU) } else { a };
                let tag = if tags.is_empty() { 0 } else { tags[(l * per_ring + k) % tags.len()] };
                self.chip(p, Quat::axis_angle(v3(0.0, 1.0, 0.0), a), tag);
            }
        }
    }

    // ------------------------------------------------------------ play

    /// One picture of 1/60 s. `events` and `world.knocks` then say what happened in it.
    pub fn frame(&mut self) {
        self.events.clear();
        // Its place is set, not added up: a table that runs for hours stays exact.
        let shelf = &mut self.world.blocks[self.shelf];
        shelf.c.z = self.shelf_z - shelf.h.z;
        shelf.v = V3::ZERO;
        if self.moving {
            self.tick = (self.tick + 1) % ROUND;
            let next = self.shelf_at(self.tick);
            self.world.blocks[self.shelf].v.z = (next - self.shelf_z) / DT;
            self.shelf_z = next;
        }
        self.world.frame(DT);
        for i in 0..self.pieces.len() {
            if self.pieces[i].place != Place::Empty {
                self.watch(i);
            }
        }
        if let Some(tray) = &mut self.tray {
            let old: Vec<u32> = tray.drain(..tray.len().saturating_sub(TRAY_HOLDS)).collect();
            for i in old {
                self.take(i as usize);
            }
        }
    }

    pub(crate) fn shelf_at(&self, tick: u32) -> f32 {
        let round = tick as f32 / ROUND as f32;
        (self.rest + self.stroke - self.stroke * libm::cosf(round * std::f32::consts::TAU)).max(self.rest)
    }

    /// Did this piece leave the table?
    fn watch(&mut self, i: usize) {
        let p = self.world.bodies[i].pos;
        if !p.is_finite() {
            // Never seen. But a piece that is nowhere must not stay on the table for ever.
            if self.pieces[i].place == Place::Table {
                self.fell(i, What::Side, V3::ZERO);
            }
            return self.forget(i);
        }
        if self.pieces[i].place == Place::Table {
            let stuck = &mut self.pieces[i].under;
            *stuck = if p.y < -0.3 { *stuck + 1 } else { 0 };
            if p.y < FELL || *stuck > STUCK {
                let front = p.x.abs() < self.half_w && p.z > self.front;
                self.fell(i, if front { What::Front } else { What::Side }, p);
            }
        }
        let kept = self.pieces[i].place == Place::Tray && self.tray.is_some() && p.y > TRAY_FLOOR - 1.0;
        if p.y < DEEP && self.pieces[i].place != Place::Table && !kept {
            self.forget(i);
        }
    }
    fn fell(&mut self, i: usize, what: What, at: V3) {
        self.events.push(Event { what, piece: self.pieces[i], at });
        if what == What::Front {
            self.won += 1;
            self.pieces[i].place = Place::Tray;
            if let Some(tray) = &mut self.tray {
                tray.push_back(i as u32);
            }
        } else {
            self.lost += 1;
            self.pieces[i].place = Place::Side;
        }
    }
    fn forget(&mut self, i: usize) {
        if let Some(tray) = &mut self.tray {
            tray.retain(|k| *k != i as u32);
        }
        self.take(i);
    }

    /// The number of the newest piece: everything after this gets a higher one.
    pub fn serial_now(&self) -> u32 {
        self.serial
    }
    pub fn has_tray(&self) -> bool {
        self.tray.is_some()
    }
    pub fn on_table(&self) -> usize {
        self.pieces.iter().filter(|p| p.place == Place::Table).count()
    }

    /// One number for the whole table: equal numbers mean equal down to the last bit.
    pub fn hash(&self) -> u32 {
        let mut h = 0x811c_9dc5u32;
        for i in 0..self.pieces.len() {
            let (p, q) = self.pose(i);
            for f in [p.x, p.y, p.z, q.x, q.y, q.z, q.w] {
                h = (h ^ f.to_bits()).wrapping_mul(0x0100_0193);
            }
        }
        h
    }
}
