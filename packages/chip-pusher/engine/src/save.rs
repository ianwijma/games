//! A table as bytes, and back. About 15 bytes a chip: 1,000 chips are 15 KB.
//!
//! Saved are the places, the turns, the speeds of what still falls, the shelf and the dice. Not saved
//! is what presses on what: the engine finds that again in the first pictures, and `check saves`
//! says how far a chip moves by that.
//!
//! Also not saved are the parts of the machine: the game says which ones it has when it loads. So a
//! machine can get a new part, and the games that people have going on just go on.
//!
//! Whoever changes this gives `VERSION` the next number. A table of another version does not load.

use std::collections::VecDeque;

use crate::machine::*;
use crate::math::*;
use crate::parts::Kit;
use crate::world::Steps;

const VERSION: u8 = 1;
// The first byte of a piece. Its two lowest bits say where it is: on the table, in the tray, at the
// side, or led by a part. Then these, and which prize it is plus one (0 is a card).
const FLAT: u8 = 4;
const FALLS: u8 = 8;
const THROWN: u8 = 128;
/// More prizes than this do not fit in there.
pub const MOST_PRIZES: usize = 7;
/// More pieces than this is not a table of ours.
const MOST: usize = 12_000;
/// Steps in a centimetre: a place is right to 0.006 mm.
const FINE: f32 = 800.0;
const SPEED: f32 = 40.0;
const SPIN: f32 = 100.0;

struct Pen(Vec<u8>);
impl Pen {
    fn u8(&mut self, v: u8) {
        self.0.push(v);
    }
    fn u16(&mut self, v: u16) {
        self.0.extend(v.to_le_bytes());
    }
    fn u32(&mut self, v: u32) {
        self.0.extend(v.to_le_bytes());
    }
    /// In steps, kept inside what fits.
    fn step(&mut self, v: f32, fine: f32) {
        self.0.extend(((v * fine).round().clamp(-32767.0, 32767.0) as i16).to_le_bytes());
    }
    fn v3(&mut self, v: V3, fine: f32) {
        for k in [v.x, v.y, v.z] {
            self.step(k, fine);
        }
    }
}

struct Eye<'a>(&'a [u8]);
impl Eye<'_> {
    fn some<const N: usize>(&mut self) -> Option<[u8; N]> {
        let (now, later) = self.0.split_first_chunk::<N>()?;
        self.0 = later;
        Some(*now)
    }
    fn u8(&mut self) -> Option<u8> {
        self.some::<1>().map(|b| b[0])
    }
    fn u16(&mut self) -> Option<u16> {
        self.some().map(u16::from_le_bytes)
    }
    fn u32(&mut self) -> Option<u32> {
        self.some().map(u32::from_le_bytes)
    }
    fn step(&mut self, fine: f32) -> Option<f32> {
        self.some().map(|b| i16::from_le_bytes(b) as f32 / fine)
    }
    fn v3(&mut self, fine: f32) -> Option<V3> {
        Some(v3(self.step(fine)?, self.step(fine)?, self.step(fine)?))
    }
}

/// A turn in 6 bytes: the largest of its four numbers is left out, the other three say what it was.
fn pack_turn(q: Quat) -> u64 {
    let k = [q.x, q.y, q.z, q.w];
    let big = (0..4).fold(0, |a, b| if k[b].abs() > k[a].abs() { b } else { a });
    let sign = if k[big] < 0.0 { -1.0 } else { 1.0 };
    let mut out = big as u64;
    for (i, v) in k.into_iter().enumerate() {
        if i != big {
            let part = (v * sign * std::f32::consts::SQRT_2 * 0.5 + 0.5).clamp(0.0, 1.0);
            out = out << 15 | (part * 32767.0).round() as u64;
        }
    }
    out
}
fn unpack_turn(bits: u64) -> Quat {
    let big = (bits >> 45 & 3) as usize;
    let mut k = [0.0f32; 4];
    let mut sum = 0.0;
    let mut at = 45;
    for (i, k) in k.iter_mut().enumerate() {
        if i != big {
            at -= 15;
            *k = ((bits >> at & 0x7fff) as f32 / 32767.0 - 0.5) * std::f32::consts::SQRT_2;
            sum += *k * *k;
        }
    }
    k[big] = (1.0 - sum).max(0.0).sqrt();
    let l = 1.0 / k.iter().map(|k| k * k).sum::<f32>().sqrt();
    Quat { x: k[0] * l, y: k[1] * l, z: k[2] * l, w: k[3] * l }
}

