//! Does the contact code see every contact, and does nothing go through anything?
//!
//! The exact distance between two convex things is the largest gap you can find by looking from any
//! direction. Below zero it is how far you have to pull them apart. Slow, but there is no way to be
//! wrong about it.

use crate::rig::*;
use crate::{said, Said};
use chip_pusher::machine::*;
use chip_pusher::math::*;
use chip_pusher::parts::{Kit, Prize};
use chip_pusher::touch::*;
use chip_pusher::world::*;

/// Half the size of a prize that is still a flat thing, as thick as those can be, and of a small crate. A
/// flat thing that is thicker misses too many contacts with the side wall (4 to 5% at 2 cm).
const PRIZE: V3 = v3(2.0, 0.5, 3.0);
pub const CRATE: V3 = v3(2.0, 1.5, 3.0);

/// A chip that is `r` wide (half of it), or a card or a prize of this half size.
fn plate(p: V3, q: Quat, r: f32, flat: Option<V3>) -> Plate {
    let (ax, n, az) = q.axes();
    match flat {
        Some(h) => {
            let e = Prize { h, weight: 1.0 }.edge();
            Plate { c: p, ax, n, az, shape: Shape::Rect(h.x - e, h.z - e), h: h.y, e, fixed_face: false }
        }
        None => Plate { c: p, ax, n, az, shape: Shape::Disc(r - BEVEL), h: chip_h(r), e: BEVEL, fixed_face: false },
    }
}

fn some_way(r: &mut Rng) -> V3 {
    loop {
        let v = v3(r.range(-1.0, 1.0), r.range(-1.0, 1.0), r.range(-1.0, 1.0));
        if v.len2() > 0.01 && v.len2() < 1.0 {
            return v.norm_or(v3(0.0, 1.0, 0.0));
        }
    }
}

/// The largest gap, and the direction in which it is seen: from the other thing to `a`.
fn exact(gap: &dyn Fn(V3) -> f32, first: &[V3], r: &mut Rng) -> (f32, V3) {
    let mut best = (f32::MIN, v3(0.0, 1.0, 0.0));
    let look = |n: V3, best: &mut (f32, V3)| {
        let g = gap(n);
        if g > best.0 {
            *best = (g, n);
        }
    };
    for n in first {
        look(*n, &mut best);
        look(-*n, &mut best);
    }
    for _ in 0..500 {
        look(some_way(r), &mut best);
    }
    let mut wide = 0.3;
    for _ in 0..16 {
        for _ in 0..24 {
            let n = (best.1 + some_way(r) * wide).norm_or(best.1);
            look(n, &mut best);
        }
        wide *= 0.6;
    }
    best
}

/// How a thing lies: mostly almost flat or almost upright, as on a real table, sometimes anyhow.
fn some_turn(r: &mut Rng) -> Quat {
    let spin = Quat::axis_angle(v3(0.0, 1.0, 0.0), r.range(0.0, 6.28));
    let a = r.range(0.0, 6.28);
    let axis = v3(a.cos(), 0.0, a.sin());
    let tilt = match (r.next() * 4.0) as u32 {
        0 => r.range(0.0, 0.03),
        1 => r.range(0.03, 0.6),
        2 => r.range(1.2, 1.5708),
        _ => r.range(0.0, 1.5708),
    };
    Quat::axis_angle(axis, tilt).mul(spin)
}

