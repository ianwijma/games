//! Holds the engine against the real world, against itself, and against what the owner played and called good.
//!
//!   check              all of them
//!   check still plays  some of them
//!   FINE=1 check ...   with very fine steps: the truth to compare with. Slow.
//!
//! Every check says what it measured, and `BAD` when that is not good enough. Then the last line and the exit code say so too.
mod toys;

use claw::exact::{overlap, Overlap};
use claw::machine::*;
use claw::math::*;
use claw::rig::*;
use claw::world::*;
use std::time::Instant;
use toys::{mix, toys};

fn steps() -> Steps {
    if std::env::var("FINE").is_ok() {
        FINE
    } else {
        FULL
    }
}
/// Games that know nothing of each other, side by side.
fn each<T: Send>(n: u32, f: impl Fn(u32) -> T + Sync) -> Vec<T> {
    let most = std::thread::available_parallelism().map_or(2, |n| n.get().div_ceil(4)).clamp(2, 6);
    let all: Vec<u32> = (0..n).collect();
    let mut out = vec![];
    for some in all.chunks(most) {
        std::thread::scope(|s| {
            let f = &f;
            let runs: Vec<_> = some.iter().map(|&k| s.spawn(move || f(k))).collect();
            out.extend(runs.into_iter().map(|r| r.join().unwrap()));
        });
    }
    out
}
fn sorted(mut v: Vec<f32>) -> Vec<f32> {
    v.sort_by(f32::total_cmp);
    v
}
/// The value that this part of a sorted list stays under.
fn at(v: &[f32], part: f32) -> f32 {
    v[((v.len() - 1) as f32 * part) as usize]
}
fn poured(seed: u32) -> Machine {
    let mut m = Machine::new(steps(), toys(), seed);
    m.pour(&mix(30));
    m
}
fn boxed(m: &Machine) -> Vec<usize> {
    (0..m.items.len()).filter(|&i| m.items[i].at == Where::Box).collect()
}

/// One play: go there, drop, and wait. What it had after lifting, and how many toys fell in the hole.
fn play_at(m: &mut Machine, x: f32, z: f32, mut see: impl FnMut(&Machine)) -> (bool, u32) {
    let (x, z) = (x.clamp(-REACH_X, REACH_X), z.clamp(REACH_BACK, REACH_FRONT));
    for _ in 0..400 {
        let (dx, dz) = (x - m.top.x, z - m.top.z);
        if dx.abs() < 0.15 && dz.abs() < 0.15 {
            break;
        }
        m.stick = ((dx * 0.25).clamp(-1.0, 1.0), (dz * 0.25).clamp(-1.0, 1.0));
        m.frame();
        see(m);
    }
    m.stick = (0.0, 0.0);
    let (mut lifted, mut won) = (false, 0);
    for f in 0..1300 {
        if f == 40 && !m.drop() {
            break;
        }
        m.frame();
        see(m);
        won += m.fell.len() as u32;
        if m.phase == Phase::Home && m.since == 1 {
            lifted = m.held().is_some();
        }
        if f > 45 && m.phase == Phase::Steer {
            break;
        }
    }
    (lifted, won)
}
/// As a person does it: a toy that lies free, and a centimetre beside its middle.
fn play_one(m: &mut Machine, dice: &mut Dice, see: impl FnMut(&Machine)) -> (bool, u32) {
    let all = boxed(m);
    let ids: Vec<usize> = all
        .iter()
        .copied()
        .filter(|&i| {
            let p = m.world.pose(i).0;
            let free = all.iter().all(|&j| {
                let d = m.world.pose(j).0 - p;
                d.y < 4.0 || d.x * d.x + d.z * d.z > 64.0
            });
            free && p.x.abs() < REACH_X + 3.0 && p.z > REACH_BACK - 3.0 && p.z < REACH_FRONT + 3.0
        })
        .collect();
    if ids.is_empty() {
        return (false, 0);
    }
    let p = m.world.pose(ids[(dice.roll() * ids.len() as f32) as usize % ids.len()]).0;
    play_at(m, p.x + dice.between(-1.0, 1.0), p.z + dice.between(-1.0, 1.0), see)
}

type Said = (bool, String);

