//! Holds the engine against the real world, against itself, and against what the owner played and called good.
//!
//!   check              all of them, in some seconds
//!   check drop throws  some of them
//!
//! Every check says what it measured, and `BAD` when that is not good enough. Then the last line and the exit code say so too.
mod cans;
mod dice;

use tumble::math::*;
use tumble::things::*;
use tumble::world::World;

/// Counts what is not good enough.
#[derive(Default)]
pub struct Judge {
    bad: u32,
}
impl Judge {
    pub fn say(&mut self, good: bool, what: String) {
        self.bad += !good as u32;
        println!("{}  {what}", if good { "    " } else { "BAD " });
    }
}

/// A small dice that is the same everywhere.
pub struct Luck(pub u32);
impl Luck {
    pub fn roll(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f32 / 4_294_967_296.0
    }
    pub fn between(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.roll()
    }
    pub fn turn(&mut self) -> Quat {
        loop {
            let mut c = || self.roll() * 2.0 - 1.0;
            let q = Quat { x: c(), y: c(), z: c(), w: c() };
            let l = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w;
            if l > 0.05 && l < 1.0 {
                return q.unit();
            }
        }
    }
}
/// Turned about the line that comes to the player.
fn left(angle: f32) -> Quat {
    let (s, c) = (angle * 0.5).sin_cos();
    Quat { x: 0.0, y: 0.0, z: s, w: c }
}
pub fn between(from: V3, to: V3) -> Block {
    Block::new((from + to) * 0.5, to - from, 0.0, Quat::ONE)
}
fn floor(w: &mut World, bounce: f32, grip: f32) {
    w.still(&Still { block: between(v3(-500.0, -20.0, -500.0), v3(500.0, 0.0, 500.0)), grip, bounce });
}
fn cube(bounce: f32, grip: f32) -> Thing {
    Thing { shape: Shape::Block { size: V3::all(2.0), r: 0.1 }, mass: 8.0, grip, bounce, rolls: 0.0 }
}
fn marble(bounce: f32, grip: f32) -> Thing {
    Thing { shape: Shape::Ball { r: 1.0 }, mass: 10.0, grip, bounce, rolls: 0.0 }
}

