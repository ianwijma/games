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
use crate::sizes::SIZES;
use crate::world::Steps;

const VERSION: u8 = 1;
// The first byte of a piece. Its two lowest bits say where it is: on the table, in the tray, at the
// side, or led by a part. Then these, and which prize it is plus one (0 is a card). Of a chip that same
// place says its size: 0 is the usual one, and so is every chip from before there were others.
const FLAT: u8 = 4;
const FALLS: u8 = 8;
/// Led by a part: thrown, and not on the pins. On the table: part of a tower that comes up.
const THROWN: u8 = 128;
/// More sizes than this, besides the usual one, do not fit in there.
pub const MOST_SIZES: usize = 7;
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

/// Tables that were played until they gave back what they got: one with usual chips, and one with the sizes
/// of `sizes.rs`. `bin/played.rs` makes them.
const PLAYED: &[u8] = include_bytes!("played.bin");
const PLAYED_SIZES: &[u8] = include_bytes!("played-sizes.bin");

impl Machine {
    /// A new table that is already in balance: 720 chips or 500 with sizes, and as many cards as there are tags for,
    /// at most 3. The tags of the chips go to them one by one, and start again when there are too few.
    /// Half of the seeds give it mirrored, and after a few chips no two are alike.
    pub fn played(steps: Steps, kit: &Kit, seed: u32, chips: &[Chip], cards: &[u16]) -> Machine {
        // Any other set of sizes needs a table of its own: here all chips of that game are usual ones.
        let sizes = kit.chips == SIZES;
        let bare = Kit { chips: if sizes { kit.chips.clone() } else { vec![] }, ..Kit::default() };
        let from = Machine::load(if sizes { PLAYED_SIZES } else { PLAYED }, steps, &bare).expect("the table was made with this version");
        Machine::anew(&from, steps, kit, seed, chips, cards)
    }
    /// What lies on this table as a new one, with other tags. A chip keeps its size, so it gets the next
    /// tag of that size.
    pub fn anew(from: &Machine, steps: Steps, kit: &Kit, seed: u32, chips: &[Chip], cards: &[u16]) -> Machine {
        let mut m = Machine::new(steps, from.size, kit);
        m.rng = Rng::seeded(seed);
        m.tick = from.tick;
        m.shelf_z = from.shelf_z;
        let mirror = m.rng.next() < 0.5;
        let (mut chip, mut card) = ([0; MOST_SIZES + 1], 0);
        let by_size: Vec<Vec<u16>> = (0..=MOST_SIZES).map(|k| chips.iter().filter(|c| c.size as usize == k).map(|c| c.tag).collect()).collect();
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
                let size = piece.size.min(MOST_SIZES as u8);
                let k = size as usize;
                m.chip(p, q, Chip { tag: tag(&by_size[k], &mut chip[k]), size });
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
                Place::Rising => THROWN,
                _ => 0,
            };
            let which = if piece.kind == A_CHIP { piece.size } else { piece.kind - A_CARD };
            pen.u8(place | ((piece.kind != A_CHIP) as u8 * FLAT) | (falls as u8 * FALLS) | ((which & 7) << 4));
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
        let mut rising = vec![];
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
            let which = Chip { tag, size: if kind == A_CHIP { what >> 4 & 7 } else { 0 } };
            let h = m.half_of(kind, which.size)?;
            // The dispensers are beside the table. When they are gone, what they held falls on it.
            let inside = m.half_w - h.x.max(h.z) - 0.5;
            let outside = what & 3 == 3 && what & THROWN > 0 && m.dispensers.is_none();
            let at = if outside { v3(at.x.clamp(-inside, inside), at.y, at.z) } else { at };
            let i = m.any(kind, at, q, which)?;
            if what & FALLS > 0 {
                m.world.kick(i, v, w);
            }
            match (what & 3, what & THROWN > 0) {
                (0, false) => {}
                (0, true) => rising.push(i),
                (1, _) => {
                    m.pieces[i].place = Place::Tray;
                    in_tray.push_back(i as u32);
                }
                (2, _) => m.pieces[i].place = Place::Side,
                (_, false) => {
                    if let Some(pins) = &mut m.pins {
                        pins.put(i as u32, h.x, at, v, w);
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
        m.rise_again(&rising);
        // The pieces were counted again from 1. The next one gets the number it would have had.
        m.serial = serial.max(m.serial);
        if let Some(tray) = &mut m.tray {
            tray.on = in_tray;
        }
        // Nothing may come after it: then it is something else.
        eye.0.is_empty().then_some(m)
    }

    /// A tower that was on its way up when the table was saved goes on. The lowest one of it says how far it
    /// was. Without a lift it falls on the table, from above everything that lies there.
    fn rise_again(&mut self, on: &[usize]) {
        let half = |m: &Machine, i: usize| m.half_of(m.pieces[i].kind, m.pieces[i].size).map_or(0.0, |h| h.y);
        let lowest = on.iter().map(|i| self.pose(*i).0.y - half(self, *i)).fold(f32::MAX, f32::min);
        if on.is_empty() {
            return;
        }
        let left = 0.001 - lowest;
        let Some(mut lift) = self.lift.take() else {
            for &i in on {
                self.world.bodies[i].pos.y += left + 8.0;
            }
            return;
        };
        let (mut wide, mut high, mut top) = (0.0f32, 0.0f32, None);
        let mut ends = vec![];
        for &i in on {
            let end = self.pose(i).0 + v3(0.0, left, 0.0);
            if self.pieces[i].kind == A_CHIP {
                wide = wide.max((end.x - lift.at.x).hypot(end.z - lift.at.z) + self.chip_r(self.pieces[i].size));
                high = high.max(end.y + half(self, i));
            } else {
                top = self.half_of(self.pieces[i].kind, 0);
            }
            self.led(i, Place::Rising);
            ends.push((i, end));
        }
        lift.go(&mut self.world, ends, wide, high, top);
        lift.skip(&mut self.world, left);
        self.lift = Some(lift);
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
        let kit = Kit { tray: true, pins: 5, dispensers: [true; 2], prizes: vec![Prize { h: v3(2.0, 0.2, 2.5), weight: 12.0 }; MOST_PRIZES], ..Kit::default() };
        let mut m = Machine::new(Machine::FULL, 1.0, &kit);
        m.fill_where(&(0..200).map(|k| Chip::from(k * 3)).collect::<Vec<_>>(), |_, _| true);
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

    /// Whoever has a game going on keeps it: these bytes were saved before there were chip sizes.
    #[test]
    fn an_old_table_has_usual_chips() {
        let kit = Kit { chips: SIZES.to_vec(), lift: true, ..Kit::default() };
        let m = Machine::load(PLAYED, Machine::FULL, &kit).expect("it loads");
        assert!(m.pieces.len() > 700 && m.pieces.iter().all(|p| p.size == 0 && p.place == Place::Table));
        assert_eq!(m.save(), PLAYED, "and saves the same again");
    }

    #[test]
    fn a_tower_that_comes_up_is_saved() {
        let kit = Kit { chips: SIZES.to_vec(), lift: true, ..Kit::default() };
        let mut m = Machine::new(Machine::FULL, 1.0, &kit);
        let chips: Vec<Chip> = (0..30).map(|k| Chip { tag: k, size: (k % 5) as u8 }).collect();
        assert!(m.raise(&chips, Some((A_CARD, 99))));
        for _ in 0..20 {
            m.frame();
        }
        let bytes = m.save();
        let mut back = Machine::load(&bytes, Machine::FULL, &kit).expect("it loads");
        assert_eq!(back.save(), bytes);
        let seen = |m: &Machine| m.pieces.iter().map(|p| (p.place, p.kind, p.tag, p.size)).collect::<Vec<_>>();
        assert_eq!(seen(&back), seen(&m));
        // Both are up at the same moment, and their chips are in the same places.
        for m in [&mut m, &mut back] {
            for _ in 0..80 {
                m.frame();
            }
            assert!(m.pieces.iter().all(|p| p.place == Place::Table));
        }
        let far = (0..m.pieces.len()).map(|i| (m.pose(i).0 - back.pose(i).0).len()).fold(0.0, f32::max);
        assert!(far < 0.05, "{far} cm from each other");
        // Without a lift the tower falls on the table: nobody is lost.
        let mut none = Machine::load(&bytes, Machine::FULL, &Kit { lift: false, ..kit }).expect("it loads");
        for _ in 0..90 {
            none.frame();
        }
        assert_eq!(none.on_table() + (none.won + none.lost) as usize, 31);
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
