//! The parts of a machine: does every chip come through the pins, can nobody say where, and does what
//! comes out of a dispenser lie on the pile?

use crate::contacts::CRATE;
use crate::play::tables;
use crate::rig::*;
use crate::{said, Said};
use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::pins::*;
use chip_pusher::parts::{Kit, Prize};

const DT: f32 = 1.0 / 60.0;

/// What chips did on the board alone.
struct Seen {
    /// Per chip: where it came out, and how many pictures it took.
    ways: Vec<(f32, usize)>,
    /// How deep a chip was in a pin or in another chip, at the end of a picture.
    deep: f32,
    /// The most chips on the board together.
    most: usize,
}

/// `every` pictures between two chips, from a slot that says where it is.
fn play(seed: u32, rows: usize, chips: usize, every: usize, at: impl Fn(usize) -> f32) -> Seen {
    let mut rng = Rng::seeded(seed);
    let mut pins = Pins::new(HALF_W, BACK, rows);
    let mut seen = Seen { ways: vec![(0.0, 0); chips], deep: 0.0, most: 0 };
    let (mut out, mut frame, mut led) = (0, 0, vec![]);
    while out < chips && frame < chips * every + 3000 {
        if frame % every == 0 && frame / every < chips {
            pins.enter((frame / every) as u32, at(frame) + rng.range(-0.1, 0.1));
        }
        led.clear();
        pins.step(DT, &mut rng, &mut led, &mut vec![]);
        for l in &led {
            let way = &mut seen.ways[l.i as usize];
            *way = (l.pos.x, way.1 + 1);
            out += l.free as usize;
        }
        for (k, a) in pins.on.iter().enumerate() {
            for (x, up) in &pins.at {
                seen.deep = seen.deep.max(CHIP_R + PIN_R - ((a.x - x).powi(2) + (a.up - up).powi(2)).sqrt());
            }
            for b in &pins.on[k + 1..] {
                seen.deep = seen.deep.max(2.0 * CHIP_R - ((a.x - b.x).powi(2) + (a.up - b.up).powi(2)).sqrt());
            }
        }
        seen.most = seen.most.max(pins.on.len());
        frame += 1;
    }
    seen.ways.truncate(if out == chips { chips } else { 0 });
    seen
}

/// Every chip has to come out soon, also when they come as fast as a finger on the button gives them.
pub fn through(rows: usize, every: usize) -> Said {
    let mut seen = play(1, rows, 6000, every, |f| 13.0 * libm::sinf(f as f32 * 0.024));
    let all = !seen.ways.is_empty();
    seen.ways.sort_by_key(|w| w.1);
    let took = |part: f32| seen.ways.get((seen.ways.len() as f32 * part) as usize).map_or(99.0, |w| w.1 as f32 * DT);
    let (half, slow, last) = (took(0.5), took(0.99), took(0.99999));
    let inside = seen.ways.iter().all(|w| w.0.abs() <= HALF_W - CHIP_R + 0.01);
    // For one picture, with a dozen chips on top of each other: nobody sees 2 mm.
    said(
        all && inside && last < 5.0 && seen.deep < 0.2,
        format!("{rows} rows, a chip every {every} pictures: all came out: {all}, half of them within {half:.2} s, 99% within {slow:.2}, the last {last:.2} | {} together at most, {:.1} mm in each other at most", seen.most, seen.deep * 10.0),
    )
}

