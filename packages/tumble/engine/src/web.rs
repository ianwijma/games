//! What the page sees: plain functions and lists of numbers in memory. `src/engine.ts` is the other side, and the only one that
//! calls these. One file holds one world: `open` begins another one in its place.
use crate::math::*;
use crate::things::*;
use crate::world::World;

#[derive(Default)]
struct Page {
    world: Option<World>,
    poses: Vec<f32>,
    knocks: Vec<f32>,
}
static mut PAGE: Option<Page> = None;

/// The page has one thread, so there is never a second one in here.
#[allow(static_mut_refs)]
fn page() -> &'static mut Page {
    unsafe { PAGE.get_or_insert_with(Page::default) }
}
fn w() -> &'static mut World {
    page().world.as_mut().expect("no world is open")
}
fn turn(x: f32, y: f32, z: f32, w: f32) -> Quat {
    Quat { x, y, z, w }.unit()
}

/// An empty world. `parts`: pictures in 1/60 s.
#[no_mangle]
pub extern "C" fn open(parts: u32) {
    page().world = Some(World::new(parts));
}
/// A block that stands still: its middle, its whole size, and its turn.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn still(x: f32, y: f32, z: f32, wide: f32, high: f32, deep: f32, qx: f32, qy: f32, qz: f32, qw: f32, grip: f32, bounce: f32) {
    let block = Block::new(v3(x, y, z), v3(wide, high, deep), 0.0, turn(qx, qy, qz, qw));
    w().still(&Still { block, grip, bounce });
}
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn ball(r: f32, mass: f32, grip: f32, bounce: f32, rolls: f32, x: f32, y: f32, z: f32) -> usize {
    w().thing(&Thing { shape: Shape::Ball { r }, mass, grip, bounce, rolls }, v3(x, y, z), Quat::ONE)
}
/// `r`: how round its edges are.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn block(
    wide: f32, high: f32, deep: f32, r: f32, mass: f32, grip: f32, bounce: f32, rolls: f32, x: f32, y: f32, z: f32, qx: f32, qy: f32, qz: f32, qw: f32,
) -> usize {
    let shape = Shape::Block { size: v3(wide, high, deep), r };
    w().thing(&Thing { shape, mass, grip, bounce, rolls }, v3(x, y, z), turn(qx, qy, qz, qw))
}
/// `r`: how round its rim is.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn can(
    wide: f32, high: f32, r: f32, hollow: u32, mass: f32, grip: f32, bounce: f32, rolls: f32, x: f32, y: f32, z: f32, qx: f32, qy: f32, qz: f32, qw: f32,
) -> usize {
    let shape = Shape::Can { high, wide, r, hollow: hollow > 0 };
    w().thing(&Thing { shape, mass, grip, bounce, rolls }, v3(x, y, z), turn(qx, qy, qz, qw))
}
/// How far along `way` (a unit vector) a straight line first hits this thing. Below 0: it does not.
#[no_mangle]
pub extern "C" fn line(i: usize, x: f32, y: f32, z: f32, wx: f32, wy: f32, wz: f32) -> f32 {
    w().line(i, v3(x, y, z), v3(wx, wy, wz)).unwrap_or(-1.0)
}
#[no_mangle]
pub extern "C" fn kick(i: usize, x: f32, y: f32, z: f32, wx: f32, wy: f32, wz: f32) {
    w().kick(i, v3(x, y, z), v3(wx, wy, wz));
}
#[no_mangle]
pub extern "C" fn push(i: usize, x: f32, y: f32, z: f32, px: f32, py: f32, pz: f32) {
    w().push(i, v3(x, y, z), v3(px, py, pz));
}
#[no_mangle]
pub extern "C" fn remove(i: usize) {
    w().remove(i);
}
#[no_mangle]
pub extern "C" fn frame() {
    w().frame();
}
/// Thirteen numbers for each thing: x y z, its turn, how fast it goes, and how fast it turns.
#[no_mangle]
pub extern "C" fn poses() -> *const f32 {
    let (w, out) = (w(), &mut page().poses);
    out.clear();
    for i in 0..w.things() {
        let ((a, q), (v, s)) = (w.pose(i), w.speed(i));
        out.extend([a.x, a.y, a.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z, s.x, s.y, s.z]);
    }
    out.as_ptr()
}
#[no_mangle]
pub extern "C" fn knock_count() -> usize {
    w().knocks.len()
}
/// Seven numbers for each hit of the last picture: how fast, x y z, which thing, and the other one: 0 a thing or 1 what stands
/// still, and its number.
#[no_mangle]
pub extern "C" fn knocks() -> *const f32 {
    let (w, out) = (w(), &mut page().knocks);
    out.clear();
    for k in &w.knocks {
        let (kind, other) = match k.b {
            Other::Thing(i) => (0.0, i),
            Other::Still(i) => (1.0, i),
        };
        out.extend([k.speed, k.at.x, k.at.y, k.at.z, k.a as f32, kind, other as f32]);
    }
    out.as_ptr()
}
