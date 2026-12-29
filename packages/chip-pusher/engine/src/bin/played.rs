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
//! It takes four cores and stops at the first table that is good enough, after some minutes. The best one so
//! far is written down at once, so you can also stop it yourself. Run `build.sh` after the first two.
//!
//! What makes a good one:
//!
//! - **Nothing falls when nobody plays**, also not on the same table with less cards or mirrored. Saved in the
//!   middle of play it goes on giving. And chips that sleep on an edge fall when the table is loaded, because
//!   then everything is awake. So it starts anew after every few chips, until nothing falls any more.
//! - **It is about to give.** Chips fall in groups with long pauses. When a group falls here, the table from a few
//!   chips before that is the one to judge.
//! - **It is in balance for somebody who taps.** How many chips it holds depends on how fast they come: at the
//!   speed of a held button it gets fuller, and most of that falls as soon as nobody drops any more. So here they
//!   come slowly. With the sizes of `sizes.rs` that are about 500 chips, and a full table of 700 of them swallows
//!   the first 40 whole.
//!
//! Run it again when a save has another version, or when `check start` says it is out of balance.

use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;

use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::Kit;
use chip_pusher::sizes::{mixed, OFTEN, ROWS, SIZES};

const CARDS: usize = 3;
/// So many tables at most, and this many of them at the same time: more is faster, but somebody works on this
/// computer as well.
const TABLES: u32 = 64;
const AT_ONCE: u32 = 4;
/// How far a table may be from what we want: 0 is perfect, and the one with usual chips has about 3.5. As good
/// as this, and nobody looks any further.
const ENOUGH: f32 = 3.7;
/// Worse than this is not worth a file: somebody drops all 40 chips and sees nothing.
const WORST: f32 = 5.0;
/// So many chips go in before the table starts anew.
const FEW: usize = 4;
/// Pictures between two chips for somebody who taps, and for a held button.
const TAPS: usize = 25;
const HOLDS: usize = 12;

