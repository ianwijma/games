//! What the page sees: plain functions and lists of numbers in memory. `src/engine.ts` is the other
//! side, and the only one that calls these. One file holds one table: a second table is a second
//! instance of the file.

use crate::machine::*;
use crate::math::*;
use crate::parts::{dispensers, pins, tray, Kit, Prize};
use crate::save::MOST_PRIZES;
use crate::world::With;

/// Numbers per piece, event and knock in the lists. `engine.ts` has the same.
const POSE: usize = 8;

#[derive(Default)]
struct Page {
    machine: Option<Machine>,
    /// The parts of the next machine that opens.
    kit: Kit,
    /// What the page wrote for us: tags, or a saved table.
    input: Vec<u8>,
    saved: Vec<u8>,
    poses: Vec<f32>,
    serials: Vec<u32>,
    events: Vec<f32>,
    knocks: Vec<f32>,
    facts: Vec<f32>,
}

static mut PAGE: Option<Page> = None;

/// The page has one thread, so there is never a second one in here.
#[allow(static_mut_refs)]
fn page() -> &'static mut Page {
    unsafe { PAGE.get_or_insert_with(Page::default) }
}
fn m() -> &'static mut Machine {
    page().machine.as_mut().expect("no table is open")
}
fn tags(from: usize, n: usize) -> Vec<u16> {
    page().input[from * 2..(from + n) * 2].chunks_exact(2).map(|b| u16::from_le_bytes([b[0], b[1]])).collect()
}
fn steps(lighter: u32) -> crate::world::Steps {
    if lighter > 0 {
        Machine::LIGHTER
    } else {
        Machine::FULL
    }
}

/// Room for `bytes` that the page is going to write.
#[no_mangle]
pub extern "C" fn input(bytes: usize) -> *mut u8 {
    let input = &mut page().input;
    input.clear();
    input.resize(bytes, 0);
    input.as_mut_ptr()
}

/// The parts of the machine: call it before `open`, `open_played` or `load`. `sides`: 1 is a dispenser
/// on the left, 2 on the right, 3 is both. The input has four numbers (f32) for every prize: how wide,
/// how thick and how long it is, and its weight.
#[no_mangle]
pub extern "C" fn kit(tray: u32, rows: usize, sides: u32, prizes: usize) {
    let numbers: Vec<f32> = page().input.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    page().kit = Kit {
        tray: tray > 0,
        pins: rows.min(pins::MOST_ROWS),
        dispensers: [sides & 1 > 0, sides & 2 > 0],
        prizes: numbers.chunks_exact(4).take(prizes.min(MOST_PRIZES)).map(|n| Prize { h: v3(n[0], n[1], n[2]) * 0.5, weight: n[3] }).collect(),
    };
}

/// A new table. The input has a tag for every chip, then one for every card.
#[no_mangle]
pub extern "C" fn open(seed: u32, size: f32, chips: usize, cards: usize, lighter: u32) {
    // Let go of the old one first, so two never stand in memory together.
    page().machine = None;
    let mut w = Machine::new(steps(lighter), size, &page().kit);
    w.rng = Rng::seeded(seed);
    w.fill_where(&tags(0, chips), |_, _| true);
    for (k, tag) in tags(chips, cards).into_iter().enumerate() {
        let x = ((k as f32 + 0.5) / cards as f32 * 2.0 - 1.0) * (w.half_w - 5.0);
        let y = 1.5 + chips as f32 / (size * size) * 0.006;
        let turn = w.rng.range(-0.6, 0.6);
        w.card(v3(x, y, w.front - 7.0), Quat::axis_angle(v3(0.0, 1.0, 0.0), turn), tag);
    }
    page().machine = Some(w);
}

/// A new table that has been played in. The input has tags for the chips, then for the cards.
#[no_mangle]
pub extern "C" fn open_played(seed: u32, chips: usize, cards: usize, lighter: u32) {
    page().machine = None;
    page().machine = Some(Machine::played(steps(lighter), &page().kit, seed, &tags(0, chips), &tags(chips, cards)));
}

/// The table in the first `bytes` of the input. 0 when it is not one of this version: then nothing
/// is open.
#[no_mangle]
pub extern "C" fn load(bytes: usize, lighter: u32) -> u32 {
    page().machine = None;
    page().machine = Machine::load(&page().input[..bytes], steps(lighter), &page().kit);
    page().machine.is_some() as u32
}
/// Writes the table down, and says how many bytes that is. `saved` says where.
#[no_mangle]
pub extern "C" fn save() -> usize {
    page().saved = m().save();
    page().saved.len()
}
#[no_mangle]
pub extern "C" fn saved() -> *const u8 {
    page().saved.as_ptr()
}

/// One picture of 1/60 s. Afterwards `events` and `knocks` have what happened in it.
#[no_mangle]
pub extern "C" fn step() {
    m().frame();
}
#[no_mangle]
pub extern "C" fn moving(on: u32) {
    m().moving = on > 0;
}
#[no_mangle]
pub extern "C" fn drop_chip(x: f32, tag: u32) {
    m().drop(x, tag as u16);
}
#[no_mangle]
pub extern "C" fn deal(x: f32, z: f32, turn: f32, face_down: u32, tag: u32) {
    m().deal(x, z, turn, face_down > 0, tag as u16);
}
/// Something out of a dispenser: `right` 0 or 1, `kind` as in `poses`. 0 when there is no such thing.
#[no_mangle]
pub extern "C" fn dispense(right: u32, kind: u32, face_down: u32, tag: u32) -> u32 {
    m().dispense(if right > 0 { 1.0 } else { -1.0 }, kind as u8, face_down > 0, tag as u16).is_some() as u32
}
/// Many chips at once, spread over the shelf. The input has their tags.
#[no_mangle]
pub extern "C" fn rain(chips: usize) {
    m().rain(&tags(0, chips));
}
/// `count` towers on the table, one next to the other. The input has `n` tags for their chips. What
/// had to make room is in `events` until the next step. `how`: see `Build`.
#[no_mangle]
pub extern "C" fn towers(count: usize, layers: usize, how: u32, n: usize) {
    let w = m();
    w.build = Build::of(how);
    w.events.clear();
    w.towers_on_table(count, layers, &tags(0, n));
}

