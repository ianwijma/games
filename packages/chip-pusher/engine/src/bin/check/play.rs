//! Whole games: what a table pays, what it costs, and whether it survives being saved.

use crate::rig::*;
use crate::{said, Said};
use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::Kit;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Aim {
    Anywhere,
    Middle,
    Sides,
}
impl Aim {
    fn at(self, rng: &mut Rng) -> f32 {
        match self {
            Aim::Anywhere => rng.range(-13.0, 13.0),
            Aim::Middle => rng.range(-3.0, 3.0),
            Aim::Sides => rng.range(9.0, 13.0) * if rng.next() < 0.5 { -1.0 } else { 1.0 },
        }
    }
}

/// The same work for a few tables at once, each on a thread of its own.
pub fn tables<T: Send>(count: u32, play: impl Fn(u32) -> T + Sync) -> Vec<T> {
    std::thread::scope(|s| {
        let play = &play;
        let all: Vec<_> = (0..count).map(|seed| s.spawn(move || play(seed))).collect();
        all.into_iter().map(|t| t.join().unwrap()).collect()
    })
}

/// What goes in must come out: in front, or at the side. How much in front is what a table pays, and
/// a change that only feels better can break the casino. Dropped at five a second, on tables that are
/// already in balance.
pub fn pays(aim: Aim, kit: &Kit) -> Said {
    const DROPS: usize = 600;
    let chips = some(kit, DROPS + 300);
    let found = tables(4, |seed| {
        let mut m = fitted(seed + 1, 1.0, kit);
        m.fill_where(&chips[..700], |_, _| true);
        run(&mut m, 120);
        let mut before = (0, 0);
        let mut stock = vec![];
        for (k, chip) in chips.iter().enumerate() {
            if k == 300 {
                before = (m.won, m.lost);
            }
            if k % 150 == 0 {
                stock.push(m.on_table());
            }
            let x = aim.at(&mut m.rng);
            m.drop(x, *chip);
            run(&mut m, 12);
        }
        stock.push(m.on_table());
        (m.won - before.0, m.lost - before.1, stock)
    });
    let (won, lost) = found.iter().fold((0, 0), |a, f| (a.0 + f.0, a.1 + f.1));
    let pays = won as f32 / (won + lost) as f32 * 100.0;
    let each: Vec<u32> = found.iter().map(|f| (f.0 as f32 / (f.0 + f.1).max(1) as f32 * 100.0).round() as u32).collect();
    let out = (won + lost) as f32 / (found.len() * DROPS) as f32 * 100.0;
    said(
        (50.0..100.0).contains(&pays),
        format!("{aim:?}{}: {pays:.1}% comes out in front (per table {each:?}), the rest at the side | {out:.0}% of what went in came out | on the table, every 150 chips: {:?}", about(kit), found.iter().map(|f| &f.2).collect::<Vec<_>>()),
    )
}

/// The first minute of a new game: a player with 40 chips has to see something fall soon. And who does
/// nothing gets nothing, however many cards there are: in some games a chip is worth something.
pub fn start(kit: &Kit) -> Said {
    let chips = some(kit, 500);
    let found = tables(8, |seed| {
        let mut m = Machine::played(Machine::FULL, kit, seed, &chips, &[0; 3]);
        let on = m.on_table();
        let mut idle = Machine::played(Machine::FULL, kit, seed, &chips, &vec![0; seed as usize % 4]);
        run(&mut idle, 60 * 30);
        let mut first = 0;
        for k in 0..40 {
            let x = Aim::Anywhere.at(&mut m.rng);
            m.drop(x, chips[k as usize]);
            run(&mut m, 25);
            if first == 0 && m.won > 0 {
                first = k + 1;
            }
        }
        (on, first, m.won, m.lost, idle.won + idle.lost)
    });
    let mean = |f: &dyn Fn(&(usize, i32, u32, u32, u32)) -> f32| found.iter().map(f).sum::<f32>() / found.len() as f32;
    let won = mean(&|f| f.2 as f32);
    let idle: u32 = found.iter().map(|f| f.4).sum();
    let late = found.iter().map(|f| f.1).max().unwrap_or(0);
    let good = (20.0..90.0).contains(&won) && idle == 0 && found.iter().all(|f| f.1 > 0) && late < 25;
    said(good, format!("{} on the table{}. 40 chips give back {won:.0} in front, the first one after {late} at the latest. Nobody plays for 30 s: {idle} fall on all of them together. Tables: {found:?}", found[0].0, about(kit)))
}