/// A table that was played until it gave back what it got. `bin/played.rs` makes it.
const PLAYED: &[u8] = include_bytes!("played.bin");

impl Machine {
    /// A new table that is already in balance: about 640 chips, and as many cards as there are tags for,
    /// at most 3. The tags of the chips go to them one by one, and start again when there are too few.
    /// Half of the seeds give it mirrored, and after a few chips no two are alike.
    pub fn played(steps: Steps, kit: &Kit, seed: u32, chips: &[u16], cards: &[u16]) -> Machine {
        let from = Machine::load(PLAYED, steps, &Kit::default()).expect("the table was made with this version");
        Machine::anew(&from, steps, kit, seed, chips, cards)
    }
    /// What lies on this table as a new one, with other tags.
    pub fn anew(from: &Machine, steps: Steps, kit: &Kit, seed: u32, chips: &[u16], cards: &[u16]) -> Machine {
        let mut m = Machine::new(steps, from.size, kit);
        m.rng = Rng::seeded(seed);
        m.tick = from.tick;
        m.shelf_z = from.shelf_z;
        let mirror = m.rng.next() < 0.5;
        let (mut chip, mut card) = (0, 0);
        let tag = |tags: &[u16], next: &mut usize| {
            *next += 1;
            if tags.is_empty() {
                0
            } else {
                tags[(*next - 1) % tags.len()]
            }
        };
        // Only as many cards as there are tags for, those that are the furthest from the front.
        let mut lying: Vec<(usize, f32)> = (0..from.pieces.len()).filter(|i| from.pieces[*i].kind == A_CARD).map(|i| (i, from.pose(i).0.z)).collect();
        lying.sort_by(|a, b| a.1.total_cmp(&b.1));
        lying.truncate(cards.len());
        for (i, piece) in from.pieces.iter().enumerate().filter(|(_, p)| p.place == Place::Table) {
            if piece.kind == A_CARD && !lying.iter().any(|l| l.0 == i) {
                continue;
            }
            let (mut p, mut q) = from.pose(i);
            if mirror {
                p.x = -p.x;
                q = Quat { y: -q.y, z: -q.z, ..q };
            }
            if piece.kind == A_CARD {
                m.card(p, q, tag(cards, &mut card));
            } else {
                m.chip(p, q, tag(chips, &mut chip));
            }
        }
        m
    }

