//! Plays tables until one is good to start with, and writes it to `src/played.bin`: the table of a new
//! game. A table that was only filled swallows the first hundred chips before it gives one back, and
//! to play it in takes a phone longer than anybody waits.
//!
//! ```sh
//! cargo run --release --bin played     # a quarter of an hour on 16 cores; then build.sh
//! ```
//!
//! How many chips a table holds depends on how fast they come: at six a second about 750, at four
//! about 450. A full one gives a player something soon. But saved in the middle of play, it goes on
//! giving when nobody plays (66 chips in 30 s for the fullest). So it swings until nothing falls any more,
//! and only then it is saved.
//!
//! Run it again when a save has another version, or when `check start` says it is out of balance.

use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::Kit;

const CARDS: usize = 3;
/// So many tables, a few of them at the same time.
const TABLES: u32 = 32;
const AT_ONCE: u32 = 16;
/// Pictures between two chips: every table has the next of these.
const EVERY: [usize; 4] = [9, 10, 11, 12];
/// This many pieces is the table we want.
const PIECES: std::ops::Range<usize> = 600..760;

struct Table {
    bytes: Vec<u8>,
    text: String,
    /// How far it is from what we want: 0 is perfect.
    off: f32,
}

fn main() {
    let mut all: Vec<Table> = std::thread::scope(|s| {
        let turns: Vec<_> = (0..AT_ONCE).map(|t| s.spawn(move || (t..TABLES).step_by(AT_ONCE as usize).flat_map(play).collect::<Vec<_>>())).collect();
        turns.into_iter().flat_map(|t| t.join().unwrap()).collect()
    });
    all.sort_by(|a, b| a.off.total_cmp(&b.off));
    println!("{} tables give nothing away.", all.len());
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

/// What falls in 30 s when nobody plays, on every new table that comes from this one: with less cards, and
/// mirrored. In some games a chip is worth something, so it has to be nothing.
fn gives_away(from: &Machine) -> bool {
    let mirrored = |m: bool| (0..).find(|seed| (Rng::seeded(*seed).next() < 0.5) == m).expect("a seed");
    let seeds = [mirrored(false), mirrored(true)];
    let mut idle: Vec<Machine> = seeds.iter().flat_map(|seed| (0..=CARDS).map(|cards| Machine::anew(from, Machine::FULL, &kit(), *seed, &[0], &vec![0; cards]))).collect();
    // One swing of each at a time: most of them give something away in the first.
    (0..8).any(|_| {
        idle.iter_mut().any(|m| {
            run(m, ROUND as usize);
            m.won + m.lost > 0
        })
    })
}

/// The first minute of a new game on this table: the first chip that wins, and what 40 chips give back in
/// front.
fn first_minute(from: &Machine) -> (usize, f32) {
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
    (first, won as f32 / GAMES as f32)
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
        run(&mut m, EVERY[seed as usize % EVERY.len()]);
        // The cards lie apart, one of them well on its way, and none about to fall.
        let near = on.iter().enumerate().flat_map(|(i, a)| on[i + 1..].iter().map(move |b| (*a - *b).len())).fold(99.0, f32::min);
        let good = on.len() == CARDS && near > 4.5 && on.iter().all(|p| p.z < 17.0) && on.iter().any(|p| p.z > 5.0);
        if k < next || !good || !PIECES.contains(&m.on_table()) {
            continue;
        }
        next = k + 15;
        // Nobody drops anything until two whole swings of the shelf push nothing off, and then everything
        // comes to lie. Saved in the middle of play, a new table gave away a dozen chips in its first swing.
        let mut still = Machine::load(&m.save(), Machine::FULL, &kit()).expect("it loads");
        let mut calm = 0;
        for _ in 0..12 {
            let before = still.won + still.lost;
            run(&mut still, ROUND as usize);
            calm = if still.won + still.lost == before { calm + 1 } else { 0 };
            if calm == 2 {
                break;
            }
        }
        still.moving = false;
        run(&mut still, 120);
        still.moving = true;
        let bytes = still.save();
        let new = Machine::load(&bytes, Machine::FULL, &kit()).expect("it loads");
        if calm < 2 || gives_away(&new) {
            continue;
        }
        let (first, won) = first_minute(&new);
        // About as much back as went in, and something soon.
        let off = (won - 38.0).abs() / 20.0 + first as f32 / 8.0;
        let text = format!("table {seed} after {k} chips: {} pieces, 40 chips give back {won:.0} in front, the first after {first}", new.on_table());
        found.push(Table { bytes, text, off });
    }
    found
}
