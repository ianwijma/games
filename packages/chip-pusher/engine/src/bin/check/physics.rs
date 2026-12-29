//! One chip at a time, against the book.

use crate::rig::*;
use crate::{said, Said};
use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::world::GRAVITY;

/// Friction: a chip pushed off at 50 cm/s stops after v * v / (2 mu g). Then ten on top of each other:
/// the weight must not matter.
pub fn slide() -> Said {
    let go = |stack: usize| -> f32 {
        let mut e = Rig::floor();
        let ids: Vec<usize> = (0..stack).map(|k| e.chip(v3(-20.0, CHIP_H + k as f32 * 0.19, -20.0), Quat::ID)).collect();
        e.run(30);
        let from = e.at(ids[0]).x;
        for i in &ids {
            e.0.kick(*i, v3(50.0, 0.0, 0.0), V3::ZERO);
        }
        e.run(120);
        e.at(ids[0]).x - from
    };
    let book = 50.0 * 50.0 / (2.0 * (MU_CHIP * MU_DECK).sqrt() * -GRAVITY);
    let (one, ten) = (go(1), go(10));
    let good = |x: f32| (x - book).abs() < 0.02 * book;
    said(good(one) && good(ten), format!("one chip {one:.2} cm, ten on top of each other {ten:.2} cm, the book {book:.2} cm"))
}

/// At which overhang does a chip tip? The true answer: when its middle passes the edge.
pub fn edge() -> Said {
    let find = |two: bool, turn: f32| -> f32 {
        let (mut lo, mut hi) = (0.4f32, 1.4f32);
        for _ in 0..7 {
            let m = (lo + hi) * 0.5;
            let mut e = Rig::floor();
            let i = if two {
                e.chip(v3(0.0, CHIP_H, -20.0), Quat::ID);
                let p = v3(libm::cosf(turn) * m * CHIP_R, CHIP_H * 3.0 + 0.001, -20.0 + libm::sinf(turn) * m * CHIP_R);
                e.chip(p, Quat::ID)
            } else {
                e.chip(v3(0.0, CHIP_H, (m - 1.0) * CHIP_R), Quat::axis_angle(v3(0.0, 1.0, 0.0), turn))
            };
            e.run(180);
            if e.face(i).y.abs() < 0.995 || e.at(i).y < 0.0 {
                hi = m
            } else {
                lo = m
            }
        }
        (lo + hi) * 0.5
    };
    let span = |two: bool| {
        let v: Vec<f32> = (0..6).map(|k| find(two, k as f32 * 0.26)).collect();
        (v.iter().cloned().fold(9.0, f32::min), v.iter().cloned().fold(0.0, f32::max))
    };
    let (a, b) = (span(false), span(true));
    let good = [a.0, a.1, b.0, b.1].iter().all(|x| (0.95..=1.03).contains(x));
    said(good, format!("over the edge of the table at {:.2} to {:.2}, on another chip at {:.2} to {:.2} (the book: 1.00)", a.0, a.1, b.0, b.1))
}

/// Dropped from 10 cm. How far does its lowest point come off the table again, how deep does it go in?
pub fn bounce() -> Said {
    let mut good = true;
    let mut out = vec![];
    for (name, tilt) in [("flat", 0.0f32), ("20 degrees", 0.35), ("60 degrees", 1.05), ("85 degrees", 1.48)] {
        let mut e = Rig::floor();
        let i = e.chip(v3(0.0, 10.0, -20.0), Quat::axis_angle(v3(1.0, 0.0, 0.0), tilt));
        let (mut hit, mut hop, mut deep, mut rest) = (false, 0.0f32, 0.0f32, 0.0f32);
        for f in 0..360 {
            e.run(1);
            let u = e.under(i);
            hit |= u < 0.03;
            if hit {
                hop = hop.max(u);
                deep = deep.max(-u);
            }
            if e.speed(i) > 0.5 {
                rest = (f + 1) as f32 / 60.0;
            }
        }
        good &= hop < 0.04 && deep < 0.05 && rest < 3.0;
        out.push(format!("{name}: hops {:.2} mm, {:.2} mm deep, still after {rest:.2} s", hop * 10.0, deep * 10.0));
    }
    said(good, out.join(" | "))
}

/// Where does a dropped chip end up? As the machine drops them: from 11 cm, almost upright.
pub fn land(pile: bool) -> Said {
    let count = if pile { 40 } else { 60 };
    let (mut way, mut time, mut hop, mut flat) = (0.0f32, 0.0f32, 0.0f32, 0usize);
    let mut rng = Rng(77);
    for _ in 0..count {
        let mut e = Rig::floor();
        let mut top = 0.0;
        if pile {
            for l in 0..3 {
                for x in -3..=3 {
                    for z in -3..=3 {
                        let o = 0.8 * (l % 2) as f32;
                        e.chip(v3(x as f32 * 2.45 + o, CHIP_H + l as f32 * 0.191, -20.0 + z as f32 * 2.45 + o), Quat::ID);
                    }
                }
            }
            e.run(30);
            top = 0.57;
        }
        let q = Quat::axis_angle(v3(0.0, 1.0, 0.0), rng.range(-0.5, 0.5)).mul(Quat::axis_angle(v3(1.0, 0.0, 0.0), rng.range(1.1, 1.5)));
        let from = v3(rng.range(-1.0, 1.0), 8.4 + top, -20.0 + rng.range(-1.0, 1.0));
        let i = e.chip(from, q);
        let (mut low, mut up, mut done) = (99.0f32, 0.0f32, 0.0f32);
        for f in 0..240 {
            e.run(1);
            let u = e.under(i);
            low = low.min(u);
            if low < top + 0.05 {
                up = up.max(u - low);
            }
            if e.speed(i) > 1.0 {
                done = f as f32 / 60.0;
            }
        }
        let p = e.at(i);
        way += ((p.x - from.x).powi(2) + (p.z - from.z).powi(2)).sqrt() / count as f32;
        time += done / count as f32;
        hop += up / count as f32;
        flat += (e.face(i).y.abs() > 0.9) as usize;
    }
    let text = format!("{}: {way:.2} cm away, lies after {time:.2} s, hops {:.1} mm, flat {flat} of {count}", if pile { "on a pile" } else { "on a bare table" }, hop * 10.0);
    said((0.8..2.5).contains(&way) && time < 1.0 && flat + 2 >= count, text)
}

/// The shelf stands still for 15 s. A real table does not move at all.
pub fn creep() -> Said {
    let mut m = machine(0, 1.0, false);
    m.fill(400);
    m.moving = false;
    run(&mut m, 300);
    let start: Vec<V3> = (0..m.pieces.len()).map(|i| m.pose(i).0).collect();
    let gone = m.won + m.lost;
    run(&mut m, 900);
    let mut d: Vec<f32> = (0..start.len()).filter(|i| m.pieces[*i].place == Place::Table).map(|i| (m.pose(i).0 - start[i]).len() * 10.0).collect();
    d.sort_by(|a, b| a.total_cmp(b));
    let fell = m.won + m.lost - gone;
    let worst = d[d.len() * 99 / 100];
    said(worst < 0.02 && fell == 0, format!("400 chips, 15 s: half of them {:.3} mm, the worst 1% {worst:.3} mm, fell by themselves {fell}", d[d.len() / 2]))
}