/// Places for pieces, also the empty ones.
#[no_mangle]
pub extern "C" fn places() -> usize {
    m().pieces.len()
}
/// Per place: x y z, the turn as x y z (its w is never negative), the tag, and what it is: 0 a chip,
/// 1 a card, -1 nothing.
#[no_mangle]
pub extern "C" fn poses() -> *const f32 {
    let (w, out) = (m(), &mut page().poses);
    out.clear();
    out.reserve(w.pieces.len() * POSE);
    for (i, piece) in w.pieces.iter().enumerate() {
        if piece.place == Place::Empty {
            out.extend([0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, -1.0]);
            continue;
        }
        let (p, q) = w.pose(i);
        let s = if q.w < 0.0 { -1.0 } else { 1.0 };
        out.extend([p.x, p.y, p.z, q.x * s, q.y * s, q.z * s, piece.tag as f32, piece.kind as f32]);
    }
    out.as_ptr()
}
/// Per place: the number of the piece. Another number means another piece.
#[no_mangle]
pub extern "C" fn serials() -> *const u32 {
    let (w, out) = (m(), &mut page().serials);
    out.clear();
    out.extend(w.pieces.iter().map(|p| p.serial));
    out.as_ptr()
}

#[no_mangle]
pub extern "C" fn event_count() -> usize {
    m().events.len()
}
/// Per event: what (0 front, 1 side, 2 taken, 3 through the pins), the tag, the kind as in `poses`, its number, x y z.
#[no_mangle]
pub extern "C" fn events() -> *const f32 {
    let (w, out) = (m(), &mut page().events);
    out.clear();
    for e in &w.events {
        out.extend([e.what as u32 as f32, e.piece.tag as f32, e.piece.kind as f32, e.piece.serial as f32, e.at.x, e.at.y, e.at.z]);
    }
    out.as_ptr()
}
#[no_mangle]
pub extern "C" fn knock_count() -> usize {
    m().world.knocks.len()
}
/// Per knock: how fast (cm/s), x y z, what (0 a chip, 1 a card or a prize), and on what (0 a chip, 1 a
/// card or a prize, 2 a floor of the machine, 3 one of its walls, 4 a pin).
#[no_mangle]
pub extern "C" fn knocks() -> *const f32 {
    let (w, out) = (m(), &mut page().knocks);
    out.clear();
    let tray = w.tray.as_ref().map(|t| t.floor as u32);
    for k in &w.world.knocks {
        let kind = |i: u32| (w.pieces[i as usize].kind != A_CHIP) as u32 as f32;
        let on = match k.with {
            With::Body(b) => kind(b),
            // The table, the shelf and the floor of the tray.
            With::Block(b) if b == 0 || b == w.shelf as u32 || Some(b) == tray => 2.0,
            With::Block(_) => 3.0,
            With::Pin => 4.0,
        };
        out.extend([k.speed, k.at.x, k.at.y, k.at.z, kind(k.a), on]);
    }
    out.as_ptr()
}

/// The measures of the machine, for the drawing, one after the other: `readFacts` in `engine.ts` reads
/// them in the same order. Every part begins with how many there are of it.
#[no_mangle]
pub extern "C" fn facts() -> *const f32 {
    let (w, out) = (m(), &mut page().facts);
    out.clear();
    out.extend([w.half_w, w.front, w.back, w.wall_end, w.rest, w.stroke, SHELF_TOP]);
    out.extend([CHIP_R, CHIP_H, BEVEL, CARD.x, CARD.y, CARD.z]);
    // Where a chip waits in the slot, and how far it leans back.
    let (slot, lean) = w.pins.as_ref().map_or((v3(0.0, SLOT.0, w.back + SLOT.1), 0.0), |p| (p.place(0.0, p.start), pins::LEAN));
    out.extend([slot.y, slot.z, lean]);
    match &w.tray {
        Some(_) => out.extend([1.0, tray::FLOOR, tray::DEEP, tray::WALL]),
        None => out.push(0.0),
    }
    match &w.pins {
        Some(p) => {
            out.extend([p.at.len() as f32, p.edge.y, p.edge.z, pins::LEAN, p.start, pins::PIN_R]);
            out.extend(p.at.iter().flat_map(|(x, up)| [*x, *up]));
        }
        None => out.push(0.0),
    }
    let sides: Vec<f32> = [-1.0, 1.0].into_iter().filter(|s| w.dispensers.as_ref().is_some_and(|d| d.has[(*s > 0.0) as usize])).collect();
    out.push(sides.len() as f32);
    for side in sides {
        let foot = w.dispensers.as_ref().map_or(V3::ZERO, |d| d.foot(side));
        out.extend([side, foot.x, foot.y, foot.z, dispensers::SLOPE]);
    }
    out.as_ptr()
}
#[no_mangle]
pub extern "C" fn shelf_z() -> f32 {
    m().shelf_z
}
#[no_mangle]
pub extern "C" fn on_table() -> usize {
    m().on_table()
}
/// How many pieces are awake: what a picture costs.
#[no_mangle]
pub extern "C" fn awake() -> u32 {
    m().world.counts.awake
}
/// Equal numbers mean equal tables, down to the last bit.
#[no_mangle]
pub extern "C" fn hash() -> u32 {
    m().hash()
}
