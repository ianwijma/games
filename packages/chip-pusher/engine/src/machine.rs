//! The coin pusher itself: a table, a moving shelf, a back wall, and side walls with a gap. Everything
//! else is a part that a game asks for (`parts/`).
//!
//! It knows no rules and no money. Every piece carries a number of the game (`tag`), and the machine
//! only says what happened to it.

use crate::math::*;
use crate::parts::dispensers::Dispensers;
use crate::parts::flaps::Flaps;
use crate::parts::lift::Lift;
use crate::parts::pins::Pins;
use crate::parts::tray::{self, Tray};
use crate::parts::{Kit, Led, Prize};
use crate::world::*;

// The pieces. The usual chip, and a game can have others beside it: see `Kit`.
pub const CHIP_R: f32 = USUAL;
/// Half the thickness.
pub const CHIP_H: f32 = 0.095;
/// And of a chip of another size, `r` being half of how wide it is. All chips have the same shape: a wide one
/// that is as thin as a small one locks into the pile, and then nothing falls for a long time.
pub fn chip_h(r: f32) -> f32 {
    CHIP_H * (r / CHIP_R)
}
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

/// Without pins a chip falls straight out of the slot: from so high, and so far in front of the back.
pub const SLOT: (f32, f32) = (11.0, 3.0);

/// Under this height a piece has left the table, and nothing can bring it back.
const FELL: f32 = -5.0;
/// Under this height nobody sees it any more.
const DEEP: f32 = -16.0;
/// A piece that hangs under the table top for this many pictures is stuck there: it counts as fallen.
const STUCK: u8 = 90;

/// Where a piece is.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Place {
    /// On its way to the table: between the pins, or thrown by a dispenser (or about to be).
    Pins,
    Thrown,
    /// Part of a tower that comes up out of the table.
    Rising,
    Table,
    /// Over the front, in the tray (or on its way down).
    Tray,
    /// Over the side, on its way down.
    Side,
    /// Nothing is here: the place waits for a new piece.
    Empty,
}

/// What a piece is: a chip, a card, or from here on the prizes of the kit.
pub const A_CHIP: u8 = 0;
pub const A_CARD: u8 = 1;
pub const A_PRIZE: u8 = 2;

/// Which chip: the number that the game knows it by, and its size: 0 is the usual one, 1 the first of
/// `Kit::chips`.
#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub struct Chip {
    pub tag: u16,
    pub size: u8,
}
impl From<u16> for Chip {
    fn from(tag: u16) -> Chip {
        Chip { tag, size: 0 }
    }
}

#[derive(Clone, Copy)]
pub struct Piece {
    pub place: Place,
    pub kind: u8,
    /// Of a chip: see `Chip`.
    pub size: u8,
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
    /// Through the pins, and from here on its way to the shelf. It has not left the table.
    Through = 3,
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
    // The parts this one has: see `Kit`.
    pub tray: Option<Tray>,
    pub pins: Option<Pins>,
    pub dispensers: Option<Dispensers>,
    pub lift: Option<Lift>,
    pub flaps: Option<Flaps>,
    pub prizes: Vec<Prize>,
    /// Half as wide as a chip of every size. The first is the usual one.
    pub chips: Vec<f32>,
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

/// A tower: six stacks in a ring, and how far each of them is from the middle.
const RING: usize = 6;
const RING_R: f32 = 2.42;
/// Where a tower stands: as far to the back as the shelf allows.
fn tower_z(stroke: f32, front: f32) -> f32 {
    (REST + 2.0 * stroke + 4.2).max(front - 5.5 - 2.0 * (front - FRONT) * 0.25).min(front - 4.2)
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

    pub fn new(steps: Steps, size: f32, kit: &Kit) -> Machine {
        let mut world = World::new(steps);
        world.widest = kit.widest();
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
        let tray = kit.tray.then(|| Tray::new(&mut world, half_w, front));
        let stroke = STROKE * size.sqrt();
        let lift = kit.lift.then(|| Lift::new(&mut world, v3(0.0, 0.0, tower_z(stroke, front)), MU_CHIP));
        let flaps = kit.flaps.then(|| Flaps::new(&mut world, half_w, wall_end, front));
        let chips: Vec<f32> = std::iter::once(CHIP_R).chain(kit.chips.iter().copied()).collect();
        let smallest = chips.iter().copied().fold(CHIP_R, f32::min);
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
            tray,
            pins: (kit.pins > 0).then(|| Pins::new(half_w, back, kit.pins, (smallest, kit.slot.map_or(kit.widest(), |r| r.max(CHIP_R))))),
            dispensers: (kit.dispensers != [false; 2]).then(|| Dispensers::new(kit.dispensers, half_w)),
            lift,
            flaps,
            prizes: kit.prizes.clone(),
            chips,
            shelf,
            shelf_z: REST,
            half_w,
            front,
            wall_end,
            back,
            rest: REST,
            stroke,
        }
    }