/// Random poses of two things that touch, against the exact distance between them. `chips`: how wide (half of
/// it) a chip is, and the other one when there are two.
pub fn touch(poses: usize, chips: [f32; 2]) -> Said {
    let mut r = Rng(4242);
    // The parts of the machine, at its real size.
    let block = |c: V3, h: V3| Block { c, h, v: V3::ZERO, mu: 0.2, driven: false };
    let parts = [
        ("wall", block(v3(0.0, 18.0, -20.0), v3(18.0, 20.0, 9.0))),
        ("shelf", block(v3(0.0, 0.3, -12.75), v3(14.98, 2.3, 17.25))),
        ("table", block(v3(0.0, -2.0, -5.0), v3(15.0, 2.0, 25.0))),
        ("side wall", block(v3(17.0, 10.0, -8.5), v3(2.0, 14.0, 21.5))),
    ];
    let mut rows: Vec<(String, Option<Block>, Option<V3>, Option<V3>)> = vec![];
    for (name, b) in parts {
        rows.push((format!("chip on {name}"), Some(b), None, None));
        rows.push((format!("card on {name}"), Some(b), Some(CARD), None));
        rows.push((format!("prize on {name}"), Some(b), Some(PRIZE), None));
        rows.push((format!("crate on {name}"), Some(b), Some(CRATE), None));
    }
    rows.push(("chip on chip".into(), None, None, None));
    rows.push(("chip on card".into(), None, None, Some(CARD)));
    rows.push(("card on card".into(), None, Some(CARD), Some(CARD)));
    rows.push(("chip on prize".into(), None, None, Some(PRIZE)));
    rows.push(("prize on card".into(), None, Some(PRIZE), Some(CARD)));
    rows.push(("chip on crate".into(), None, None, Some(CRATE)));
    rows.push(("crate on chip".into(), None, Some(CRATE), None));
    rows.push(("crate on card".into(), None, Some(CRATE), Some(CARD)));
    rows.push(("crate on prize".into(), None, Some(CRATE), Some(PRIZE)));
    rows.push(("crate on crate".into(), None, Some(CRATE), Some(CRATE)));
    // Of other chips only what has a chip in it.
    if chips != [CHIP_R; 2] {
        rows.retain(|row| row.2.is_none() || (row.1.is_none() && row.3.is_none()));
    }
    let mut good = true;
    let mut text = format!("{poses} poses each, chips of {:.0} and {:.0} mm. Not found, too deep, pushed the wrong way, and 90% of what is not found is less deep than:", chips[0] * 20.0, chips[1] * 20.0);
    // All chips have the same shape. What the contact code rounds off at an edge grows along with them, so two
    // big ones go that much deeper as well.
    let scale = (chips[0].min(chips[1]) / CHIP_R).max(1.0);
    for (name, block, flat, other) in rows {
        let (mut n, mut lost, mut off, mut wrong) = (0, 0, 0, 0);
        let mut unseen: Vec<f32> = vec![];
        let reach = |flat: Option<V3>, chip: f32| flat.map_or(chip, |h| (h.x * h.x + h.z * h.z).sqrt());
        while n < poses {
            let q = some_turn(&mut r);
            let mut a = plate(V3::ZERO, q, chips[0], flat);
            let b = plate(V3::ZERO, some_turn(&mut r), chips[1], other);
            // Somewhere close to the other thing.
            let size = reach(flat, chips[0]);
            a.c = match &block {
                Some(s) => {
                    let mut p = s.c + v3(r.range(-1.0, 1.0) * s.h.x, r.range(-1.0, 1.0) * s.h.y, r.range(-1.0, 1.0) * s.h.z);
                    // To the front or the top, and one time in three close to the edge between those.
                    let edge = r.next() < 0.33;
                    if edge || r.next() < 0.5 {
                        p.y = s.c.y + s.h.y + r.range(-size, size);
                    }
                    if edge || p.y < s.c.y + s.h.y - size {
                        p.z = s.c.z + s.h.z + r.range(-size, size);
                    }
                    p
                }
                None => some_way(&mut r) * r.range(0.0, size + reach(other, chips[1])),
            };
            let gap = |a: &Plate, w: V3| match &block {
                Some(s) => (a.c - s.c).dot(w) - a.reach(w) - w.x.abs() * s.h.x - w.y.abs() * s.h.y - w.z.abs() * s.h.z,
                None => (a.c - b.c).dot(w) - a.reach(w) - b.reach(w),
            };
            let axes = [v3(1.0, 0.0, 0.0), v3(0.0, 1.0, 0.0), v3(0.0, 0.0, 1.0), a.n, b.n];
            let (sep, way) = exact(&|w| gap(&a, w), &axes, &mut r);
            // Bring it to a depth that happens in play.
            let want = -r.range(0.01, 0.15) * scale;
            a.c += way * (want - sep);
            let (sep, way) = exact(&|w| gap(&a, w), &axes, &mut r);
            if !(-0.16 * scale..=-0.008 * scale).contains(&sep) {
                continue;
            }
            n += 1;
            let mut f = Found::new();
            let face = match &block {
                Some(s) => block_face(s, &a),
                None => b,
            };
            collide(&a, &face, 0.02, &mut f);
            if f.count == 0 || f.lowest() > 0.0 {
                lost += 1;
                unseen.push(-sep);
            } else {
                off += (f.lowest() < sep - 0.1) as usize;
                wrong += (f.n.dot(way) < 0.0) as usize;
            }
        }
        let part = |k: usize| k as f32 / n as f32 * 100.0;
        // Two flat things that cut through each other are rare, and the hardest to see. With a crate nothing
        // is missed, except for what is almost nothing.
        let crate_ = [flat, other].contains(&Some(CRATE));
        let most = if crate_ {
            1.0
        } else if flat.is_some() && other.is_some() {
            7.0
        } else {
            3.5
        };
        good &= part(lost) < most;
        // What is not found is a sliver, and it is seen a moment later: this says how thick those are.
        unseen.sort_by(f32::total_cmp);
        let sliver = unseen.get(unseen.len() * 9 / 10).map_or(0.0, |d| d * 10.0);
        text += &format!("\n{name:18} {:5.1}% {:5.1}% {:5.1}%  {sliver:.1} mm{}", part(lost), part(off), part(wrong), if part(lost) < most { "" } else { "  <- too many" });
    }
    said(good, text)
}