/// The same as the grey test that the owner played (page u9qpcap3, 2026-12-29): the same toys, seed and play have to end the same, to
/// the last bit. A change in how it feels shows here. When that is meant: write down the new number, and let the owner play it.
fn grey() -> Said {
    if steps() != FULL {
        return (true, "only for the steps that the game plays".into());
    }
    let mut m = poured(4);
    m.settle(120);
    play_one(&mut m, &mut Dice(3), |_| {});
    let h = m.hash();
    (h == 0xbdc9c2aa, format!("the machine that the owner played ends in bdc9c2aa, this one in {h:08x}"))
}
/// Slides as far as the formula says, and does not bounce.
fn slides() -> Said {
    let floor = || vec![Wall { from: v3(-300.0, -20.0, -300.0), to: v3(300.0, 0.0, 300.0), grip: FELT, floor: true }];
    // A table with four round feet: it slides and does not roll.
    let feet = [(-4.0, -4.0), (4.0, -4.0), (-4.0, 4.0), (4.0, 4.0)].map(|(x, z)| ball(x, 0.0, z, 1.0)).to_vec();
    let mut w = World::new(steps(), floor());
    w.toy(0, &Toy { parts: feet, mass: 90.0, grip: 0.55, rolls: 0.0 }, v3(0.0, 1.0, 0.0), Quat::ONE);
    for _ in 0..30 {
        w.frame();
    }
    let from = w.pose(0).0.x;
    w.kick(0, v3(100.0, 0.0, 0.0), V3::ZERO);
    for _ in 0..120 {
        w.frame();
    }
    let (far, good) = (w.pose(0).0.x - from, 100.0 * 100.0 / (2.0 * 0.55 * G));
    let mut w = World::new(steps(), floor());
    w.toy(0, &toys()[0], v3(0.0, 56.0, 0.0), Quat::ONE);
    let (mut down, mut hop) = (false, 0.0f32);
    for _ in 0..120 {
        w.frame();
        let y = w.pose(0).0.y;
        down |= y < 6.6;
        if down {
            hop = hop.max(y - 6.0);
        }
    }
    ((far / good - 1.0).abs() < 0.05 && hop < 0.1, format!("slides {far:.2} cm, the formula says {good:.2} | falls 50 cm and hops {:.1} mm", hop * 10.0))
}
/// The hinges and the rope do not give way, and the claw hangs straight again.
fn claw() -> Said {
    let mut m = Machine::new(steps(), toys(), 1);
    m.settle(60);
    let (mut gap, mut long) = (0.0f32, 0.0f32);
    play_at(&mut m, 10.0, 0.0, |m| {
        let hub = m.world.claw_pose(0);
        for k in 0..FINGERS {
            gap = gap.max((m.world.claw_pose(1 + k).0 - hub.0 - hub.1.turn(hinge_at(k))).len());
        }
        long = long.max((m.top - hub.0 - hub.1.turn(V3::UP * TOP)).len() - m.rope);
    });
    let tilt = m.world.claw_pose(0).1.turn(V3::UP).y.clamp(-1.0, 1.0).acos().to_degrees();
    (gap < 0.05 && long < 0.05 && tilt < 1.0, format!("a hinge gives {:.2} mm | the rope is {:.2} mm too long | leans {tilt:.2} deg at the end", gap * 10.0, long * 10.0))
}
/// The pile comes to rest, and stays there.
fn still() -> Said {
    let all = each(8, |seed| {
        let mut m = poured(seed);
        m.settle(0);
        let (mut quiet, mut frames) = (0, 0);
        while quiet < 15 && frames < 1200 {
            m.frame();
            frames += 1;
            let fast = boxed(&m).iter().map(|&i| m.world.speed(i).0.len()).fold(0.0, f32::max);
            quiet = if fast < 0.5 { quiet + 1 } else { 0 };
        }
        m.settle(60);
        let ids = boxed(&m);
        let start: Vec<V3> = ids.iter().map(|&i| m.world.pose(i).0).collect();
        m.settle(600);
        let moved = ids.iter().zip(&start).map(|(&i, s)| (m.world.pose(i).0 - *s).len()).fold(0.0, f32::max);
        let fast = ids.iter().map(|&i| m.world.speed(i).0.len()).fold(0.0, f32::max);
        (frames as f32 / 60.0, moved, fast)
    });
    let most = |f: fn(&(f32, f32, f32)) -> f32| all.iter().map(f).fold(0.0, f32::max);
    let (calm, moved, fast) = (most(|a| a.0), most(|a| a.1), most(|a| a.2));
    (calm < 4.0 && moved < 0.1 && fast < 0.02, format!("calm after {calm:.1} s at most | then nothing moves more than {moved:.3} cm in 10 s, or faster than {fast:.4} cm/s"))
}
/// Nothing is in anything else: while it falls, at rest, and while the claw plays. In millimetre: toys, walls, claw.
fn sinks() -> Said {
    let all = each(6, |seed| {
        let mut m = poured(seed);
        let see = |o: &mut Overlap, m: &Machine| *o = o.or(overlap(m));
        let (mut fall, mut rest, mut play) = (Overlap::default(), Overlap::default(), Overlap::default());
        while m.pouring() || m.time < 390 {
            m.frame();
            see(&mut fall, &m);
        }
        for _ in 0..30 {
            m.frame();
            see(&mut rest, &m);
        }
        let mut dice = Dice(seed + 100);
        for _ in 0..3 {
            play_one(&mut m, &mut dice, |m| see(&mut play, m));
        }
        (fall, rest, play)
    });
    let of = |f: fn(&(Overlap, Overlap, Overlap)) -> Overlap| all.iter().map(f).fold(Overlap::default(), Overlap::or);
    let (fall, rest, play) = (of(|a| a.0), of(|a| a.1), of(|a| a.2));
    let mm = |o: Overlap| format!("{:.1}/{:.1}/{:.1}", o.toys * 10.0, o.walls * 10.0, o.claw * 10.0);
    (fall.worst() < 0.6 && rest.worst() < 0.2 && play.worst() < 0.5, format!("deepest in mm | falling {} | at rest {} | playing {}", mm(fall), mm(rest), mm(play)))
}
/// It wins often enough and not always, nothing flies away, and nothing stays in the open claw.
fn plays() -> Said {
    let all = each(16, |seed| {
        let mut m = poured(seed);
        m.settle(180);
        let mut dice = Dice(seed * 31 + 5);
        let (mut lifted, mut won, mut fast, mut lost, mut stuck, mut leans) = (0, 0, 0.0f32, 0, 0, vec![]);
        for _ in 0..8 {
            let mut lean = 0.0f32;
            let r = play_one(&mut m, &mut dice, |m| {
                if m.phase == Phase::Down || m.phase == Phase::Shut {
                    lean = lean.max(m.world.claw_pose(0).1.turn(V3::UP).y.clamp(-1.0, 1.0).acos().to_degrees());
                }
                for i in boxed(m) {
                    let (p, v) = (m.world.pose(i).0, m.world.speed(i).0);
                    // Up or aside: falling may be fast.
                    fast = fast.max(v3(v.x, v.y.max(0.0), v.z).len());
                    if p.x.abs() > HALF_W || p.z.abs() > HALF_D || !p.y.is_finite() {
                        lost += 1;
                    }
                }
            });
            lifted += r.0 as u32;
            won += r.1;
            stuck += m.held().is_some() as u32;
            leans.push(lean);
        }
        (lifted, won, fast, lost, stuck, leans)
    });
    let n = 128.0;
    let part = |k: u32| 100.0 * k as f32 / n;
    let won = part(all.iter().map(|a| a.1).sum());
    let fast = all.iter().map(|a| a.2).fold(0.0, f32::max);
    let (lost, stuck): (u32, u32) = (all.iter().map(|a| a.3).sum(), all.iter().map(|a| a.4).sum());
    let leans = sorted(all.iter().flat_map(|a| a.5.clone()).collect());
    let good = (30.0..70.0).contains(&won) && fast < 160.0 && lost == 0 && stuck == 0;
    (
        good,
        format!(
            "{n} plays, a centimetre beside a free toy | lifts {:.0}%, wins {won:.0}% | fastest up or aside {fast:.0} cm/s | out of the box {lost}, stuck in the claw {stuck} | the claw leans {:.0} deg, 1 in 10 over {:.0}",
            part(all.iter().map(|a| a.0).sum()),
            at(&leans, 0.5),
            at(&leans, 0.9)
        ),
    )
}
/// The same twice, and a saved machine goes on where it was.
fn same() -> Said {
    let run = || {
        let mut m = poured(7);
        m.settle(120);
        play_one(&mut m, &mut Dice(3), |_| {});
        m
    };
    let (a, b) = (run(), run());
    let mut c = Machine::load(steps(), toys(), 7, &a.save()).expect("its own save");
    let (lay, tags) = (|m: &Machine| boxed(m).iter().map(|&i| m.world.pose(i).0).collect::<Vec<_>>(), |m: &Machine| boxed(m).iter().map(|&i| m.items[i].tag).collect::<Vec<_>>());
    let (before, kept) = (lay(&a), tags(&a) == tags(&c));
    c.settle(180);
    let moved = before.iter().zip(lay(&c)).map(|(p, q)| (*p - q).len()).fold(0.0, f32::max);
    // Halfway pouring.
    let mut d = poured(8);
    d.settle(0);
    let mut e = poured(8);
    for _ in 0..60 {
        e.frame();
    }
    let half = Machine::load(steps(), toys(), 8, &e.save()).expect("its own save");
    let broken = [&[][..], &[9][..], &a.save()[..40], &[1, 77, 0, 0, 0][..]].iter().all(|b| Machine::load(steps(), toys(), 1, b).is_none());
    let good = a.hash() == b.hash() && kept && moved < 0.2 && half.left() == 30 && d.left() == 30 && broken;
    (good, format!("twice the same: {} | after a save the same toys: {kept}, none moves more than {moved:.3} cm | saved while pouring: {} of 30 | broken saves refused: {broken}", a.hash() == b.hash(), half.left()))
}
/// What somebody hears: a pour is loud, a pile at rest is silent, and the claw is heard too.
fn hears() -> Said {
    let mut m = poured(2);
    let mut pour = 0;
    while m.pouring() || m.time < 390 {
        m.frame();
        pour += m.world.knocks.len();
    }
    let mut rest = 0;
    for _ in 0..300 {
        m.frame();
        rest += m.world.knocks.len();
    }
    let (mut hand, mut fell) = (0, 0);
    let mut dice = Dice(6);
    for _ in 0..4 {
        play_one(&mut m, &mut dice, |m| {
            hand += m.world.knocks.iter().filter(|k| k.on == On::Claw).count();
            fell += m.fell.len();
        });
    }
    (pour > 60 && rest == 0 && hand > 3, format!("{pour} hits while 30 toys fall in, {rest} at rest, {hand} of the claw in four plays, {fell} won"))
}
/// Milliseconds a picture. Never bad: a computer in CI is slow and busy.
fn speed() -> Said {
    let mut m = poured(3);
    let mut one = |m: &mut Machine| {
        let t = Instant::now();
        for _ in 0..300 {
            m.frame();
        }
        t.elapsed().as_secs_f32() * 1000.0 / 300.0
    };
    let pour = one(&mut m);
    let rest = one(&mut m);
    m.drop();
    (true, format!("ms a picture: pouring {pour:.3}, at rest {rest:.3}, playing {:.3}", one(&mut m)))
}

fn main() {
    let all: [(&str, fn() -> Said); 9] =
        [("grey", grey), ("slides", slides), ("claw", claw), ("still", still), ("sinks", sinks), ("plays", plays), ("same", same), ("hears", hears), ("speed", speed)];
    let asked: Vec<String> = std::env::args().skip(1).collect();
    if let Some(no) = asked.iter().find(|a| all.iter().all(|(n, _)| n != a)) {
        eprintln!("There is no check called {no}");
        std::process::exit(2);
    }
    let mut bad = 0;
    for (name, run) in all.into_iter().filter(|(n, _)| asked.is_empty() || asked.iter().any(|a| a == n)) {
        let t = Instant::now();
        let (good, said) = run();
        bad += !good as u32;
        println!("{} {name:>6} | {said}  [{:.1} s]", if good { "ok " } else { "BAD" }, t.elapsed().as_secs_f32());
    }
    if bad > 0 {
        println!("{bad} BAD");
        std::process::exit(1);
    }
}
