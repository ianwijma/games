//! Plays tables until one is good to start with, and writes it down: the table of a new game. A table that
//! was only filled swallows the first hundred chips before it gives one back, and to play it in takes a phone
//! longer than anybody waits.
//!
//! ```sh
//! cargo run --release --bin played            # src/played.bin, with usual chips
//! cargo run --release --bin played -- sizes   # src/played-sizes.bin, with the sizes of `sizes.rs`
//! # For a game with sizes or a mix of its own: how wide size 1, 2 .. are (mm), how often every size comes, the
//! # usual one of 24 mm first, the rows of pins, and where to write it. `openPlayed({ from })` takes it.
//! cargo run --release --bin played -- 20,28,33,39 25,40,25,8,1 4 table.bin
//! ```
//!
//! It takes four cores and stops at the first table that is good enough: minutes when you are lucky, half an
//! hour when you are not. Nearly every try is thrown away, because something still falls by itself. Run
//! `build.sh` after the first two.
//!
//! How many chips a table holds depends on how fast they come: at six a second about 750, at four
//! about 450. A full one gives a player something soon. But saved in the middle of play, it goes on
//! giving when nobody plays (66 chips in 30 s for the fullest). So it swings until nothing falls any more,
//! and only then it is saved.
//!
//! Run it again when a save has another version, or when `check start` says it is out of balance.

use std::sync::atomic::{AtomicBool, Ordering};

use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::Kit;
use chip_pusher::sizes::{mixed, OFTEN, ROWS, SIZES};

const CARDS: usize = 3;
/// So many tables at most, and this many of them at the same time: more is faster, but somebody works on this
/// computer as well.
const TABLES: u32 = 32;
const AT_ONCE: u32 = 4;
/// As good as this, and nobody looks any further. The table with usual chips has 1.6.
const ENOUGH: f32 = 1.6;
/// Pictures between two chips: every table has the next of these.
const EVERY: [usize; 4] = [9, 10, 11, 12];

struct Table {
    bytes: Vec<u8>,
    text: String,
    /// How far it is from what we want: 0 is perfect.
    off: f32,
}

/// The table that somebody asked for.
struct Want {
    /// The machine it is played on: that of the coin pusher game. A table without pins pays the same.
    kit: Kit,
    /// More chips than any game here drops, in the mix that it is for.
    chips: Vec<Chip>,
    fill: usize,
    /// This many pieces is the table we want.
    pieces: std::ops::Range<usize>,
    to: String,
}
impl Want {
    fn new(sizes: &[f32], often: &[usize], rows: usize, to: &str) -> Want {
        let kit = Kit { pins: rows, dispensers: [true; 2], chips: sizes.to_vec(), ..Kit::default() };
        // As much of the table under them as under 620 usual ones.
        let all: usize = often.iter().sum();
        let area = often.iter().enumerate().map(|(k, n)| if k == 0 { CHIP_R } else { sizes[k - 1] }.powi(2) * *n as f32).sum::<f32>() / all as f32;
        let fill = (620.0 * CHIP_R * CHIP_R / area) as usize;
        // Wide chips push less, so more of them lie on a table in balance. More than 860 is work for a phone.
        let pieces = if sizes.is_empty() { 600..760 } else { 600..860 };
        Want { kit, chips: mixed(often, 1000), fill, pieces, to: to.into() }
    }
    fn asked() -> Want {
        let args: Vec<String> = std::env::args().skip(1).collect();
        match args.iter().map(String::as_str).collect::<Vec<_>>()[..] {
            [] => Want::new(&[], &[1], 5, "src/played.bin"),
            ["sizes"] => Want::new(&SIZES, &OFTEN, ROWS, "src/played-sizes.bin"),
            [sizes, often, rows, to] => {
                let list = |text: &str| -> Vec<f32> { text.split(',').map(|n| n.parse().expect("a number")).collect() };
                let sizes: Vec<f32> = list(sizes).iter().map(|mm| mm / 20.0).collect();
                let often: Vec<usize> = list(often).iter().map(|n| *n as usize).collect();
                assert_eq!(often.len(), sizes.len() + 1, "how often comes the usual size, and then every other one");
                Want::new(&sizes, &often, rows.parse().expect("how many rows"), to)
            }
            _ => panic!("nothing, `sizes`, or: <sizes in mm> <how often> <rows of pins> <file>"),
        }
    }
}