/// From 10 cm it comes back to a height of bounce * bounce, and then it lies on the floor.
fn drop(j: &mut Judge) {
    for (name, make) in [("a block", cube as fn(f32, f32) -> Thing), ("a ball", marble)] {
        for bounce in [0.0f32, 0.3, 0.6] {
            let mut w = World::new(1);
            floor(&mut w, bounce, 0.4);
            let i = w.thing(&make(bounce, 0.4), v3(0.0, 11.0, 0.0), Quat::ONE);
            let (mut low, mut high) = (false, 0.0f32);
            for _ in 0..180 {
                w.frame();
                let y = w.pose(i).0.y - 1.0;
                low |= y < 0.4;
                if low {
                    high = high.max(y);
                }
            }
            let (should, lies) = (10.0 * bounce * bounce, w.pose(i).0.y - 1.0);
            let good = (high - should).abs() < 0.03 + should * 0.12 && lies.abs() < 0.01;
            j.say(good, format!("drop    {name}, bounce {bounce}: back to {high:.2} cm, should be {should:.2}. Lies {:.3} mm deep", -lies * 10.0));
        }
    }
}
/// Flat over the cloth: v * v / (2 * grip * g). And a ball that slides begins to roll at 5/7 of its speed.
fn slide(j: &mut Judge) {
    let mut w = World::new(1);
    floor(&mut w, 0.0, 0.3);
    let i = w.thing(&cube(0.0, 0.3), v3(0.0, 1.0, 0.0), Quat::ONE);
    w.kick(i, v3(100.0, 0.0, 0.0), V3::ZERO);
    (0..90).for_each(|_| w.frame());
    let (far, should) = (w.pose(i).0.x, 1e4 / (2.0 * 0.3 * G));
    j.say((far - should).abs() < should * 0.06, format!("slide   a block: {far:.2} cm, should be {should:.2}"));
    let mut w = World::new(1);
    floor(&mut w, 0.0, 0.3);
    let i = w.thing(&marble(0.0, 0.3), v3(0.0, 1.0, 0.0), Quat::ONE);
    w.kick(i, v3(100.0, 0.0, 0.0), V3::ZERO);
    (0..40).for_each(|_| w.frame());
    let (v, s) = w.speed(i);
    let good = (v.x - 500.0 / 7.0).abs() < 4.0 && (v.x + s.z).abs() < 1.0;
    j.say(good, format!("slide   a ball: rolls at {:.1} cm/s, should be {:.1}", v.x, 500.0 / 7.0));
}
/// On its edge, a bit to one side of the middle: it has to fall that way, and not stay.
fn tip(j: &mut Judge) {
    for (lean, over) in [(43.0f32, false), (44.5, false), (45.5, true), (47.0, true)] {
        let a = lean.to_radians();
        let mut w = World::new(1);
        floor(&mut w, 0.0, 0.8);
        let i = w.thing(&cube(0.0, 0.8), v3(0.0, (a.cos() + a.sin()) * 0.9 + 0.1, 0.0), left(a));
        (0..90).for_each(|_| w.frame());
        let up = w.pose(i).1.mat().0;
        let fell = if up[1].y > 0.9999 { "back" } else if up[0].y > 0.9999 { "over" } else { "nowhere" };
        j.say(fell == if over { "over" } else { "back" }, format!("tip     {lean} degrees: falls {fell}"));
    }
}
/// What lies still for a minute does not creep and is not heard: a tower of five, and a wall of six on their sides.
fn rest(j: &mut Judge) {
    let mut w = World::new(1);
    floor(&mut w, 0.4, 0.35);
    let one = cube(0.4, 0.3);
    let at = [(0.0, 0.0), (1.0, 0.0), (0.5, 1.0), (0.5, 2.0), (0.5, 3.0), (6.0, 0.0), (7.0, 0.0), (8.0, 0.0), (6.5, 1.0), (7.5, 1.0), (7.0, 2.0)];
    let ids: Vec<usize> = at.iter().map(|(x, y)| w.thing(&one, v3(*x, y + 0.5, 0.0) * 2.001, Quat::ONE)).collect();
    (0..120).for_each(|_| w.frame());
    let was: Vec<V3> = ids.iter().map(|&i| w.pose(i).0).collect();
    let mut heard = 0;
    for _ in 0..3600 {
        w.frame();
        heard += w.knocks.len();
    }
    let moved = ids.iter().zip(&was).map(|(&i, w0)| (w.pose(i).0 - *w0).len()).fold(0.0, f32::max) * 10.0;
    let high = w.pose(ids[4]).0.y;
    j.say(moved < 0.05 && heard == 0 && (high - 7.0).abs() < 0.05, format!("rest    a tower of dice, a minute: moved {moved:.4} mm, {heard} hits"));
}
/// Cut in parts, a picture is the same work: the end is the same to the last bit.
fn parts(j: &mut Judge) {
    let run = |parts: u32| {
        let mut w = World::new(parts);
        floor(&mut w, 0.4, 0.35);
        let i = w.thing(&cube(0.4, 0.3), v3(0.0, 8.0, 0.0), left(0.4));
        w.kick(i, v3(120.0, 10.0, 30.0), v3(3.0, 5.0, -20.0));
        (0..90 * parts).for_each(|_| w.frame());
        let (p, q) = w.pose(i);
        (p, q, w.speed(i))
    };
    let same = [2, 4].map(|n| run(n) == run(1));
    j.say(same == [true; 2], format!("parts   a picture in 2 and in 4 ends the same: {same:?}"));
}

fn main() {
    let wanted: Vec<String> = std::env::args().skip(1).collect();
    let mut j = Judge::default();
    let all: [(&str, fn(&mut Judge)); 13] = [
        ("drop", drop),
        ("slide", slide),
        ("tip", tip),
        ("rest", rest),
        ("parts", parts),
        ("energy", dice::energy),
        ("throws", dice::throws),
        ("grey", dice::grey),
        ("touches", cans::touches),
        ("stacks", cans::stacks),
        ("miss", cans::miss),
        ("spin", cans::spin),
        ("settle", cans::settle),
    ];
    for (name, run) in all {
        if wanted.is_empty() || wanted.iter().any(|w| w == name) {
            run(&mut j);
        }
    }
    println!("{}", if j.bad == 0 { "All good.".to_string() } else { format!("{} BAD", j.bad) });
    std::process::exit((j.bad > 0) as i32);
}