    pub fn save(&self) -> Vec<u8> {
        // The tray last, the oldest first, so that order comes back as well.
        let loose = (0..self.pieces.len()).filter(|i| !matches!(self.pieces[*i].place, Place::Tray | Place::Empty));
        let tray = self.tray.iter().flat_map(|t| &t.on).map(|i| *i as usize);
        let all: Vec<usize> = loose.chain(tray).collect();
        let mut pen = Pen(Vec::with_capacity(32 + all.len() * 16));
        pen.u8(VERSION);
        pen.u8(self.tray.is_some() as u8 | (self.moving as u8) << 1);
        pen.u16((self.size * 1000.0).round() as u16);
        pen.u16(self.tick as u16);
        pen.u32(self.rng.0);
        pen.u32(self.serial);
        pen.u32(self.won);
        pen.u32(self.lost);
        pen.u16(all.len() as u16);
        for i in all {
            let (piece, body) = (&self.pieces[i], &self.world.bodies[i]);
            let (v, w) = self.world.motion(i);
            let falls = !body.rests && (v.len2() > 1.0 || w.len2() > 1.0);
            let place = match piece.place {
                Place::Tray => 1,
                Place::Side => 2,
                Place::Pins => 3,
                Place::Thrown => 3 | THROWN,
                _ => 0,
            };
            pen.u8(place | (piece.kind != A_CHIP) as u8 * FLAT | falls as u8 * FALLS | (piece.kind.max(A_CARD) - A_CARD) << 4);
            pen.u16(piece.tag);
            pen.v3(v3(body.pos.x / self.size, body.pos.y, body.pos.z / self.size), FINE);
            pen.0.extend(&pack_turn(body.q).to_le_bytes()[..6]);
            if falls {
                pen.v3(v, SPEED);
                pen.v3(w, SPIN);
            }
        }
        pen.0
    }