/// The table that somebody asked for.
struct Want {
    /// The machine it is played on: that of the coin pusher game. A table without pins pays the same.
    kit: Kit,
    /// More chips than any game here drops, in the mix that it is for.
    chips: Vec<Chip>,
    /// More than it holds: it gives them back while it is played, and somewhere on that way it is right.
    fill: usize,
    to: String,
}
impl Want {
    fn new(sizes: &[f32], often: &[usize], rows: usize, to: &str) -> Want {
        let kit = Kit { pins: rows, dispensers: [true; 2], chips: sizes.to_vec(), ..Kit::default() };
        Want { kit, chips: mixed(often, 1200), fill: if sizes.is_empty() { 760 } else { 1000 }, to: to.into() }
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
    let best = &Mutex::new(WORST);
    let next = &AtomicU32::new(0);
    std::thread::scope(|s| {
        for _ in 0..AT_ONCE {
            s.spawn(|| loop {
                let seed = next.fetch_add(1, Ordering::Relaxed);
                if seed >= TABLES || *best.lock().unwrap() < ENOUGH {
                    break;
                }
                play(want, seed, best);
            });
        }
    });
    let best = *best.lock().unwrap();
    assert!(best < WORST, "no table was good");
    println!("\nThe best one ({best:.2}) is in {}.", want.to);
}

fn run(m: &mut Machine, frames: usize) {
    for _ in 0..frames {
        m.frame();
    }
}

fn cards(m: &Machine) -> Vec<V3> {
    (0..m.pieces.len()).filter(|i| m.pieces[*i].kind == A_CARD && m.pieces[*i].place == Place::Table).map(|i| m.pose(i).0).collect()
}

/// The cards lie apart, one of them well on its way, and none about to fall.
fn lie_well(cards: &[V3]) -> bool {
    let near = cards.iter().enumerate().flat_map(|(i, a)| cards[i + 1..].iter().map(move |b| (*a - *b).len())).fold(99.0, f32::min);
    cards.len() == CARDS && near > 4.5 && cards.iter().all(|p| p.z < 17.0) && cards.iter().any(|p| p.z > 5.0)
}

/// The cards are laid on top when all is calm. A new game can have less of them, and one that was half buried
/// leaves a hole: the pile around it moves, and a chip falls while nobody plays.
fn with_cards(mut m: Machine) -> Machine {
    let mut xs = [-8.0, 0.0, 8.0];
    let first = (m.rng.next() * 3.0) as usize % 3;
    xs.rotate_left(first);
    for (k, (x, z)) in xs.into_iter().zip([11.5, -2.0, -5.5]).enumerate() {
        let (x, z, turn) = (x + m.rng.range(-1.0, 1.0), z + m.rng.range(-1.0, 1.0), m.rng.range(0.0, 3.1));
        m.deal(x, z, turn, k == 1, 0);
        run(&mut m, 30);
    }
    m
}

/// This table when nobody drops anything until two whole swings of the shelf push nothing off, and then
/// everything comes to lie. None when that takes too long.
fn calmed(mut m: Machine) -> Option<Machine> {
    let mut calm = 0;
    for _ in 0..12 {
        let before = m.won + m.lost;
        run(&mut m, ROUND as usize);
        calm = if m.won + m.lost == before { calm + 1 } else { 0 };
        if calm == 2 {
            m.moving = false;
            run(&mut m, 120);
            m.moving = true;
            return Some(m);
        }
    }
    None
}

/// A new table that comes from this one, as it is or mirrored. Chips go on falling as they did on this one, and
/// not every time in the same places.
fn anew(want: &Want, from: &Machine, mirrored: bool, cards: usize) -> Machine {
    let seed = (0..).find(|seed| (Rng::seeded(*seed).next() < 0.5) == mirrored).expect("a seed");
    let mut m = Machine::anew(from, Machine::FULL, &want.kit, seed, &want.chips, &vec![0; cards]);
    m.rng = Rng(from.rng.0);
    m
}

/// Every new table that comes from this one, with less cards and mirrored, when nobody plays. In some games a
/// chip is worth something, so nothing may fall in 30 s: 8 swings.
struct Idle(Vec<Machine>);
impl Idle {
    fn on(want: &Want, from: &Machine) -> Idle {
        Idle([false, true].iter().flat_map(|mirrored| (0..=CARDS).map(|cards| anew(want, from, *mirrored, cards))).collect())
    }
    /// Does one of them give something away in so many swings? One swing of each at a time: when it does, then
    /// mostly in the first.
    fn gives(&mut self, swings: usize) -> bool {
        (0..swings).any(|_| {
            self.0.iter_mut().any(|m| {
                run(m, ROUND as usize);
                m.won + m.lost > 0
            })
        })
    }
}

/// How a new game on this table begins.
struct Begin {
    /// The first chip that wins, in the worst of these games.
    first: usize,
    /// What 40 chips give back in front.
    won: f32,
}
impl Begin {
    /// About as much back as went in, and something soon.
    fn off(&self) -> f32 {
        (self.won - 38.0).abs() / 20.0 + self.first as f32 / 8.0
    }
}

/// The first 40 chips of a few games, for a player who taps and for one who holds the button. None when one of
/// them has to wait so long that this cannot be better than `best`.
fn first_minute(want: &Want, from: &Machine, best: f32) -> Option<Begin> {
    const GAMES: [(u32, usize); 6] = [(1, TAPS), (2, HOLDS), (3, TAPS), (4, HOLDS), (5, TAPS), (6, TAPS)];
    let mut begin = Begin { first: 0, won: 0.0 };
    for (seed, every) in GAMES {
        let mut m = Machine::anew(from, Machine::FULL, &want.kit, seed, &want.chips, &[0; CARDS]);
        let mut late = 40;
        for k in 0..40 {
            let x = m.rng.range(-13.0, 13.0);
            m.drop(x, want.chips[k]);
            run(&mut m, every);
            if late == 40 && m.won > 0 {
                late = k + 1;
            }
            if late == 40 && k as f32 / 8.0 > best {
                return None;
            }
        }
        // What was dropped fast still has to come down.
        run(&mut m, 40 * (TAPS - every));
        begin.first = begin.first.max(late);
        begin.won += m.won as f32 / GAMES.len() as f32;
    }
    Some(begin)
}

/// One table, and all the moments in it that could be a new game.
fn play(want: &Want, seed: u32, best: &Mutex<f32>) {
    let mut m = Machine::new(Machine::FULL, 1.0, &want.kit);
    m.rng = Rng::seeded(seed);
    // Every table begins somewhere else in the mix.
    let chips: Vec<Chip> = want.chips.iter().cycle().skip(seed as usize * 13).take(want.chips.len()).copied().collect();
    m.fill_where(&chips[..want.fill], |_, _| true);
    run(&mut m, ROUND as usize);
    let (first, later) = chips[..400].split_at(60);
    drop_all(&mut m, first);
    let Some(mut m) = calmed(m) else { return };
    // The table before each of the last few chips, as long as nothing fell.
    let mut past = vec![];
    for (round, few) in later.chunks_exact(FEW).enumerate() {
        let to_beat = *best.lock().unwrap();
        if to_beat < ENOUGH {
            return;
        }
        let on = m.on_table();
        past.push(m.save());
        drop_all(&mut m, few);
        // It starts anew every time. What only lies on an edge because it sleeps falls then, and not in the first
        // moment of somebody's new game.
        run(&mut m, ROUND as usize);
        let Some(next) = calmed(anew(want, &m, round % 2 == 1, 0)) else { return };
        m = next;
        let fell = on + few.len() - m.on_table();
        if fell == 0 {
            continue;
        }
        // Nothing fell for a while, and now a lot: so two times back it was calm, and about to give.
        let ripe = past.len() > 2 && fell > FEW;
        let before = past.split_off(past.len().saturating_sub(2)).swap_remove(0);
        past.clear();
        if ripe {
            let still = Machine::load(&before, Machine::FULL, &want.kit).expect("it loads");
            judge(want, still, best, &format!("table {seed} after {} chips", first.len() + round * FEW));
        }
    }
}

/// Chips for somebody who taps.
fn drop_all(m: &mut Machine, chips: &[Chip]) {
    for chip in chips {
        let x = m.rng.range(-13.0, 13.0);
        m.drop(x, *chip);
        run(m, TAPS);
    }
}

/// Is this a good table for a new game? When it is the best so far it is written down.
fn judge(want: &Want, m: Machine, best: &Mutex<f32>, name: &str) {
    let Some(m) = calmed(with_cards(m)).filter(|m| lie_well(&cards(m))) else { return };
    // The tests from quick to slow, each only for what can still be the best.
    let mut idle = Idle::on(want, &m);
    if idle.gives(1) {
        return;
    }
    let to_beat = *best.lock().unwrap();
    let Some(begin) = first_minute(want, &m, to_beat).filter(|b| b.off() < to_beat) else { return };
    if idle.gives(7) {
        return;
    }
    let mut best = best.lock().unwrap();
    if begin.off() < *best {
        *best = begin.off();
        std::fs::write(&want.to, m.save()).expect("write the table");
        let Begin { first, won } = begin;
        println!("{:.2}: {name}: {} pieces, 40 chips give back {won:.0} in front, the first after {first}", *best, m.on_table());
    }
}
