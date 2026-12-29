//! Towers: they stand when they should, and fall when they should.

use crate::rig::*;
use crate::{said, Said};
use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::Kit;
use chip_pusher::world::GRAVITY;

const PER: usize = 6;
const RING: f32 = 2.42;

/// One tower on its own, laid like bricks. `z` is its middle: the table ends at z = 0.
struct Tower {
    e: Rig,
    start: Vec<V3>,
}
impl Tower {
    fn new(z: f32, layers: usize) -> Tower {
        let mut e = Rig::floor();
        let mut start = vec![];
        for l in 0..layers {
            for k in 0..PER {
                let a = (k as f32 + 0.5 * (l % 2) as f32) * std::f32::consts::TAU / PER as f32;
                let p = v3(RING * a.cos(), CHIP_H + 0.001 + l as f32 * (2.0 * CHIP_H + 0.001), z + RING * a.sin());
                e.chip(p, Quat::axis_angle(v3(0.0, 1.0, 0.0), a));
                start.push(p);
            }
        }
        Tower { e, start }
    }
    /// How many chips came down more than two layers.
    fn down(&self) -> usize {
        (0..self.start.len()).filter(|i| self.e.at(*i).y < self.start[*i].y - 0.45).count()
    }
}

/// A tower on a table at rest, for 20 seconds.
pub fn stands(per: usize, layers: usize) -> Said {
    let mut m = machine(0, 1.0, false);
    m.moving = false;
    m.tower(v3(0.0, 0.0, 13.0), per, layers, if per == 1 { 0.0 } else { RING }, &[]);
    let n = per * layers;
    let start: Vec<V3> = (0..n).map(|i| m.pose(i).0).collect();
    run(&mut m, 20 * 60);
    let top = m.pose(n - 1).0.y;
    let far = (0..n).map(|i| m.pose(i).0 - start[i]).map(|d| (d.x * d.x + d.z * d.z).sqrt()).fold(0.0, f32::max);
    let sunk = (start[n - 1].y - top) / start[n - 1].y * 100.0;
    // Contacts give in a little, so the lower chips of a high stack sit deeper: 12% for a single 40.
    said(sunk < 15.0 && far < 0.1, format!("{per} x {layers}: slid {:.2} mm, shrunk {sunk:.1}% in 20 s", far * 10.0))
}

/// Every way of stacking, one to four towers next to each other between the chips: is every chip
/// there right after it is built, and three seconds later?
pub fn whole(lighter: bool) -> Said {
    let (mut bad, mut all) = (vec![], 0);
    for (how, most) in [(Build::Crooked, [35, 20]), (Build::Stacks, [35, 20]), (Build::Stairs, [55, 35]), (Build::Bricks, [55, 55])] {
        for count in 1..=4 {
            for layers in [20, most[lighter as usize]] {
                let mut m = Machine::new(if lighter { Machine::LIGHTER } else { Machine::FULL }, 1.0, &Kit::default());
                m.fill(300);
                m.moving = false;
                run(&mut m, 120);
                m.build = how;
                let before = m.serial_now();
                m.towers_on_table(count, layers, &[]);
                let ids: Vec<usize> = (0..m.pieces.len()).filter(|i| m.pieces[*i].serial > before).collect();
                let start: Vec<V3> = ids.iter().map(|i| m.pose(*i).0).collect();
                run(&mut m, 180);
                let there = ids.iter().filter(|i| m.pieces[**i].place == Place::Table && m.pieces[**i].serial > before).count();
                let far = ids.iter().zip(&start).map(|(i, s)| m.pose(*i).0 - *s).map(|d| (d.x * d.x + d.z * d.z).sqrt()).fold(0.0, f32::max);
                all += 1;
                // Chips that touch the tower make it settle 3 mm or so. More than 5 is not standing.
                if there < count * layers * PER || far > 0.5 {
                    bad.push(format!("{count} of {layers} layers: {there} chips there, moved up to {:.1} mm", far * 10.0));
                }
            }
        }
    }
    said(bad.is_empty(), format!("{}: {} of {all} stand {}", if lighter { "lighter" } else { "full" }, all - bad.len(), bad.join("; ")))
}

/// Built with its middle this far (cm) past the edge of the table. Its radius is 3.6.
pub fn over() -> Said {
    let down: Vec<(f32, usize)> = [-3.0f32, -2.0, -1.0, 0.0]
        .into_iter()
        .map(|past| {
            let mut t = Tower::new(past, 20);
            t.e.run(240);
            (past, t.down())
        })
        .collect();
    said(down[0].1 == 0 && down[3].1 > 100, format!("chips of 120 that come down, by how far (cm) its middle is past the edge: {down:?}"))
}