    // ------------------------------------------------------------ pieces

    fn put(&mut self, i: usize, kind: u8, tag: u16) -> usize {
        self.serial += 1;
        let piece = Piece { place: Place::Table, kind, size: 0, tag, serial: self.serial, under: 0 };
        if i == self.pieces.len() {
            self.pieces.push(piece);
        } else {
            self.pieces[i] = piece;
        }
        i
    }
    pub fn chip(&mut self, p: V3, q: Quat, chip: impl Into<Chip>) -> usize {
        let Chip { tag, size } = chip.into();
        let r = self.chip_r(size);
        let i = self.world.add_chip(r, chip_h(r), BEVEL, STEEL, MU_CHIP, p, q);
        self.put(i, A_CHIP, tag);
        self.pieces[i].size = size;
        i
    }
    /// Half as wide as a chip of this size. A size that this machine does not have is the usual one.
    pub fn chip_r(&self, size: u8) -> f32 {
        self.chips.get(size as usize).copied().unwrap_or(CHIP_R)
    }
    /// How much more room chips need here than usual ones: 1 is as much.
    fn roomy(&self) -> f32 {
        self.world.widest / CHIP_R
    }
    /// How much wider the widest chip is than a usual one.
    fn wider(&self) -> f32 {
        2.0 * (self.world.widest - CHIP_R)
    }
    pub fn card(&mut self, p: V3, q: Quat, tag: u16) -> usize {
        let i = add_card(&mut self.world, p, q);
        self.put(i, A_CARD, tag)
    }
    /// Half the size of this kind of piece, lying flat, and `size` is that of a chip. None when this machine
    /// does not have it.
    pub fn half_of(&self, kind: u8, size: u8) -> Option<V3> {
        match kind {
            A_CHIP => Some(self.chip_r(size)).map(|r| v3(r, chip_h(r), r)),
            A_CARD => Some(CARD),
            _ => self.prizes.get((kind - A_PRIZE) as usize).map(|p| p.h),
        }
    }
    /// A chip, a card or a prize. None when this machine does not have it.
    pub fn any(&mut self, kind: u8, p: V3, q: Quat, what: impl Into<Chip>) -> Option<usize> {
        let what = what.into();
        let tag = what.tag;
        match kind {
            A_CHIP => Some(self.chip(p, q, what)),
            A_CARD => Some(self.card(p, q, tag)),
            _ => {
                let prize = *self.prizes.get((kind - A_PRIZE) as usize)?;
                let Prize { h, weight } = prize;
                let i = self.world.add_box(h, prize.edge(), weight / (8.0 * h.x * h.y * h.z), MU_CARD, p, q);
                Some(self.put(i, kind, tag))
            }
        }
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
    pub fn fill_where(&mut self, chips: &[Chip], keep: impl Fn(f32, f32) -> bool) {
        let mut left = chips.iter();
        let mut layer = 0;
        let k = self.roomy();
        let (half_w, front, back, rest, stroke) = (self.half_w, self.front, self.back, self.rest, self.stroke);
        while left.len() > 0 && layer < 40 {
            let y = 0.35 + layer as f32 * 0.42;
            let odd = (layer % 2) as f32;
            for (z0, z1, base) in [(rest + stroke + 1.5 * k, front - 1.4, 0.0), (back + 1.3 * k, rest - 1.4, SHELF_TOP)] {
                let mut z = z0 + odd * 0.9;
                let mut row = 0;
                while z < z1 {
                    let mut x = -half_w + 1.4 * k + (row % 2) as f32 * 1.25 * k + odd * 0.6;
                    while x < half_w - 1.3 * k {
                        if left.len() == 0 {
                            return;
                        }
                        let (jx, jz) = (self.rng.range(-0.03, 0.03), self.rng.range(-0.03, 0.03));
                        let q = Quat::axis_angle(v3(jx, 0.3, jz), self.rng.range(0.0, 1.0));
                        // Leave a few holes, so the chips end up over each other.
                        if self.rng.next() > 0.12 && (base > 0.0 || keep(x, z)) {
                            if let Some(chip) = left.next() {
                                self.chip(v3(x + jx, base + y, z + jz), q, *chip);
                            }
                        }
                        x += 2.52 * k;
                    }
                    z += 2.2 * k;
                    row += 1;
                }
            }
            layer += 1;
        }
    }
    pub fn fill(&mut self, n: usize) {
        self.fill_where(&vec![Chip::default(); n], |_, _| true);
    }

    /// A chip through the slot. Over the pins, a hair beside its place, so the same moment never gives
    /// the same way down twice. Without pins it leaves on its edge and tips over.
    pub fn drop(&mut self, x: f32, chip: impl Into<Chip>) -> usize {
        let chip = chip.into();
        let r = self.chip_r(chip.size);
        let Some(pins) = &mut self.pins else {
            let tilt = self.rng.range(1.1, 1.5);
            let turn = self.rng.range(-0.5, 0.5);
            let q = Quat::axis_angle(v3(0.0, 1.0, 0.0), turn).mul(Quat::axis_angle(v3(1.0, 0.0, 0.0), tilt));
            return self.chip(v3(x, SLOT.0, self.back + SLOT.1), q, chip);
        };
        let x = x + self.rng.range(-0.1, 0.1);
        // Its place is known before it is there: the next free one.
        let (at, q) = (pins.enter(self.world.next() as u32, r, x), pins.flat());
        let i = self.chip(at, q, chip);
        self.led(i, Place::Pins);
        i
    }

    /// Something out of the dispenser on this side (-1 left, 1 right). None when there is none, or when
    /// this machine does not have such a piece.
    pub fn dispense(&mut self, side: f32, kind: u8, face_down: bool, what: impl Into<Chip>) -> Option<usize> {
        let what = what.into();
        let h = self.half_of(kind, what.size)?;
        let mut q = Dispensers::turn(side);
        // Which end of it is on top is a matter of luck.
        if self.rng.next() < 0.5 {
            q = q.mul(Quat { x: 0.0, y: 1.0, z: 0.0, w: 0.0 });
        }
        if face_down {
            q = q.mul(Quat { x: 0.0, y: 0.0, z: 1.0, w: 0.0 });
        }
        let dispensers = self.dispensers.as_mut().filter(|d| d.has[(side > 0.0) as usize])?;
        let at = dispensers.enter(self.world.next() as u32, side, h, q);
        let i = self.any(kind, at, q, what)?;
        self.led(i, Place::Thrown);
        Some(i)
    }

    /// A part leads this piece from now on: the world does not touch it.
    pub(crate) fn led(&mut self, i: usize, place: Place) {
        self.pieces[i].place = place;
        self.world.lift(i);
    }
    /// The parts move what they lead, and let go of what is through.
    fn lead(&mut self) {
        let mut all: Vec<Led> = vec![];
        if let Some(pins) = &mut self.pins {
            pins.step(DT, &mut self.rng, &mut all, &mut self.world.knocks);
        }
        if let Some(dispensers) = &mut self.dispensers {
            dispensers.step(DT, &mut self.rng, &mut all);
        }
        for Led { i, pos, v, w, free } in all {
            let i = i as usize;
            let q = self.world.bodies[i].q.spin(w * DT);
            self.world.lead(i, pos, q, v, w);
            if free {
                self.world.let_go(i);
                if self.pieces[i].place == Place::Pins {
                    self.events.push(Event { what: What::Through, piece: self.pieces[i], at: pos });
                }
                self.pieces[i].place = Place::Table;
            }
        }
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
    pub fn rain(&mut self, chips: &[Chip]) {
        let apart = 2.6 * self.roomy();
        let across = ((self.half_w * 2.0 - 3.0) / apart) as usize;
        let deep = (((self.rest - self.back - 3.0) / apart) as usize).max(1);
        for (k, chip) in chips.iter().enumerate() {
            let (x, z, y) = (k % across, k / across % deep, k / across / deep);
            let (jx, jz) = (self.rng.range(-0.1, 0.1), self.rng.range(-0.1, 0.1));
            let q = Quat::axis_angle(v3(jx * 5.0, 0.3, jz * 5.0), self.rng.range(0.0, 1.5));
            let edge = 0.5 + self.world.widest;
            self.chip(v3(-self.half_w + edge + x as f32 * apart + jx, 13.0 + y as f32 * apart, self.back + edge + z as f32 * apart + jz), q, *chip);
        }
    }

    // ------------------------------------------------------------ towers

    /// Clears a round spot on the table and builds a ring tower there: six stacks, one chip per tag
    /// (they start again when there are too few).
    pub fn tower_on_table(&mut self, x: f32, z: f32, layers: usize, chips: &[Chip]) {
        for i in 0..self.pieces.len() {
            let p = self.pose(i).0;
            let room = if self.pieces[i].kind == A_CHIP { 5.0 } else { 8.5 } + self.wider();
            if self.pieces[i].place == Place::Table && p.z > self.shelf_z && (p.x - x).powi(2) + (p.z - z).powi(2) < room * room {
                self.events.push(Event { what: What::Taken, piece: self.pieces[i], at: p });
                self.take(i);
            }
        }
        self.tower(v3(x, 0.0, z), RING, layers, RING_R, chips);
    }

    /// Several towers next to each other, as far to the back as the shelf allows.
    pub fn towers_on_table(&mut self, count: usize, layers: usize, chips: &[Chip]) {
        let z = tower_z(self.stroke, self.front);
        // Never into each other: a ring tower of usual chips is 7.24 cm wide.
        let apart = (self.half_w * 2.0 / count as f32).clamp(7.3 + self.wider(), 14.0);
        for k in 0..count {
            self.tower_on_table((k as f32 - (count as f32 - 1.0) * 0.5) * apart, z, layers, chips);
        }
    }

    /// A tower of these chips that comes up out of the table, with all that lies there on its head, and with
    /// `top` (a kind and a tag) on it. False when there are no chips, when this machine has no lift or no such
    /// thing, or when one is still on its way.
    pub fn raise(&mut self, chips: &[Chip], top: Option<(u8, u16)>) -> bool {
        let Some(at) = self.lift.as_ref().filter(|l| !l.busy() && !chips.is_empty()).map(|l| l.at) else { return false };
        let size = top.map(|(kind, _)| self.half_of(kind, 0));
        if size == Some(None) {
            return false;
        }
        let size = size.flatten();
        let places = self.stack(at, RING, RING_R, chips);
        // Up to the top side of the highest one.
        let high = places.iter().map(|(p, _, chip)| p.y + chip_h(self.chip_r(chip.size))).fold(0.0, f32::max);
        let deep = v3(0.0, high + size.map_or(0.0, |h| 2.0 * h.y), 0.0);
        let mut on = vec![];
        let mut wide = 0.0f32;
        for (p, q, chip) in places {
            wide = wide.max((p.x - at.x).hypot(p.z - at.z) + self.chip_r(chip.size));
            on.push((self.chip(p - deep, q, chip), p));
        }
        if let (Some((kind, tag)), Some(h)) = (top, size) {
            let q = Quat::axis_angle(v3(0.0, 1.0, 0.0), self.rng.range(-0.5, 0.5));
            let p = at + v3(0.0, high + h.y + 0.002, 0.0);
            on.extend(self.any(kind, p - deep, q, tag).map(|i| (i, p)));
        }
        for (i, _) in &on {
            self.led(*i, Place::Rising);
        }
        if let Some(lift) = &mut self.lift {
            lift.go(&mut self.world, on, wide, high, size);
        }
        true
    }

    /// Rings of chips on top of each other. How they lie decides how strong the tower is, see `Build`.
    pub fn tower(&mut self, c: V3, per_ring: usize, layers: usize, ring_r: f32, chips: &[Chip]) {
        let all: Vec<Chip> = (0..per_ring * layers).map(|k| if chips.is_empty() { Chip::default() } else { chips[k % chips.len()] }).collect();
        for (p, q, chip) in self.stack(c, per_ring, ring_r, &all) {
            self.chip(p, q, chip);
        }
    }

    /// How many chips of this size go in a ring with room for `usual` usual ones. All rings are equally wide,
    /// so each of them carries the next one, whatever their sizes: three of 39 mm, up to seven of 20 mm.
    fn fits(&self, size: u8, usual: usize) -> usize {
        let r = self.chip_r(size);
        if usual != RING || r == CHIP_R {
            return usual;
        }
        ((std::f32::consts::PI / libm::asinf((r / RING_R).min(1.0))) as usize).max(1)
    }

    /// Where all of them go, the lowest first. The wide ones lie at the bottom, whatever their order was.
    fn stack(&mut self, c: V3, per_ring: usize, ring_r: f32, chips: &[Chip]) -> Vec<(V3, Quat, Chip)> {
        let mut all = chips.to_vec();
        all.sort_by(|a, b| self.chip_r(b.size).total_cmp(&self.chip_r(a.size)));
        let mut out: Vec<(V3, Quat, Chip)> = Vec::with_capacity(all.len());
        // Sloppy hands lay a chip up to this far beside its place.
        let sloppy = match self.build {
            Build::Sloppy => 0.12,
            Build::Crooked => 0.3,
            _ => 0.0,
        };
        // And then there has to be room between them.
        let ring_r = ring_r + sloppy;
        // How high the ring lies. Of usual chips it is worked out and not added up: that is another number in
        // its last digits, and a tower as it always was.
        let usual = all.iter().all(|c| c.size == 0);
        let mut low = 0.0;
        let mut l = 0;
        while out.len() < all.len() {
            // The first one of a ring is its widest, and its thickest.
            let here = &all[out.len()..];
            let per_ring = self.fits(here[0].size, per_ring);
            let thick = 2.0 * chip_h(self.chip_r(here[0].size)) + 0.001;
            let turn = match self.build {
                Build::Bricks | Build::Sloppy => 0.5 * (l % 2) as f32,
                Build::Stairs => 0.1 * l as f32,
                Build::Stacks => 0.0,
                // It is wider. With a flat side to its neighbour four still fit on the small table.
                Build::Crooked => 0.5,
            };
            for (k, chip) in here.iter().take(per_ring).enumerate() {
                let a = (k as f32 + turn) * std::f32::consts::TAU / per_ring as f32;
                let y = chip_h(self.chip_r(chip.size)) + 0.001 + if usual { l as f32 * thick } else { low };
                let mut p = c + v3(ring_r * libm::cosf(a), y, ring_r * libm::sinf(a));
                if self.build == Build::Crooked {
                    // In a circle, so two neighbours never start inside each other.
                    let (way, far) = (self.rng.range(0.0, std::f32::consts::TAU), 0.5 * sloppy * self.rng.next().sqrt());
                    p += v3(libm::cosf(way), 0.0, libm::sinf(way)) * far;
                } else if sloppy > 0.0 {
                    p += v3(self.rng.range(-sloppy, sloppy), 0.0, self.rng.range(-sloppy, sloppy)) * 0.5;
                }
                // Nobody lines up the blocks on the rims. Lined up, a stack looks like one solid piece.
                let a = if self.build == Build::Crooked { self.rng.range(0.0, std::f32::consts::TAU) } else { a };
                out.push((p, Quat::axis_angle(v3(0.0, 1.0, 0.0), a), *chip));
            }
            l += 1;
            low += thick;
        }
        out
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
        self.push_up();
        if let Some(flaps) = &mut self.flaps {
            flaps.step(DT, &mut self.world);
        }
        self.world.frame(DT);
        for i in self.lift.as_mut().map_or(vec![], |l| l.step(DT, &mut self.world)) {
            self.world.let_go(i);
            self.pieces[i].place = Place::Table;
        }
        self.lead();
        for i in 0..self.pieces.len() {
            if matches!(self.pieces[i].place, Place::Table | Place::Tray | Place::Side) {
                self.watch(i);
            }
        }
        for i in self.tray.as_mut().map_or(vec![], Tray::old) {
            self.take(i as usize);
        }
    }

    /// The lift goes up, and wakes what lies on it: resting chips stay where they are, whatever comes.
    fn push_up(&mut self) {
        let Some(lift) = &mut self.lift else { return };
        let (at, Some(wide)) = (lift.at, lift.push(&mut self.world)) else { return };
        for i in 0..self.pieces.len() {
            let b = &self.world.bodies[i];
            let far = wide + if self.pieces[i].kind == A_CHIP { 2.5 } else { 5.5 };
            if b.rests && self.pieces[i].place == Place::Table && (b.pos.x - at.x).hypot(b.pos.z - at.z) < far {
                let (v, w) = self.world.motion(i);
                self.world.kick(i, v, w);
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
                // With the gaps closed the only way out is in front, also around the corner.
                let closed = self.flaps.as_ref().is_some_and(|f| f.out >= 1.0);
                let front = (closed || p.x.abs() < self.half_w) && p.z > self.front;
                self.fell(i, if front { What::Front } else { What::Side }, p);
            }
        }
        let kept = self.pieces[i].place == Place::Tray && self.tray.is_some() && p.y > tray::FLOOR - 1.0;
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
                tray.on.push_back(i as u32);
            }
        } else {
            self.lost += 1;
            self.pieces[i].place = Place::Side;
        }
    }
    fn forget(&mut self, i: usize) {
        if let Some(tray) = &mut self.tray {
            tray.on.retain(|k| *k != i as u32);
        }
        self.take(i);
    }

    /// The number of the newest piece: everything after this gets a higher one.
    pub fn serial_now(&self) -> u32 {
        self.serial
    }
    /// Those on the pins and out of a dispenser count: they are on their way.
    pub fn on_table(&self) -> usize {
        self.pieces.iter().filter(|p| matches!(p.place, Place::Table | Place::Pins | Place::Thrown | Place::Rising)).count()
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