/// A full machine: time per picture, with a chip every half second.
pub fn speed(chips: usize, size: f32, kit: &Kit) -> Said {
    let mut m = fitted(0, size, kit);
    m.fill_where(&some(kit, chips), |_, _| true);
    run(&mut m, 240);
    let mut t = vec![];
    let mut up = 0;
    for f in 0..480 {
        if f % 30 == 0 {
            let x = m.rng.range(-11.0, 11.0) * size;
            m.drop(x, some(kit, 16)[f / 30]);
        }
        let s = std::time::Instant::now();
        m.frame();
        t.push(s.elapsed().as_secs_f64() * 1000.0);
        up += m.world.counts.awake as usize;
    }
    let mean = t.iter().sum::<f64>() / t.len() as f64;
    t.sort_by(|a, b| a.total_cmp(b));
    said(true, format!("{chips} chips{}: {mean:.2} ms a picture, half of them under {:.2} ms, the worst 1% {:.2} ms, {} awake", about(kit), t[t.len() / 2], t[t.len() * 99 / 100], up / t.len()))
}

/// Saved in the middle of play and loaded again: does anything jump? And two that load the same bytes
/// play the same game.
pub fn saves() -> Said {
    let found = tables(3, |seed| {
        let mut m = fitted(seed, 1.0, &full());
        m.fill(700);
        m.deal(3.0, 12.0, 0.3, true, 7);
        run(&mut m, 240);
        for _ in 0..20 {
            let x = Aim::Anywhere.at(&mut m.rng);
            m.drop(x, 0);
            run(&mut m, 12);
        }
        // At rest, so that what moves afterwards moves because of the loading.
        m.moving = false;
        run(&mut m, 180);
        let bytes = m.save();
        let mut a = Machine::load(&bytes, Machine::FULL, &full()).expect("it loads");
        let start: Vec<V3> = (0..a.pieces.len()).map(|i| a.pose(i).0).collect();
        run(&mut a, 90);
        let mut far: Vec<f32> = (0..start.len()).map(|i| (a.pose(i).0 - start[i]).len()).collect();
        far.sort_by(|a, b| a.total_cmp(b));
        let again = |_| {
            let mut m = Machine::load(&bytes, Machine::FULL, &full()).expect("it loads");
            m.moving = true;
            for _ in 0..15 {
                let x = Aim::Anywhere.at(&mut m.rng);
                m.drop(x, 0);
                run(&mut m, 12);
            }
            m.hash()
        };
        let two = tables(2, again);
        ((far[far.len() * 99 / 100], far[far.len() - 1]), a.on_table() == m.on_table() && two[0] == two[1], bytes.len())
    });
    let (most, one) = found.iter().fold((0.0f32, 0.0f32), |a, f| (a.0.max(f.0 .0), a.1.max(f.0 .1)));
    let same = found.iter().all(|f| f.1);
    // One that leaned on its last grip may find another place. The table as a whole may not move.
    said(
        same && most < 0.02 && one < 0.3,
        format!("after loading 99% of the chips move under {:.2} mm, one {:.2} mm | the same bytes give the same game: {same} | {} bytes", most * 10.0, one * 10.0, found[0].2),
    )
}

/// A long game: the lists may not grow with it, every piece is told about once, and the same drops
/// give the same table.
pub fn places() -> Said {
    const DROPS: usize = 500;
    let found = tables(2, |_| {
        let mut m = fitted(5, 1.0, &full());
        m.fill(500);
        let mut told = 0;
        for k in 0..DROPS {
            m.drop(13.0 * libm::sinf(k as f32 * 0.6), (k % 5) as u16);
            for _ in 0..8 {
                m.frame();
                told += m.events.iter().filter(|e| e.what != What::Through).count();
            }
        }
        (m.hash(), m.pieces.len(), told, m.on_table(), (m.won + m.lost) as usize)
    });
    let (hash, places, told, on, out) = found[0];
    let all = told + on == 500 + DROPS && out == told;
    let same = found[1].0 == hash;
    said(same && all, format!("{} chips, {places} places used, {on} on the table, {told} told | nobody missing: {all}, the same twice: {same}", 500 + DROPS))
}
