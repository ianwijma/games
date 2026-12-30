//! What the page sees: plain functions and lists of numbers in memory. `src/engine.ts` is the other side, and the only one that
//! calls these. One file holds one machine: a second one is a second instance of the file.
use crate::machine::*;
use crate::math::*;
use crate::rig::*;
use crate::world::steps_for;

#[derive(Default)]
struct Page {
    machine: Option<Machine>,
    kinds: Vec<Toy>,
    /// What the page wrote for us: kinds, toys, or a saved machine.
    input: Vec<u8>,
    saved: Vec<u8>,
    poses: Vec<f32>,
    serials: Vec<u32>,
    knocks: Vec<f32>,
    fell: Vec<f32>,
    facts: Vec<f32>,
}

static mut PAGE: Option<Page> = None;

/// The page has one thread, so there is never a second one in here.
#[allow(static_mut_refs)]
fn page() -> &'static mut Page {
    unsafe { PAGE.get_or_insert_with(Page::default) }
}
fn m() -> &'static mut Machine {
    page().machine.as_mut().expect("no machine is open")
}
/// Two numbers of 16 bits for every toy: its kind and its tag.
fn toys(n: usize) -> Vec<(u8, u16)> {
    page().input[..n * 4].chunks_exact(4).map(|b| (b[0], u16::from_le_bytes([b[2], b[3]]))).collect()
}

/// Room for `bytes` that the page is going to write.
#[no_mangle]
pub extern "C" fn input(bytes: usize) -> *mut u8 {
    let input = &mut page().input;
    input.clear();
    input.resize(bytes, 0);
    input.as_mut_ptr()
}
/// One more kind of toy: call it for each, before `open` or `load`. The input has seven numbers (f32) for each of its `parts`: both
/// ends, and how thick it is. Then eleven for every block: the middle, the whole size, how round its edges are, and its turn.
#[no_mangle]
pub extern "C" fn kind(parts: usize, mass: f32, grip: f32, rolls: f32) {
    let numbers: Vec<f32> = page().input.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let (rods, flat) = numbers.split_at(parts * 7);
    let parts = rods.chunks_exact(7).map(|n| Part { a: v3(n[0], n[1], n[2]), b: v3(n[3], n[4], n[5]), r: n[6] }).collect();
    let block = |n: &[f32]| {
        let turn = Quat { x: n[7], y: n[8], z: n[9], w: n[10] };
        Block::new(v3(n[0], n[1], n[2]), v3(n[3], n[4], n[5]), n[6], turn.unit())
    };
    page().kinds.push(Toy { parts, blocks: flat.chunks_exact(11).map(block).collect(), mass, grip, rolls });
}
/// A new machine. The input has its toys. `full`: they lie in it already. Else they are poured in now.
#[no_mangle]
pub extern "C" fn open(seed: u32, n: usize, full: u32) {
    let mut one = Machine::new(steps_for(&page().kinds), page().kinds.clone(), seed);
    one.pour(&toys(n));
    if full > 0 {
        one.settle(150);
    }
    page().machine = Some(one);
}
/// The machine in the input. 0 when it is not one of this version: then nothing is open.
#[no_mangle]
pub extern "C" fn load(seed: u32, bytes: usize) -> u32 {
    page().machine = Machine::load(steps_for(&page().kinds), page().kinds.clone(), seed, &page().input[..bytes]);
    page().machine.is_some() as u32
}
/// Writes the machine down, and says how many bytes that is. `saved` says where.
#[no_mangle]
pub extern "C" fn save() -> usize {
    page().saved = m().save();
    page().saved.len()
}
#[no_mangle]
pub extern "C" fn saved() -> *const u8 {
    page().saved.as_ptr()
}
/// More toys from above. The input has them.
#[no_mangle]
pub extern "C" fn pour(n: usize) {
    m().pour(&toys(n));
}

/// One picture of 1/60 s. Afterwards `knocks` and `fell` have what happened in it.
#[no_mangle]
pub extern "C" fn step() {
    m().frame();
}
/// How hard the claw grabs and how fast it goes, for as long as this machine is open. Both are 1 without this.
#[no_mangle]
pub extern "C" fn claw(grab: f32, pace: f32) {
    m().grab = grab;
    m().pace = pace;
}
#[no_mangle]
pub extern "C" fn stick(x: f32, z: f32) {
    m().stick = (x, z);
}
/// 0 when the claw is busy, or toys still come in.
#[no_mangle]
pub extern "C" fn drop_claw() -> u32 {
    m().drop() as u32
}

/// Blows what the claw cannot reach to the middle, when fewer than `least` toys lie within reach.
#[no_mangle]
pub extern "C" fn nudge(least: usize) {
    m().nudge(least);
}