/// A beam pushes the upper half 3 cm. That half has to come down, whatever the speed.
pub fn bump() -> Said {
    let down: Vec<(f32, usize)> = [4.0f32, 15.0, 60.0, 200.0]
        .into_iter()
        .map(|speed| {
            let mut t = Tower::new(-20.0, 20);
            let b = t.e.block(v3(0.0, 2.9, -26.0), v3(6.0, 0.9, 2.0), true);
            t.e.run(60);
            let frames = ((3.0 + 0.36) / speed * 60.0).ceil().max(1.0);
            t.e.drive(b, v3(0.0, 0.0, (3.0 + 0.36) / frames * 60.0));
            t.e.run(frames as usize);
            t.e.drive(b, V3::ZERO);
            t.e.run(150);
            (speed, t.down())
        })
        .collect();
    said(down.iter().all(|d| (42..=70).contains(&d.1)), format!("chips of 120 that come down, by speed (cm/s): {down:?}"))
}

/// One stack of 20 that lay still. The top one goes up at 60 cm/s: the book says 1.83 cm, and the next
/// one does not follow. Then one is knocked aside: the more weight on it, the sooner it stops.
pub fn free() -> Said {
    let stack = |n: usize| {
        let mut e = Rig::empty();
        e.block(v3(0.0, -2.0, 0.0), v3(60.0, 2.0, 60.0), false);
        for k in 0..n {
            e.chip(v3(0.0, CHIP_H + 0.001 + k as f32 * (2.0 * CHIP_H + 0.001), 0.0), Quat::ID);
        }
        e.run(90);
        e
    };
    let mut e = stack(20);
    let (a, b) = (e.at(19).y, e.at(18).y);
    e.0.kick(19, v3(0.0, 60.0, 0.0), V3::ZERO);
    let (mut top, mut next) = (0.0f32, 0.0f32);
    for _ in 0..12 {
        e.run(1);
        top = top.max(e.at(19).y - a);
        next = next.max(e.at(18).y - b);
    }
    let mut good = (1.6..2.0).contains(&top) && next < 0.02;
    let mut text = format!("pulled up: {top:.2} cm (the book 1.83), the next one {:.2} mm", next * 10.0);
    for k in [15usize, 10, 5] {
        let mut e = stack(20);
        e.0.kick(k, v3(100.0, 0.0, 0.0), V3::ZERO);
        e.run(60);
        let above = (19 - k) as f32;
        let book = 100.0 * 100.0 / (2.0 * MU_CHIP * -GRAVITY * (2.0 * above + 1.0));
        let x = e.at(k).x;
        if book < 1.3 {
            good &= x < book * 1.15 && x > book * 0.4;
        }
        text += &format!(" | knocked with {above} on it: {x:.2} cm (the book {})", if book > 1.3 { "falls off".to_string() } else { format!("at most {book:.2}") });
    }
    said(good, text)
}

/// How far does a tower walk in a minute of play, with resting and without? One table says little.
pub fn walk() -> Said {
    let far = |rest: bool| -> Vec<f32> {
        let mut out = vec![0.0; 6];
        std::thread::scope(|s| {
            for (seed, out) in out.iter_mut().enumerate() {
                s.spawn(move || {
                    let mut m = machine(seed as u32, 1.0, false);
                    m.world.rest = rest;
                    m.fill(300);
                    m.moving = false;
                    run(&mut m, 150);
                    m.moving = true;
                    let before = m.serial_now();
                    m.tower_on_table(3.5, 15.2, 20, &[]);
                    let ids: Vec<(usize, u32)> = (0..m.pieces.len()).map(|i| (i, m.pieces[i].serial)).filter(|p| p.1 > before).collect();
                    for f in 0..3600 {
                        if f % 15 == 0 {
                            let x = m.rng.range(-12.0, 12.0);
                            m.drop(x, 0);
                        }
                        m.frame();
                    }
                    // The middle one of its chips; what fell off counts as one chip past the edge.
                    let there = |(i, serial): (usize, u32)| m.pieces[i].serial == serial && m.pieces[i].place == Place::Table;
                    let mut z: Vec<f32> = ids.iter().map(|p| if there(*p) { m.pose(p.0).0.z } else { FRONT + 1.2 }).collect();
                    z.sort_by(|a, b| a.total_cmp(b));
                    *out = z[z.len() / 2] - 15.2;
                });
            }
        });
        out
    };
    let mean = |v: &[f32]| v.iter().sum::<f32>() / v.len() as f32;
    let (with, without) = (far(true), far(false));
    let (a, b) = (mean(&with), mean(&without));
    said((a - b).abs() < 2.0, format!("in a minute {a:.1} cm, and {b:.1} cm when nothing ever rests, over {} tables: {with:.1?} and {without:.1?}", with.len()))
}