/// Do chips stay where they can be? A full table, a finger that stays down, towers and rain, as a
/// player does. A chip that stays inside a part with its middle is swallowed.
pub fn gaps(seed: u32, seconds: usize, kit: &Kit) -> Said {
    const PARTS: [&str; 4] = ["back wall", "shelf front", "side walls", "table"];
    let mut m = fitted(seed, 1.0, kit);
    let chips = some(kit, 1000);
    m.build = Build::Stacks;
    m.fill_where(&chips, |_, _| true);
    for k in 0..3 {
        let x = ((k as f32 + 0.5) / 3.0 * 2.0 - 1.0) * (m.half_w - 5.0);
        m.card(v3(x, 7.5, m.front - 7.0), Quat::axis_angle(v3(0.0, 1.0, 0.0), k as f32), 0);
    }
    let (mut deepest, mut gone, mut sum) = ([0.0f32; 4], [0usize; 4], [0usize; 4]);
    let mut looks = 0;
    let mut stuck: Vec<(u32, [u8; 4])> = vec![];
    for f in 0..seconds * 60 {
        if f >= 120 && f % 6 == 0 {
            let x = (m.half_w - 3.0) * libm::sinf(f as f32 * 0.011 + seed as f32);
            m.drop(x, chips[f / 6 % 1000]);
        }
        if m.lift.is_some() {
            // With all sizes there is room for one tower, and it comes up. The gaps close and open.
            if f % 900 == 180 {
                m.raise(&chips[..120], Some((A_PRIZE, 0)));
            }
            if let Some(flaps) = &mut m.flaps {
                flaps.closed = f % 600 >= 300;
            }
        } else if f == 180 {
            m.towers_on_table(4, 20, &[]);
        }
        if f % 600 == 300 {
            m.rain(&chips[..100]);
        }
        m.frame();
        if f % 10 != 9 {
            continue;
        }
        looks += 1;
        let mut lost = [0usize; 4];
        for i in 0..m.pieces.len() {
            let piece = m.pieces[i];
            if stuck.len() <= i {
                stuck.resize(i + 1, (0, [0; 4]));
            }
            if stuck[i].0 != piece.serial {
                stuck[i] = (piece.serial, [0; 4]);
            }
            if piece.place != Place::Table {
                continue;
            }
            let (p, q) = m.pose(i);
            let (ax, n, az) = q.axes();
            let mut deep = [0.0f32; 4];
            let mut look = |r: V3| {
                let shelf = if r.y > 0.05 { (m.shelf_z - r.z).min(SHELF_TOP - r.y) } else { 0.0 };
                let wall = if r.y > SHELF_TOP - 0.05 { m.back - r.z } else { 0.0 };
                let side = if r.z < m.wall_end && r.y > 0.0 { (r.x.abs() - m.half_w).min(m.wall_end - r.z) } else { 0.0 };
                let table = if r.x.abs() < m.half_w { (-r.y).min(m.front - r.z).min(m.half_w - r.x.abs()) } else { 0.0 };
                for (d, s) in deep.iter_mut().zip([wall, shelf, side, table]) {
                    *d = d.max(s);
                }
            };
            if piece.kind == A_CARD {
                for (x, z) in [(1.0, 1.0), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0), (0.0, 0.0)] {
                    look(p + ax * (CARD.x * x) + az * (CARD.z * z));
                }
            } else if piece.kind == A_CHIP {
                let r = m.chip_r(piece.size);
                for k in 0..24 {
                    let a = k as f32 * std::f32::consts::TAU / 24.0;
                    for s in [-1.0, 1.0] {
                        look(p + (ax * a.cos() + az * a.sin()) * (r - BEVEL) + n * (s * chip_h(r)));
                    }
                }
            }
            let middle = [
                p.z < m.back,
                p.z < m.shelf_z && p.y < SHELF_TOP,
                p.z < m.wall_end && p.x.abs() > m.half_w && p.y > 0.0,
                p.y < 0.0 && p.z < m.front && p.x.abs() < m.half_w,
            ];
            for k in 0..4 {
                sum[k] += (deep[k] > 0.1) as usize;
                // A hard hit presses a chip in for a moment. Only half a second or more is stuck.
                stuck[i].1[k] = if middle[k] { stuck[i].1[k].saturating_add(1) } else { 0 };
                lost[k] += (stuck[i].1[k] > 3) as usize;
                deepest[k] = deepest[k].max(deep[k]);
            }
        }
        for k in 0..4 {
            gone[k] = gone[k].max(lost[k]);
        }
    }
    let mut text = format!("table {seed}{}, {seconds} s: {} on the table, {} won, {} at the side", about(kit), m.on_table(), m.won, m.lost);
    for k in 0..4 {
        text += &format!(" | {}: swallowed {}, more than 1 mm in {:.1}, deepest {:.1} mm", PARTS[k], gone[k], sum[k] as f32 / looks as f32, deepest[k] * 10.0);
    }
    said(gone.iter().sum::<usize>() == 0, text)
}

