//! Tin cans on a shelf, with the sizes of a real stall. How one shot ends is held in `src/cans.test.ts`, to the last bit.
use crate::{between, Judge, Luck};
use tumble::math::*;
use tumble::things::*;
use tumble::touch::Spot;
use tumble::touch_can::*;
use tumble::world::World;

const RIM: f32 = 0.3;
fn can(wide: f32, high: f32, mass: f32, hollow: bool) -> Thing {
    Thing { shape: Shape::Can { high, wide, r: RIM, hollow }, mass, grip: 0.35, bounce: 0.3, rolls: 0.012 }
}
/// The can of a fair, a drink can, and one that is still full.
fn fair() -> Thing {
    can(10.0, 11.8, 145.0, true)
}
fn drink() -> Thing {
    can(6.6, 11.5, 15.0, true)
}
fn full() -> Thing {
    can(6.6, 11.5, 355.0, false)
}
fn plank() -> Thing {
    Thing { shape: Shape::Block { size: v3(40.0, 1.8, 12.0), r: 0.1 }, mass: 500.0, grip: 0.35, bounce: 0.2, rolls: 0.0 }
}
fn shelf() -> World {
    let mut w = World::new(1);
    w.still(&Still { block: between(v3(-60.0, -4.0, -14.0), v3(60.0, 0.0, 14.0)), grip: 0.35, bounce: 0.3 });
    w
}

// ------------------------------------------------------------------ is every touch where it should be?