/// From the same place, again and again: how far apart do they come out? A chip is 2.4 cm wide. A player
/// who can say where it lands has nothing to look at, and one who has no say at all may as well not aim.
pub fn spread() -> Said {
    let mut good = true;
    let mut text = vec![];
    for from in [0.0f32, 1.9, 7.0, 13.0] {
        let seen = play(3, 5, 3000, 90, |_| from);
        let n = seen.ways.len().max(1) as f32;
        let mean = seen.ways.iter().map(|w| w.0).sum::<f32>() / n;
        let wide = (seen.ways.iter().map(|w| (w.0 - mean).powi(2)).sum::<f32>() / n).sqrt();
        // The best guess: the spot of one chip wide where most of them come out.
        let best = (-15..=15).map(|k| seen.ways.iter().filter(|w| (w.0 - k as f32).abs() < CHIP_R).count()).max().unwrap_or(0) as f32 / n;
        good &= best < 0.4 && wide > 2.5;
        text.push(format!("{from:.0}: around {mean:.1}, {wide:.1} wide, the best guess is right {:.0}%", best * 100.0));
    }
    said(good, format!("in at {}", text.join(" | ")))
}

const A_CRATE: u8 = A_PRIZE + 1;
/// A flat prize and a small crate.
fn with_prizes() -> Kit {
    Kit { prizes: vec![Prize { h: v3(2.0, 0.5, 3.0), weight: 24.0 }, Prize { h: CRATE, weight: 40.0 }], ..full() }
}
/// Does it lie down? A crate may do that on every side.
fn lies(kind: u8, q: Quat) -> bool {
    let (x, y, z) = q.axes();
    y.y.abs() > 0.8 || (kind == A_CRATE && x.y.abs().max(z.y.abs()) > 0.8)
}

/// A minute of play with a crate every five seconds: do they lie down, do they stay out of the walls and the
/// table, do they lie still when nobody plays, and does one ever go over the front?
pub fn crates(seed: u32) -> Said {
    let mut m = fitted(seed, 1.0, &with_prizes());
    m.fill(700);
    run(&mut m, 120);
    let (mut thrown, mut won, mut lost) = (0, 0, 0);
    let (mut deep, mut stuck, mut ms, mut worst) = (0.0f32, 0, 0.0, 0.0f64);
    const FRAMES: usize = 60 * 60;
    for f in 0..FRAMES {
        if f % 10 == 0 {
            m.drop(13.0 * libm::sinf(f as f32 * 0.024), 0);
        }
        if f % 300 == 0 {
            m.dispense(if f % 600 == 0 { -1.0 } else { 1.0 }, A_CRATE, false, 0).expect("this machine has it");
            thrown += 1;
        }
        let clock = std::time::Instant::now();
        m.frame();
        let took = clock.elapsed().as_secs_f64() * 1000.0;
        ms += took;
        worst = worst.max(took);
        won += m.events.iter().filter(|e| e.piece.kind == A_CRATE && e.what == What::Front).count();
        lost += m.events.iter().filter(|e| e.piece.kind == A_CRATE && e.what == What::Side).count();
        for i in 0..m.pieces.len() {
            if m.pieces[i].kind != A_CRATE || m.pieces[i].place != Place::Table {
                continue;
            }
            let (p, q) = m.pose(i);
            let (x, y, z) = q.axes();
            let round = Prize { h: CRATE, weight: 1.0 }.edge();
            for k in 0..8 {
                let way = |bit: u32, h: f32| if k >> bit & 1 == 1 { h - round } else { round - h };
                let c = p + x * way(0, CRATE.x) + y * way(1, CRATE.y) + z * way(2, CRATE.z);
                // The middle of a round corner, so all of these are below zero most of the time.
                let table = if c.x.abs() < m.half_w { (-c.y).min(m.front - c.z) } else { -9.0 };
                let shelf = if c.y > 0.05 { (m.shelf_z - c.z).min(SHELF_TOP - c.y) } else { -9.0 };
                let wall = if c.y > SHELF_TOP { m.back - c.z } else { -9.0 };
                let side = if c.y > 0.0 { (c.x.abs() - m.half_w).min(m.wall_end - c.z) } else { -9.0 };
                deep = deep.max(table.max(shelf).max(wall).max(side) + round);
            }
            stuck += (p.x.abs() > m.half_w && p.z < m.wall_end || p.z < m.back) as usize;
        }
    }
    // Nobody plays, and the shelf stands still.
    m.moving = false;
    run(&mut m, 240);
    let all: Vec<usize> = (0..m.pieces.len()).filter(|i| m.pieces[*i].kind == A_CRATE && m.pieces[*i].place == Place::Table).collect();
    let before: Vec<V3> = all.iter().map(|i| m.pose(*i).0).collect();
    run(&mut m, 120);
    let moved = all.iter().zip(&before).map(|(i, p)| (m.pose(*i).0 - *p).len()).fold(0.0, f32::max);
    let down = all.iter().filter(|i| lies(A_CRATE, m.pose(**i).1)).count();
    said(
        stuck == 0 && deep < 0.4 && moved < 0.05 && won + lost > 0 && down * 10 >= all.len() * 8,
        format!(
            "table {seed}: {thrown} thrown, {won} over the front, {lost} at the side, {} on the table and {down} lie down | in a wall with its middle {stuck}, a corner at most {:.1} mm into something | after the game they move {:.2} mm in 2 s | {:.2} ms a picture, the worst {worst:.1}",
            all.len(),
            deep * 10.0,
            moved * 10.0,
            ms / FRAMES as f64
        ),
    )
}