/// How deep are chips inside each other, after hard play? Not as the engine sees it: exactly.
pub fn overlap(seed: u32, kit: &Kit) -> Said {
    let mut m = fitted(seed, 1.0, kit);
    let chips = some(kit, 1000);
    m.build = Build::Stacks;
    m.fill_where(&chips, |_, _| true);
    run(&mut m, 120);
    for f in 0..30 * 60 {
        if f % 6 == 0 {
            m.drop(12.0 * libm::sinf(f as f32 * 0.011 + seed as f32), chips[f / 6 % 1000]);
        }
        if m.lift.is_some() {
            if f % 700 == 60 {
                m.raise(&chips[..120], Some((A_PRIZE, 0)));
            }
        } else if f == 60 {
            m.towers_on_table(4, 20, &[]);
        }
        if f % 600 == 200 {
            m.rain(&chips[..100]);
        }
        m.frame();
    }
    // A chip of 29 g that lands on one of 4 g is in it for a moment: 1.5 times a minute in ordinary play, against
    // 0.2 with usual chips, and never for half a second. What stays in each other is what counts.
    if !kit.chips.is_empty() {
        run(&mut m, 60);
    }
    let mut r = Rng(77);
    let lies = |i: &usize| m.pieces[*i].place != Place::Empty && m.pieces[*i].kind == A_CHIP;
    let mut all: Vec<Plate> = (0..m.pieces.len()).filter(lies).map(|i| (m.pose(i), m.chip_r(m.pieces[i].size))).map(|((p, q), r)| plate(p, q, r, None)).collect();
    all.sort_by(|a, b| a.c.x.total_cmp(&b.c.x));
    let (mut half, mut one, mut worst) = (0, 0, 0.0f32);
    let far = 2.0 * m.world.widest;
    for (i, a) in all.iter().enumerate() {
        for b in all[i + 1..].iter().take_while(|b| b.c.x - a.c.x < far) {
            let d = a.c - b.c;
            if d.len2() > far * far {
                continue;
            }
            let gap = |w: V3| d.dot(w).abs() - a.reach(w) - b.reach(w);
            // Lying neatly on or next to each other is quick to see. Else look from everywhere.
            let near = gap(a.n).max(gap(b.n)).max(gap(d.norm_or(a.n)));
            if near > -0.03 {
                continue;
            }
            // As a part of how thick the two are, and then as if they were usual ones. What the contact code does not
            // see of two chips that lean on each other grows along with them, as in `touch`: 1.3 mm of 24 mm chips
            // is 2.1 mm of 39 mm ones.
            let deep = -exact(&gap, &[a.n, b.n, d.norm_or(a.n)], &mut r).0 * 2.0 * CHIP_H / (a.h + b.h);
            half += (deep > 0.05) as usize;
            one += (deep > 0.1) as usize;
            worst = worst.max(deep);
        }
    }
    // A pile with all sizes is a third heavier, and what is jammed in it gives in more: over six tables 0 to 3 pairs,
    // against 0 or 1 with usual chips. The deepest one is as deep.
    let most = if kit.chips.is_empty() { 1 } else { 3 };
    said(one <= most && worst < 0.15, format!("table {seed}{}: {} chips, pairs more than 0.5 mm in each other {half}, 1 mm {one}, deepest {:.1} mm", about(kit), all.len(), worst * 10.0))
}
