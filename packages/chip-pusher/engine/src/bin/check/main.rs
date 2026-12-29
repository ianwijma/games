//! Holds the engine against the real world. Nobody else tests it, so run this on every change.
//!
//! ```sh
//! cargo run --release --bin check            # everything, side by side: a minute or two
//! cargo run --release --bin check quick      # without the long games, as CI does
//! cargo run --release --bin check gaps pays  # only these
//! ```
//!
//! Every check says what it found and whether that is good. One bad one and the program fails.
//! Speed, calm and towers all passed once while chips went through each other: never drop `touch`,
//! `gaps` and `overlap`.

mod calm;
mod contacts;
mod parts;
mod physics;
mod play;
mod rig;
mod towers;

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use chip_pusher::machine::CHIP_R;
use chip_pusher::parts::Kit;
use chip_pusher::sizes::{ROWS, SIZES};
use rig::{bare, full, sized};

/// What a check found, and whether that is good.
pub struct Said {
    pub text: String,
    pub good: bool,
}
pub fn said(good: bool, text: impl Into<String>) -> Said {
    Said { text: text.into(), good }
}

struct Check {
    name: &'static str,
    asks: &'static str,
    /// Plays for a long time: not in `quick`.
    long: bool,
    /// Every one of these is a job of its own.
    parts: Vec<Box<dyn Fn() -> Said + Send + Sync>>,
}

fn check(name: &'static str, asks: &'static str, parts: Vec<Box<dyn Fn() -> Said + Send + Sync>>) -> Check {
    Check { name, asks, long: false, parts }
}

macro_rules! parts {
    ($($run:expr),+ $(,)?) => { vec![$(Box::new(move || $run)),+] };
}

fn checks() -> Vec<Check> {
    let (small, big) = (SIZES[0], SIZES[SIZES.len() - 1]);
    // What a player drops: the pins see all sizes, and the usual one.
    let wide = [&[CHIP_R], &SIZES[..]].concat();
    let (among, big_among, all) = (wide.clone(), wide.clone(), wide);
    vec![
        check("touch", "Are all contacts found, against the exact distance?", parts![contacts::touch(4000, [CHIP_R; 2]), contacts::touch(2000, [big, big]), contacts::touch(2000, [small, big])]),
        check("gaps", "Do chips disappear in the walls, the shelf or the table?", parts![contacts::gaps(1, 40, &bare()), contacts::gaps(2, 40, &bare()), contacts::gaps(3, 40, &sized())]),
        check("overlap", "Are chips inside each other after hard play?", parts![contacts::overlap(1, &bare()), contacts::overlap(2, &sized())]),
        check("slide", "Does a chip slide as far as the formula says?", parts![physics::slide()]),
        check("edge", "Does a chip tip over when its middle passes the edge?", parts![physics::edge()]),
        check("bounce", "Does a chip lie where it falls?", parts![physics::bounce()]),
        check("land", "Where does a dropped chip end up?", parts![physics::land(false), physics::land(true)]),
        check("pins", "Does every chip come through the pins, and can nobody say where?", parts![
            parts::through(5, 8, &[CHIP_R]),
            parts::through(5, 30, &[CHIP_R]),
            parts::through(1, 8, &[CHIP_R]),
            parts::through(8, 8, &[CHIP_R]),
            parts::through(ROWS, 8, &all),
            parts::spread(5, CHIP_R, &[CHIP_R]),
            parts::spread(ROWS, small, &among),
            parts::spread(ROWS, big, &big_among),
        ]),
        check("lift", "Does a tower come up whole, and go over the front in play?", parts![parts::lifted(1, &Kit { chips: vec![], pins: 5, ..sized() }, 120), parts::lifted(3, &sized(), 210)]),
        check("flaps", "Is nothing lost at the sides when the gaps are closed?", parts![parts::flapped(1, &sized()), parts::flapped(2, &sized())]),
        check("dispense", "Does what comes from the side lie on the pile?", parts![parts::dispensed(chip_pusher::machine::A_CARD), parts::dispensed(chip_pusher::machine::A_PRIZE), parts::dispensed(chip_pusher::machine::A_PRIZE + 1)]),
        check("crates", "Do thick prizes play as real boxes?", parts![parts::crates(1), parts::crates(4)]),
        check("creep","Does a table at rest stay as it is?", parts![physics::creep()]),
        check("stands", "Do towers stand?", parts![towers::stands(1, 40), towers::stands(6, 20), towers::stands(6, 60)]),
        check("whole", "Is every way of stacking whole, and does it stand?", parts![towers::whole(false), towers::whole(true)]),
        check("over", "Does a tower fall when it is built over the edge?", parts![towers::over()]),
        check("bump", "Does the top of a tower come down when it is pushed off?", parts![towers::bump()]),
        check("free", "Is there glue between chips?", parts![towers::free()]),
        check("shake", "Does something tremble?", parts![calm::shake("still"), calm::shake("high"), calm::shake("play"), calm::shake("towers"), calm::shake("deep")]),
        check("saves", "Does a table lie still when it is loaded again?", parts![play::saves()]),
        check("places", "Does a long game stay small, and is the same game the same table?", parts![play::places()]),
        check("start", "Is a new table in balance?", parts![play::start(&full()), play::start(&sized())]),
        check("speed","What does a picture cost?", parts![play::speed(400, 1.0, &full()), play::speed(1000, 1.0, &full()), play::speed(1000, 1.0, &sized()), play::speed(2500, 1.6, &full())]),
        Check {
            long: true,
            ..check(
                "walk",
                "Does resting change how far a tower is pushed?",
                parts![towers::walk()],
            )
        },
        Check {
            long: true,
            ..check(
                "pays",
                "How much of what goes in comes out in front?",
                parts![play::pays(play::Aim::Anywhere, &full()), play::pays(play::Aim::Middle, &full()), play::pays(play::Aim::Sides, &full()), play::pays(play::Aim::Anywhere, &sized())],
            )
        },
    ]
}

