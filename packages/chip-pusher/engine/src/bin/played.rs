//! Plays tables until one is good to start with, and writes it to `src/played.bin`: the table of a new
//! game. A table that was only filled swallows the first hundred chips before it gives one back, and
//! to play it in takes a phone longer than anybody waits.
//!
//! ```sh
//! cargo run --release --bin played     # half a minute; then build.sh
//! ```
//!
//! How many chips a table holds depends on how fast they come: at six a second about 750, at four
//! about 450. A table for a fast stream gives a slow player chips for doing nothing (66 in 30 s), so
//! this one is in between.
//!
//! Run it again when a save has another version, or when `check start` says it is out of balance.

use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::Kit;

const CARDS: usize = 3;
/// Pictures between two chips.
const EVERY: usize = 13;
/// This many pieces is the table we want.
const PIECES: std::ops::Range<usize> = 520..660;

struct Table {
    bytes: Vec<u8>,
    text: String,
    /// How far it is from what we want: 0 is perfect.
    off: f32,
}

fn main() {
    let mut all: Vec<Table> = std::thread::scope(|s| {
        let tables: Vec<_> = (0..12u32).map(|seed| s.spawn(move || play(seed))).collect();
        tables.into_iter().flat_map(|t| t.join().unwrap()).collect()
    });
    all.sort_by(|a, b| a.off.total_cmp(&b.off));
    for table in all.iter().take(6) {
        println!("{:.2}: {}", table.off, table.text);
    }
    let best = all.first().expect("a table with its cards on it");
    std::fs::write("src/played.bin", &best.bytes).expect("write the table");
    println!("\nWrote the first one, {} bytes.", best.bytes.len());
}

fn run(m: &mut Machine, frames: usize) {
    for _ in 0..frames {
        m.frame();
    }
}

/// The first minute of a new game on this table: the first chip that wins, what 40 chips give back in
/// front, and what falls in 30 s when nobody plays.
fn first_minute(from: &Machine) -> (usize, f32, u32) {
    let mut idle = Machine::anew(from, Machine::FULL, &kit(), 0, &[0], &[0; CARDS]);
    run(&mut idle, 60 * 30);
    let (mut first, mut won) = (0, 0);
    const GAMES: u32 = 3;
    for seed in 1..=GAMES {
        let mut m = Machine::anew(from, Machine::FULL, &kit(), seed, &[0], &[0; CARDS]);
        let mut late = 40;
        for k in 0..40 {
            let x = m.rng.range(-13.0, 13.0);
            m.drop(x, 0);
            run(&mut m, 25);
            if late == 40 && m.won > 0 {
                late = k + 1;
            }
        }
        first = first.max(late);
        won += m.won;
    }
    (first, won as f32 / GAMES as f32, idle.won + idle.lost)
}

/// The machine it is played on: that of the coin pusher game. A table without pins pays the same.
fn kit() -> Kit {
    Kit { pins: 5, dispensers: [true; 2], ..Kit::default() }
}

fn play(seed: u32) -> Vec<Table> {
    let mut m = Machine::new(Machine::FULL, 1.0, &kit());
    m.rng = Rng::seeded(seed);
    m.fill(620);
    let mut found = vec![];
    let mut next = 180;
    for k in 0..360 {
        let on: Vec<V3> = (0..m.pieces.len()).filter(|i| m.pieces[*i].kind == A_CARD && m.pieces[*i].place == Place::Table).map(|i| m.pose(i).0).collect();
        if k % 9 == 0 && on.len() < CARDS {
            m.dispense(if k % 18 == 0 { 1.0 } else { -1.0 }, A_CARD, k % 36 == 0, 0);
        }
        let x = m.rng.range(-13.0, 13.0);
        m.drop(x, 0);
        run(&mut m, EVERY);
        // The cards lie apart, one of them well on its way, and none about to fall.
        let near = on.iter().enumerate().flat_map(|(i, a)| on[i + 1..].iter().map(move |b| (*a - *b).len())).fold(99.0, f32::min);
        let good = on.len() == CARDS && near > 4.5 && on.iter().all(|p| p.z < 17.0) && on.iter().any(|p| p.z > 5.0);
        if k < next || !good || !PIECES.contains(&m.on_table()) {
            continue;
        }
        next = k + 30;
        // Everything lies when it is saved.
        let mut still = Machine::load(&m.save(), Machine::FULL, &kit()).expect("it loads");
        still.moving = false;
        run(&mut still, 120);
        still.moving = true;
        let (first, won, idle) = first_minute(&still);
        // A little more back than went in, something soon, and not much for doing nothing.
        let off = (won - 42.0).abs() / 20.0 + first as f32 / 8.0 + idle as f32 / 25.0;
        let text = format!("table {seed} after {k} chips: {} pieces, 40 chips give back {won:.0} in front, the first after {first}, {idle} fall in 30 s without playing", still.on_table());
        found.push(Table { bytes: still.save(), text, off });
    }
    found
}