/// Where the claw is in its round (`Phase`), pictures since that began, whether toys still come in, and how many there are.
#[no_mangle]
pub extern "C" fn phase() -> u32 {
    m().phase as u32
}
#[no_mangle]
pub extern "C" fn since() -> u32 {
    m().since
}
#[no_mangle]
pub extern "C" fn pouring() -> u32 {
    m().pouring() as u32
}
#[no_mangle]
pub extern "C" fn left() -> usize {
    m().left()
}
/// Does the claw have something with it, high above the pile?
#[no_mangle]
pub extern "C" fn holds() -> u32 {
    m().held().is_some() as u32
}
/// How deep things are in each other now, in centimetre. For the tests.
#[no_mangle]
pub extern "C" fn overlap() -> f32 {
    crate::exact::overlap(m()).worst() as f32
}

/// Places for toys, also the empty ones.
#[no_mangle]
pub extern "C" fn places() -> usize {
    m().items.len()
}
/// The rail (3), the end of the rope at the claw (3), how fast the rail goes and how fast the rope gets longer. Then for each part of
/// the claw, and then for each place, nine numbers: x y z, the turn as x y z w, the kind (-1: empty) and the tag.
#[no_mangle]
pub extern "C" fn poses() -> *const f32 {
    let (m, out) = (m(), &mut page().poses);
    out.clear();
    let hub = m.world.claw_pose(0);
    let tied = hub.0 + hub.1.turn(V3::UP * TOP);
    out.extend([m.top.x, m.top.y, m.top.z, tied.x, tied.y, tied.z, m.speed.len(), m.pay]);
    let mut add = |(at, q): (V3, Quat), kind: f32, tag: f32| out.extend([at.x, at.y, at.z, q.x, q.y, q.z, q.w, kind, tag]);
    for k in 0..=FINGERS {
        add(m.world.claw_pose(k), k as f32, 0.0);
    }
    for (i, it) in m.items.iter().enumerate() {
        add(m.world.pose(i), if it.at == Where::Gone { -1.0 } else { it.kind as f32 }, it.tag as f32);
    }
    out.as_ptr()
}
/// Per place: the number of its toy. Another number means another toy.
#[no_mangle]
pub extern "C" fn serials() -> *const u32 {
    let (m, out) = (m(), &mut page().serials);
    out.clear();
    out.extend(m.items.iter().map(|i| i.serial));
    out.as_ptr()
}
#[no_mangle]
pub extern "C" fn fell_count() -> usize {
    m().fell.len()
}
/// What fell in the hole, per toy: its kind, its tag, its number.
#[no_mangle]
pub extern "C" fn fell() -> *const f32 {
    let (m, out) = (m(), &mut page().fell);
    out.clear();
    for &i in &m.fell {
        let it = m.items[i];
        out.extend([it.kind as f32, it.tag as f32, it.serial as f32]);
    }
    out.as_ptr()
}
#[no_mangle]
pub extern "C" fn knock_count() -> usize {
    m().world.knocks.len()
}
/// Per knock: how fast (cm/s), x y z, the kind of the toy (-1: the claw itself), and on what (`On`).
#[no_mangle]
pub extern "C" fn knocks() -> *const f32 {
    let (m, out) = (m(), &mut page().knocks);
    out.clear();
    for k in &m.world.knocks {
        let kind = k.toy.map_or(-1.0, |i| m.items[i].kind as f32);
        out.extend([k.speed, k.at.x, k.at.y, k.at.z, kind, k.on as u32 as f32]);
    }
    out.as_ptr()
}

/// The measures, one after the other: `readFacts` in `engine.ts` reads them in the same order. The box, the hole, the rail and how far
/// the claw goes, then the parts of the claw: how many, and seven numbers for each.
#[no_mangle]
pub extern "C" fn facts() -> *const f32 {
    let out = &mut page().facts;
    out.clear();
    out.extend([HALF_W, HALF_D, HOLE_X, HOLE_Z, RIM, RIM_THICK, GONE, RAIL, HOME.x, HOME.z, REACH_X, REACH_BACK, REACH_FRONT, SHORT, TOP]);
    let hand: Vec<Vec<Part>> = std::iter::once(hub()).chain((0..FINGERS).map(finger)).collect();
    out.push(hand.len() as f32);
    for parts in hand {
        out.push(parts.len() as f32);
        for p in parts {
            out.extend([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z, p.r]);
        }
    }
    out.as_ptr()
}
#[no_mangle]
pub extern "C" fn hash() -> u32 {
    m().hash()
}