fn main() {
    let asked: Vec<String> = std::env::args().skip(1).collect();
    let quick = asked.iter().any(|a| a == "quick");
    let names: Vec<&String> = asked.iter().filter(|a| *a != "quick").collect();
    let all: Vec<Check> = checks().into_iter().filter(|c| if names.is_empty() { !(quick && c.long) } else { names.iter().any(|n| *n == c.name) }).collect();
    if all.is_empty() {
        println!("The checks are: {}", checks().iter().map(|c| c.name).collect::<Vec<_>>().join(", "));
        std::process::exit(2);
    }
    for c in &all {
        println!("{:8} {}", c.name, c.asks);
    }
    println!();
    let jobs: Vec<(usize, usize)> = all.iter().enumerate().flat_map(|(i, c)| (0..c.parts.len()).map(move |k| (i, k))).collect();
    let (next, bad) = (AtomicUsize::new(0), AtomicUsize::new(0));
    let say = Mutex::new(());
    // Half of the machine: whoever works on it keeps the other half, and the times stay honest.
    let cores = std::thread::available_parallelism().map_or(2, |n| n.get());
    std::thread::scope(|s| {
        for _ in 0..(cores / 2).clamp(cores.min(4), 16) {
            s.spawn(|| {
                while let Some(&(i, k)) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let clock = std::time::Instant::now();
                    let said = all[i].parts[k]();
                    bad.fetch_add(!said.good as usize, Ordering::Relaxed);
                    let _one_at_a_time = say.lock().unwrap();
                    println!("{} {:8} {}  ({:.0} s)", if said.good { "good" } else { "BAD " }, all[i].name, said.text.replace('\n', "\n              "), clock.elapsed().as_secs_f32());
                }
            });
        }
    });
    let bad = bad.into_inner();
    println!("\n{}", if bad == 0 { "All good.".into() } else { format!("{bad} bad.") });
    std::process::exit((bad > 0) as i32);
}