type P = [f64; 3];
fn p(v: V3) -> P {
    [v.x as f64, v.y as f64, v.z as f64]
}
fn dot(a: P, b: P) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn unit(a: P) -> P {
    let l = dot(a, a).sqrt();
    a.map(|v| v / l)
}
enum Solid {
    Can(Can),
    Block(Block),
    Ball(Ball),
}
impl Solid {
    /// How far it comes in direction `n`, with its round edge.
    fn far(&self, n: P) -> f64 {
        match self {
            Solid::Can(c) => {
                let a = dot(p(c.axis), n) / dot(p(c.axis), p(c.axis)).sqrt();
                dot(p(c.at), n) + c.half as f64 * a.abs() + c.wide as f64 * (1.0 - a * a).max(0.0).sqrt() + c.r as f64
            }
            Solid::Block(b) => dot(p(b.at), n) + (0..3).map(|k| b.half[k] as f64 * dot(p(b.axes[k]), n).abs()).sum::<f64>() + b.r as f64,
            Solid::Ball(b) => dot(p(b.at), n) + b.r as f64,
        }
    }
}
/// How far two things are apart, by looking for the direction in which they are the furthest apart. The engine looks for the
/// nearest places: this is the other way around, and both have to say the same. `rough`: only to put things down with.
fn apart(x: &Solid, y: &Solid, rough: bool) -> f64 {
    let gap = |n: P| -(x.far(n) + y.far(n.map(|v| -v)));
    let (count, tries, finest) = if rough { (300, 2, 1e-3) } else { (3000, 12, 1e-8) };
    let mut all: Vec<(f64, P)> = (0..count)
        .map(|k| {
            let h = 1.0 - 2.0 * (k as f64 + 0.5) / count as f64;
            let (s, t) = ((1.0 - h * h).sqrt(), k as f64 * 2.399_963_229_728_653);
            let n = [s * t.cos(), h, s * t.sin()];
            (gap(n), n)
        })
        .collect();
    all.sort_by(|a, b| b.0.total_cmp(&a.0));
    let climb = |&(g, n): &(f64, P)| {
        let (mut g, mut n, mut step, mut turns) = (g, n, 0.05, 0);
        while step > finest {
            let a = if n[0].abs() < 0.6 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] };
            let cross = |a: P, b: P| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
            let u = unit(cross(a, n));
            let v = cross(u, n);
            let mut better = false;
            for k in 0..16 {
                let (s, c) = (k as f64 * std::f64::consts::TAU / 16.0).sin_cos();
                let m = unit([0, 1, 2].map(|i| n[i] + step * (c * u[i] + s * v[i])));
                let h = gap(m);
                if h > g + 1e-9 {
                    (g, n, better) = (h, m, true);
                }
            }
            // A bit better every time would go on for ever.
            turns += 1;
            if !better || turns % 40 == 0 {
                step *= 0.5;
            }
        }
        g
    };
    all.iter().take(tries).map(climb).fold(f64::MIN, f64::max)
}
fn about(axis: V3, angle: f32) -> Quat {
    let (s, c) = (angle * 0.5).sin_cos();
    Quat { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: c }
}
fn times(a: Quat, b: Quat) -> Quat {
    let (u, v) = (v3(a.x, a.y, a.z), v3(b.x, b.y, b.z));
    let r = v * a.w + u * b.w + u.cross(v);
    Quat { x: r.x, y: r.y, z: r.z, w: a.w * b.w - u.dot(v) }
}
/// Standing, lying, nearly standing, or any way: as cans do.
fn some_turn(d: &mut Luck) -> Quat {
    let (stands, side) = (about(V3::UP, d.between(0.0, 6.28)), v3(1.0, 0.0, 0.0));
    match (d.roll() * 4.0) as u32 {
        0 => stands,
        1 => times(stands, about(side, std::f32::consts::FRAC_PI_2)),
        2 => times(stands, about(side, d.between(-0.15, 0.15))),
        _ => d.turn(),
    }
}
/// Two things put down some way apart, or a bit in each other: does the engine say how far?
pub fn touches(j: &mut Judge) {
    const MARGIN: f32 = 0.5;
    let some_can = |d: &mut Luck, turn: Quat| {
        let (w, h) = [(6.6, 11.5), (10.0, 11.8), (5.5, 7.0)][(d.roll() * 3.0) as usize % 3];
        Can::new(V3::ZERO, w, h, RIM, turn)
    };
    for (kind, name) in ["two cans", "a can and a block", "a can and a ball"].into_iter().enumerate() {
        let mut d = Luck(7 + kind as u32);
        let (mut off, mut unseen, mut lies) = (vec![], 0, 0.0f64);
        for _ in 0..1500 {
            let q = some_turn(&mut d);
            let x = some_can(&mut d, q);
            let (way, turn) = (d.turn().mat().0[1], some_turn(&mut d));
            let size = v3(d.between(2.0, 30.0), d.between(1.0, 6.0), d.between(2.0, 14.0));
            let (other, r) = (some_can(&mut d, turn), d.between(1.0, 6.0));
            let make = |at: V3| match kind {
                0 => Solid::Can(Can { at, ..other }),
                1 => Solid::Block(Block::new(at, size, 0.1, turn)),
                _ => Solid::Ball(Ball { at, r }),
            };
            let me = Solid::Can(x);
            let want = d.between(-0.2, 0.4) as f64;
            let (mut lo, mut hi) = (0.0f32, 60.0f32);
            for _ in 0..12 {
                let mid = (lo + hi) * 0.5;
                if apart(&me, &make(way * mid), true) < want {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            let y = make(way * hi);
            let truth = apart(&me, &y, false);
            let mut found: Vec<Spot> = vec![];
            match &y {
                Solid::Can(y) => cans(&x, y, MARGIN, |s| found.push(s)),
                Solid::Block(b) => can_block(&x, b, MARGIN, |s| found.push(s)),
                Solid::Ball(b) => can_ball(&x, b, MARGIN, |s| found.push(s)),
            }
            // No place may say that it is deeper than it is, in its own direction.
            for s in &found {
                let n = p(s.n);
                lies = lies.max(-(me.far(n) + y.far(n.map(|v| -v))) - s.gap as f64);
            }
            match found.iter().map(|s| s.gap as f64).min_by(f64::total_cmp) {
                Some(near) => off.push((near - truth).abs() * 10.0),
                None => unseen += (truth < MARGIN as f64 - 0.02) as u32,
            }
        }
        off.sort_by(f64::total_cmp);
        let (most, worst) = (off[off.len() * 99 / 100], off[off.len() - 1]);
        let good = unseen == 0 && most < 0.1 && worst < 1.2 && lies < 0.002;
        j.say(good, format!("touches {name}: off by {most:.3} mm in 99 of 100, {worst:.2} the worst. {unseen} not seen, {:.3} mm deeper than it is", lies * 10.0));
    }
}

// ------------------------------------------------------------------ stacks, and a ball

/// Stands for a minute, and is not heard: nothing may fall before it is hit.
pub fn stacks(j: &mut Judge) {
    let pyramid = |t: Thing, wide: f32, high: f32, rows: usize| -> Vec<(Thing, V3)> {
        (0..rows).flat_map(|row| (0..rows - row).map(move |k| (t, v3((k as f32 - (rows - row - 1) as f32 * 0.5) * (wide + 0.4), high * (row as f32 + 0.5), 0.0)))).collect()
    };
    let planks = (0..3).flat_map(|n| {
        let y = n as f32 * 13.3;
        [(drink(), v3(-14.0, y + 5.75, 0.0)), (drink(), v3(14.0, y + 5.75, 0.0)), (plank(), v3(0.0, y + 12.4, 0.0))]
    });
    for (name, all) in [
        ("ten cans of a fair", pyramid(fair(), 10.0, 11.8, 4)),
        ("21 drink cans", pyramid(drink(), 6.6, 11.5, 6)),
        ("six on each other", (0..6).map(|k| (drink(), v3(0.0, 11.5 * (k as f32 + 0.5), 0.0))).collect()),
        ("planks of 500 g on cans of 15 g", planks.collect()),
        ("a full can on two empty ones", vec![(drink(), v3(-3.6, 5.75, 0.0)), (drink(), v3(3.6, 5.75, 0.0)), (full(), v3(0.0, 17.25, 0.0))]),
    ] {
        let mut w = shelf();
        let ids: Vec<usize> = all.iter().map(|(t, at)| w.thing(t, *at, Quat::ONE)).collect();
        (0..60).for_each(|_| w.frame());
        let was: Vec<V3> = ids.iter().map(|&i| w.pose(i).0).collect();
        let sinks = was.iter().zip(&all).map(|(a, b)| (*a - b.1).len()).fold(0.0, f32::max) * 10.0;
        let mut heard = 0;
        for _ in 0..3600 {
            w.frame();
            heard += w.knocks.len();
        }
        let moved = ids.iter().zip(&was).map(|(&i, a)| (w.pose(i).0 - *a).len()).fold(0.0, f32::max) * 10.0;
        j.say(moved < 0.1 && sinks < 2.0 && heard == 0, format!("stacks  {name}: sinks {sinks:.2} mm, and then moves {moved:.3} mm in a minute, {heard} hits"));
    }
}
/// A ball that comes past a can closer and closer. It may only move when the ball really touches it, and then always.
pub fn miss(j: &mut Judge) {
    for speed in [500.0f32, 800.0, 1600.0, 2500.0] {
        let (mut ghosts, mut through) = (0, 0);
        let parts = [1.015f32, 1.03, 1.1, 1.3, 0.985, 0.95, 0.8, 0.5, 0.2, 0.0];
        for part in parts.into_iter().chain(parts.map(|p| -p)) {
            let mut w = shelf();
            let i = w.thing(&drink(), v3(0.0, 5.75, 0.0), Quat::ONE);
            (0..20).for_each(|_| w.frame());
            let was = w.pose(i).0;
            let ball = Thing { shape: Shape::Ball { r: 4.0 }, mass: 120.0, grip: 0.5, bounce: 0.35, rolls: 0.02 };
            let b = w.thing(&ball, v3(part * 7.3, 7.0, 45.0), Quat::ONE);
            // Up a bit, so it does not come down on the shelf on the way.
            w.kick(b, v3(0.0, 981.0 * 25.0 / speed, -speed), V3::ZERO);
            (0..(60.0 / speed * 60.0) as usize + 2).for_each(|_| w.frame());
            let moved = (w.pose(i).0 - was).len() > 0.02;
            ghosts += (part.abs() > 1.0 && moved) as u32;
            through += (part.abs() < 1.0 && !moved) as u32;
        }
        j.say(ghosts == 0 && through == 0, format!("miss    {:.0} km/h: {ghosts} of 8 that miss hit all the same, {through} of 12 go through", speed * 0.036));
    }
}
/// A can never gets energy out of nothing, also not when it spins on its rim as a coin.
pub fn spin(j: &mut Judge) {
    let mut d = Luck(9);
    let (mut most, mut long) = (0.0f32, vec![]);
    for _ in 0..200 {
        let mut w = World::new(1);
        w.still(&Still { block: between(v3(-4000.0, -40.0, -4000.0), v3(4000.0, 0.0, 4000.0)), grip: 0.5, bounce: 0.3 });
        let t = drink();
        let i = w.thing(&t, v3(0.0, d.between(8.0, 40.0), 0.0), d.turn());
        w.kick(i, v3(d.between(-300.0, 300.0), 0.0, d.between(-300.0, 300.0)), v3(d.between(-60.0, 60.0), d.between(-60.0, 60.0), d.between(-60.0, 60.0)));
        let own = t.inertia();
        let now = |w: &World| {
            let ((at, q), (v, s)) = (w.pose(i), w.speed(i));
            let s = q.mat().flip().at(s);
            G * at.y + 0.5 * v.len2() + 0.5 * (own.x * s.x * s.x + own.y * s.y * s.y + own.z * s.z * s.z) / t.mass
        };
        let (mut was, mut time) = (now(&w), 0);
        for n in 0..1800 {
            w.frame();
            let e = now(&w);
            most = most.max((e - was) / was);
            was = e;
            if w.speed(i).0.len() > 3.0 || w.speed(i).1.len() > 0.5 {
                time = n;
            }
        }
        long.push(time as f32 / 60.0);
    }
    long.sort_by(f32::total_cmp);
    j.say(most < 0.002 && long[199] < 10.0, format!("spin   200 cans that tumble: {:.2}% energy out of nothing in a picture at most. Still after {:.1} s (half), {:.1} (nearly all), {:.1} (the last)", most * 100.0, long[100], long[190], long[199]));
}
/// After a hard throw everything comes to rest, and nothing went deep in anything.
pub fn settle(j: &mut Judge) {
    let mut d = Luck(5);
    let (mut never, mut deep, mut out) = (0, 0.0f32, 0.0f32);
    for _ in 0..40 {
        let mut w = shelf();
        // A floor, and a cloth all around that stops what flies.
        for (from, to, bounce) in [
            (v3(-400.0, -60.0, -400.0), v3(400.0, -40.0, 400.0), 0.3),
            (v3(-400.0, -60.0, -100.0), v3(400.0, 300.0, -60.0), 0.05),
            (v3(-400.0, -60.0, 200.0), v3(400.0, 300.0, 240.0), 0.05),
            (v3(-160.0, -60.0, -400.0), v3(-120.0, 300.0, 400.0), 0.05),
            (v3(120.0, -60.0, -400.0), v3(160.0, 300.0, 400.0), 0.05),
        ] {
            w.still(&Still { block: between(from, to), grip: 0.5, bounce });
        }
        let ids: Vec<usize> = (0..4usize).flat_map(|row| (0..4 - row).map(move |k| v3((k as f32 - (3 - row) as f32 * 0.5) * 7.0, 11.5 * (row as f32 + 0.5), 0.0))).map(|at| w.thing(&drink(), at, Quat::ONE)).collect();
        let ball = Thing { shape: Shape::Ball { r: 4.0 }, mass: 120.0, grip: 0.5, bounce: 0.35, rolls: 0.02 };
        let b = w.thing(&ball, v3(d.between(-12.0, 12.0), d.between(5.0, 40.0), 50.0), Quat::ONE);
        w.kick(b, v3(0.0, 20.0, -d.between(700.0, 1700.0)), V3::ZERO);
        let mut calm = 0;
        for n in 0..900 {
            w.frame();
            let now: Vec<Can> = ids.iter().map(|&i| w.pose(i)).map(|(at, q)| Can::new(at, 6.6, 11.5, RIM, q)).collect();
            if n < 90 {
                for (k, a) in now.iter().enumerate() {
                    now[k + 1..].iter().for_each(|b| cans(a, b, 0.0, |s| deep = deep.max(-s.gap)));
                }
            }
            if n < 60 {
                out = ids.iter().map(|&i| w.speed(i).0.len()).fold(out, f32::max);
            }
            let still = ids.iter().all(|&i| w.speed(i).0.len() < 3.0);
            calm = if still { calm + 1 } else { 0 };
            if calm > 30 {
                break;
            }
        }
        never += (calm <= 30) as u32;
    }
    // A ball of 17 m/s gives a light can 1.35 * 120 / 135 of its speed at most, and falling adds a bit.
    j.say(never == 0 && deep < 1.0 && out < 2200.0, format!("settle  40 throws at ten cans: {never} still move after 15 s. {:.1} mm in each other at worst, and {:.0} m/s the fastest", deep * 10.0, out / 100.0));
}