/// Thrown from both sides onto a table in play: does it land on the pile, flat, and every time in another
/// place?
pub fn dispensed(kind: u8) -> Said {
    const ROUNDS: u32 = 40;
    let kit = &with_prizes();
    let throw = |k: u32| {
        // The same table every time, or one lands on the last one.
        let mut m = Machine::played(Machine::FULL, kit, k, &[0], &[0]);
        let side = if k % 2 == 0 { -1.0 } else { 1.0 };
        let i = m.dispense(side, kind, k % 3 == 0, 7).expect("this machine has it");
        let (mut air, mut through) = (0, 0);
        for _ in 0..100 {
            air += (m.pieces[i].place == Place::Thrown) as u32;
            m.frame();
            // In the wall with its middle, once it is a piece like any other.
            through += (m.pieces[i].place == Place::Table && m.pose(i).0.x.abs() > m.half_w && m.pose(i).0.z < m.wall_end) as u32;
        }
        let (p, q) = m.pose(i);
        (air, through, m.pieces[i].place == Place::Table, lies(kind, q), (p.x * side, p.z))
    };
    // Five on each thread.
    let found: Vec<_> = tables(ROUNDS / 5, |t| (0..5).map(|r| throw(t * 5 + r)).collect::<Vec<_>>()).into_iter().flatten().collect();
    let air = found.iter().map(|f| f.0).sum::<u32>() as f32 * DT / ROUNDS as f32;
    let through: u32 = found.iter().map(|f| f.1).sum();
    let at: Vec<(f32, f32)> = found.iter().filter(|f| f.2).map(|f| f.4).collect();
    let flat = found.iter().filter(|f| f.2 && f.3).count();
    let lost = found.len() - at.len();
    let n = at.len().max(1) as f32;
    let share = |a: f32, b: f32| at.iter().filter(|p| p.0 >= a && p.0 < b).count() as f32 / n * 100.0;
    let (own, middle, other) = (share(5.0, 99.0), share(-5.0, 5.0), share(-99.0, -5.0));
    let wide = |of: &dyn Fn(&(f32, f32)) -> f32| {
        let mean = at.iter().map(of).sum::<f32>() / n;
        (at.iter().map(|p| (of(p) - mean).powi(2)).sum::<f32>() / n).sqrt()
    };
    let (across, deep) = (wide(&|p| p.0), wide(&|p| p.1));
    said(
        flat + 4 >= at.len() && lost == 0 && through == 0 && across > 4.0 && own.max(middle).max(other) < 65.0,
        format!("{}: {air:.2} s in the pile and the air | lands on its own side {own:.0}%, in the middle {middle:.0}%, on the other side {other:.0}%, spread {across:.1} cm across and {deep:.1} deep | flat {flat} of {}, off the table {lost}, in a wall {through}", ["cards", "prizes", "crates"][(kind - A_CARD) as usize], at.len()),
    )
}