    /// On a machine with these parts. What was in a part that it does not have goes to the table, or is
    /// gone: what lay in a tray was won long ago. None when these bytes are not a table of this version,
    /// or have a prize that this machine does not know.
    pub fn load(bytes: &[u8], steps: Steps, kit: &Kit) -> Option<Machine> {
        let mut eye = Eye(bytes);
        if eye.u8()? != VERSION {
            return None;
        }
        let flags = eye.u8()?;
        let size = eye.u16()? as f32 / 1000.0;
        let tick = eye.u16()? as u32;
        if !(0.5..=3.0).contains(&size) || tick >= ROUND || flags > 3 {
            return None;
        }
        let mut m = Machine::new(steps, size, kit);
        m.moving = flags & 2 > 0;
        m.tick = tick;
        m.shelf_z = m.shelf_at(tick);
        m.rng = Rng(eye.u32()?.max(1));
        let serial = eye.u32()?;
        (m.won, m.lost) = (eye.u32()?, eye.u32()?);
        let count = eye.u16()? as usize;
        if count > MOST {
            return None;
        }
        let mut in_tray = VecDeque::new();
        for _ in 0..count {
            let what = eye.u8()?;
            let tag = eye.u16()?;
            let p = eye.v3(FINE)?;
            let q = eye.some::<6>()?;
            let q = unpack_turn(u64::from_le_bytes([q[0], q[1], q[2], q[3], q[4], q[5], 0, 0]));
            let at = v3(p.x * size, p.y, p.z * size);
            let (v, w) = if what & FALLS > 0 { (eye.v3(SPEED)?, eye.v3(SPIN)?) } else { (V3::ZERO, V3::ZERO) };
            if what & 3 == 1 && m.tray.is_none() {
                continue;
            }
            let kind = if what & FLAT > 0 { A_CARD + (what >> 4 & 7) } else { A_CHIP };
            let h = m.half_size(kind)?;
            // The dispensers are beside the table. When they are gone, what they held falls on it.
            let inside = m.half_w - h.x.max(h.z) - 0.5;
            let outside = what & 3 == 3 && what & THROWN > 0 && m.dispensers.is_none();
            let at = if outside { v3(at.x.clamp(-inside, inside), at.y, at.z) } else { at };
            let i = m.any(kind, at, q, tag)?;
            if what & FALLS > 0 {
                m.world.kick(i, v, w);
            }
            match (what & 3, what & THROWN > 0) {
                (0, _) => {}
                (1, _) => {
                    m.pieces[i].place = Place::Tray;
                    in_tray.push_back(i as u32);
                }
                (2, _) => m.pieces[i].place = Place::Side,
                (_, false) => {
                    if let Some(pins) = &mut m.pins {
                        pins.put(i as u32, at, v, w);
                        m.led(i, Place::Pins);
                    }
                }
                (_, true) => {
                    if let Some(dispensers) = &mut m.dispensers {
                        dispensers.put(i as u32, at, q, v, w, h);
                        m.led(i, Place::Thrown);
                    }
                }
            }
        }
        // The pieces were counted again from 1. The next one gets the number it would have had.
        m.serial = serial.max(m.serial);
        if let Some(tray) = &mut m.tray {
            tray.on = in_tray;
        }
        // Nothing may come after it: then it is something else.
        eye.0.is_empty().then_some(m)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parts::Prize;

    #[test]
    fn a_turn_comes_back() {
        let mut r = Rng::seeded(4);
        for _ in 0..2000 {
            let axis = v3(r.range(-1.0, 1.0), r.range(-1.0, 1.0), r.range(-1.0, 1.0));
            let q = Quat::axis_angle(axis, r.range(-7.0, 7.0));
            let back = unpack_turn(pack_turn(q));
            let same = (q.x * back.x + q.y * back.y + q.z * back.z + q.w * back.w).abs();
            assert!(same > 1.0 - 1e-6, "{q:?} became {back:?}");
        }
    }

    #[test]
    fn a_table_comes_back_and_nonsense_does_not() {
        let (m, kit) = busy();
        let bytes = m.save();
        let load = |bytes: &[u8]| Machine::load(bytes, Machine::FULL, &kit);
        let back = load(&bytes).expect("it loads");
        assert_eq!(back.save(), bytes, "and saves the same again");
        let seen = |m: &Machine| m.pieces.iter().map(|p| (p.place, p.kind, p.tag)).collect::<Vec<_>>();
        assert_eq!(seen(&back), seen(&m));
        for cut in [0, 1, 20, bytes.len() - 1] {
            assert!(load(&bytes[..cut]).is_none(), "cut at {cut}");
        }
        let mut other = bytes.clone();
        other[0] = VERSION + 1;
        assert!(load(&other).is_none(), "another version");
        other = bytes;
        other.push(0);
        assert!(load(&other).is_none(), "something behind it");
    }

    /// A machine with every part, and something in each of them.
    fn busy() -> (Machine, Kit) {
        let kit = Kit { tray: true, pins: 5, dispensers: [true; 2], prizes: vec![Prize { h: v3(2.0, 0.2, 2.5), weight: 12.0 }; MOST_PRIZES] };
        let mut m = Machine::new(Machine::FULL, 1.0, &kit);
        m.fill_where(&(0..200).map(|k| k * 3).collect::<Vec<u16>>(), |_, _| true);
        m.deal(2.0, 12.0, 0.4, true, 40_000);
        for k in 0..40 {
            if k % 10 == 0 {
                m.drop(k as f32 - 15.0, k);
            }
            m.frame();
        }
        m.dispense(1.0, A_CARD, false, 1).expect("a card");
        m.dispense(-1.0, A_PRIZE + MOST_PRIZES as u8 - 1, true, 2).expect("a prize");
        for _ in 0..3 {
            m.frame();
        }
        for place in [Place::Table, Place::Pins, Place::Thrown] {
            assert!(m.pieces.iter().any(|p| p.place == place), "something is on the {place:?}");
        }
        (m, kit)
    }

    #[test]
    fn a_table_goes_on_with_other_parts() {
        let (m, kit) = busy();
        let bytes = m.save();
        // Parts that are gone: what was in them falls on the table, and nothing is lost.
        let bare = Kit { prizes: kit.prizes, ..Kit::default() };
        let mut less = Machine::load(&bytes, Machine::FULL, &bare).expect("it loads");
        assert_eq!(less.on_table(), m.on_table());
        assert!(less.pieces.iter().all(|p| p.place == Place::Table));
        for _ in 0..60 {
            less.frame();
        }
        assert_eq!(less.on_table() + (less.won + less.lost) as usize, m.on_table());
        // A prize that nobody knows any more is not a table we can show.
        assert!(Machine::load(&bytes, Machine::FULL, &Kit::default()).is_none());
    }
}