fn main() {
    let want = &Want::asked();
    let done = &AtomicBool::new(false);
    let mut all: Vec<Table> = std::thread::scope(|s| {
        let turns: Vec<_> = (0..AT_ONCE).map(|t| s.spawn(move || (t..TABLES).step_by(AT_ONCE as usize).flat_map(|seed| play(want, seed, done)).collect::<Vec<_>>())).collect();
        turns.into_iter().flat_map(|t| t.join().unwrap()).collect()
    });
    all.sort_by(|a, b| a.off.total_cmp(&b.off));
    println!("{} tables give nothing away.", all.len());
    for table in all.iter().take(6) {
        println!("{:.2}: {}", table.off, table.text);
    }
    let best = all.first().expect("a table with its cards on it");
    std::fs::write(&want.to, &best.bytes).expect("write the table");
    println!("\nWrote the first one to {}, {} bytes.", want.to, best.bytes.len());
}

fn run(m: &mut Machine, frames: usize) {
    for _ in 0..frames {
        m.frame();
    }
}

/// What falls in 30 s when nobody plays, on every new table that comes from this one: with less cards, and
/// mirrored. In some games a chip is worth something, so it has to be nothing.
fn gives_away(want: &Want, from: &Machine) -> bool {
    let mirrored = |m: bool| (0..).find(|seed| (Rng::seeded(*seed).next() < 0.5) == m).expect("a seed");
    let seeds = [mirrored(false), mirrored(true)];
    let mut idle: Vec<Machine> = seeds.iter().flat_map(|seed| (0..=CARDS).map(|cards| Machine::anew(from, Machine::FULL, &want.kit, *seed, &want.chips, &vec![0; cards]))).collect();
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
fn first_minute(want: &Want, from: &Machine) -> (usize, f32) {
    let (mut first, mut won) = (0, 0);
    const GAMES: u32 = 3;
    for seed in 1..=GAMES {
        let mut m = Machine::anew(from, Machine::FULL, &want.kit, seed, &want.chips, &[0; CARDS]);
        let mut late = 40;
        for k in 0..40 {
            let x = m.rng.range(-13.0, 13.0);
            m.drop(x, want.chips[k]);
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

fn play(want: &Want, seed: u32, done: &AtomicBool) -> Vec<Table> {
    let mut m = Machine::new(Machine::FULL, 1.0, &want.kit);
    m.rng = Rng::seeded(seed);
    // Every table begins somewhere else in the mix.
    let chips: Vec<Chip> = want.chips.iter().cycle().skip(seed as usize * 13).take(want.chips.len()).copied().collect();
    m.fill_where(&chips[..want.fill], |_, _| true);
    let mut found = vec![];
    let mut next = 180;
    for k in 0..360 {
        if done.load(Ordering::Relaxed) {
            break;
        }
        let on: Vec<V3> = (0..m.pieces.len()).filter(|i| m.pieces[*i].kind == A_CARD && m.pieces[*i].place == Place::Table).map(|i| m.pose(i).0).collect();
        if k % 9 == 0 && on.len() < CARDS {
            m.dispense(if k % 18 == 0 { 1.0 } else { -1.0 }, A_CARD, k % 36 == 0, 0);
        }
        let x = m.rng.range(-13.0, 13.0);
        m.drop(x, chips[k]);
        run(&mut m, EVERY[seed as usize % EVERY.len()]);
        // The cards lie apart, one of them well on its way, and none about to fall.
        let near = on.iter().enumerate().flat_map(|(i, a)| on[i + 1..].iter().map(move |b| (*a - *b).len())).fold(99.0, f32::min);
        let good = on.len() == CARDS && near > 4.5 && on.iter().all(|p| p.z < 17.0) && on.iter().any(|p| p.z > 5.0);
        if k < next || !good || !want.pieces.contains(&m.on_table()) {
            continue;
        }
        next = k + 15;
        // Nobody drops anything until two whole swings of the shelf push nothing off, and then everything
        // comes to lie. Saved in the middle of play, a new table gave away a dozen chips in its first swing.
        let mut still = Machine::load(&m.save(), Machine::FULL, &want.kit).expect("it loads");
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
        let new = Machine::load(&bytes, Machine::FULL, &want.kit).expect("it loads");
        if calm < 2 || gives_away(want, &new) {
            continue;
        }
        let (first, won) = first_minute(want, &new);
        // About as much back as went in, and something soon.
        let off = (won - 38.0).abs() / 20.0 + first as f32 / 8.0;
        let text = format!("table {seed} after {k} chips: {} pieces, 40 chips give back {won:.0} in front, the first after {first}", new.on_table());
        found.push(Table { bytes, text, off });
        if off < ENOUGH {
            done.store(true, Ordering::Relaxed);
        }
    }
    found
}
