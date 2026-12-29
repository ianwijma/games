//! The parts of a machine: does every chip come through the pins, can nobody say where, and does what
//! comes out of a dispenser lie on the pile?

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

/// Thrown from both sides onto a table in play: does it land on the pile, flat, and every time in another
/// place?
pub fn dispensed(kind: u8) -> Said {
    const ROUNDS: u32 = 40;
    let kit = Kit { prizes: vec![Prize { h: v3(2.0, 0.5, 3.0), weight: 24.0 }], ..full() };
    let kit = &kit;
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
        (air, through, m.pieces[i].place == Place::Table, q.axes().1.y.abs() > 0.8, (p.x * side, p.z))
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
        format!("{}: {air:.2} s in the pile and the air | lands on its own side {own:.0}%, in the middle {middle:.0}%, on the other side {other:.0}%, spread {across:.1} cm across and {deep:.1} deep | flat {flat} of {}, off the table {lost}, in a wall {through}", if kind == A_CARD { "cards" } else { "prizes" }, at.len()),
    )
}
