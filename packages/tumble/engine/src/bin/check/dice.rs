//! Two dice on the small grey table that the owner threw on, on 2026-12-30.
use crate::{between, Judge, Luck};
use tumble::math::*;
use tumble::things::*;
use tumble::world::World;

/// Half the cloth.
const HALF_W: f32 = 11.0;
const HALF_D: f32 = 19.0;
/// A die of 19 mm that weighs 8 g, with edges that are nearly sharp.
const DIE: f32 = 1.9;
const ROUND: f32 = 0.12;
const PARTS: u32 = 4;

fn die() -> Thing {
    Thing { shape: Shape::Block { size: V3::all(DIE), r: ROUND }, mass: 8.2, grip: 0.25, bounce: 0.4, rolls: 0.0 }
}
/// Cloth, and four sides of rubber.
fn table() -> World {
    let mut w = World::new(PARTS);
    let (x, z, far, high) = (HALF_W, HALF_D, 10.0, 80.0);
    let mut one = |from: V3, to: V3, bounce: f32, grip: f32| w.still(&Still { block: between(from, to), grip, bounce });
    one(v3(-x - far, -10.0, -z - far), v3(x + far, 0.0, z + far), 0.45, 0.4);
    one(v3(-x - far, -10.0, -z - far), v3(x + far, high, -z), 0.6, 0.5);
    one(v3(-x - far, -10.0, z), v3(x + far, high, z + far), 0.6, 0.5);
    one(v3(-x - far, -10.0, -z - far), v3(-x, high, z + far), 0.6, 0.5);
    one(v3(x, -10.0, -z - far), v3(x + far, high, z + far), 0.6, 0.5);
    w
}
/// Throws as thumbs give them: soft to hard, and never quite straight. Puts the dice in the hand and lets go.
fn throw(w: &mut World, k: u32) -> Vec<usize> {
    let mut d = Luck(k * 7919 + 11);
    let speed = d.between(130.0, 380.0);
    let (s, lift, spin) = (d.between(-0.35, 0.35), d.between(10.0, 60.0), speed * d.between(0.1, 0.22));
    let ahead = v3(s, 0.0, -(1.0 - s * s).sqrt());
    let side = v3(-ahead.z, 0.0, ahead.x);
    [-0.9f32, 0.9]
        .into_iter()
        .map(|off| {
            let at = v3(0.0, 7.0, HALF_D - 5.0) + side * (off * DIE) + V3::UP * d.between(-0.4, 0.4) + ahead * d.between(-0.6, 0.6);
            let v = ahead * (speed * d.between(0.94, 1.06)) + side * (speed * d.between(-0.07, 0.07)) + V3::UP * (lift * d.between(0.9, 1.1));
            // Forward over its edge, as it rolls out of a hand, and a bit any other way.
            let turns = side * (-spin * d.between(0.6, 1.2)) + v3(d.between(-1.0, 1.0), d.between(-1.0, 1.0), d.between(-1.0, 1.0)) * (spin * 0.45);
            let i = w.thing(&die(), at, d.turn());
            w.kick(i, v, turns);
            i
        })
        .collect()
}
/// Which side is on top, 0 to 5 for +x, -x, +y, -y, +z, -z of the die itself, and how straight it lies: 1 is flat.
fn top(q: Quat) -> (usize, f32) {
    let up = q.mat().0.map(|a| a.y);
    let k = (1..3).fold(0, |k, i| if up[i].abs() > up[k].abs() { i } else { k });
    (k * 2 + (up[k] < 0.0) as usize, up[k].abs())
}
fn blocks(w: &World, ids: &[usize]) -> Vec<Block> {
    ids.iter().map(|&i| w.pose(i)).map(|(at, q)| Block::new(at, V3::all(DIE), ROUND, q)).collect()
}
/// How deep the corners of this block are in the table.
fn in_table(b: &Block) -> f32 {
    (0..8).fold(0.0f32, |most, n| {
        let p = b.corner(n);
        most.max(b.r - p.y).max(b.r + p.x.abs() - HALF_W).max(b.r + p.z.abs() - HALF_D)
    })
}
/// How deep two blocks are in each other: along the direction in which they are the furthest apart. Another way than the engine has.
fn in_block(x: &Block, y: &Block) -> f32 {
    let d = y.at - x.at;
    let mut ways: Vec<V3> = x.axes.iter().chain(&y.axes).copied().collect();
    ways.extend(x.axes.iter().flat_map(|a| y.axes.map(|b| a.cross(b))).filter(|c| c.len2() > 1e-4).map(V3::unit));
    let wide = |b: &Block, n: V3| (0..3).map(|k| b.axes[k].dot(n).abs() * b.half[k]).sum::<f32>();
    let apart = ways.into_iter().map(|n| d.dot(n).abs() - wide(x, n) - wide(y, n)).fold(f32::MIN, f32::max);
    (x.r + y.r - apart).max(0.0)
}

struct End {
    /// Seconds until both lie still. None: not within ten.
    still: Option<f32>,
    tops: Vec<(usize, f32)>,
    hits: usize,
    deep: f32,
    deep_dice: f32,
    /// How they lie, as bits.
    bits: Vec<u32>,
}
fn play(k: u32) -> End {
    let mut w = table();
    let ids = throw(&mut w, k);
    let mut end = End { still: None, tops: vec![], hits: 0, deep: 0.0, deep_dice: 0.0, bits: vec![] };
    let (rate, mut calm) = (60 * PARTS, 0);
    for n in 0..rate * 10 {
        w.frame();
        end.hits += w.knocks.len();
        let now = blocks(&w, &ids);
        end.deep = now.iter().map(in_table).fold(end.deep, f32::max);
        end.deep_dice = end.deep_dice.max(in_block(&now[0], &now[1]));
        let quiet = ids.iter().all(|&i| w.speed(i).0.len() < 1.0 && w.speed(i).1.len() < 0.6);
        calm = if quiet { calm + 1 } else { 0 };
        if calm > rate / 4 {
            end.still = Some((n + 1) as f32 / rate as f32 - 0.25);
            break;
        }
    }
    for &i in &ids {
        let (p, q) = w.pose(i);
        end.tops.push(top(q));
        end.bits.extend([p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(f32::to_bits));
    }
    end
}

/// A die never gets energy out of nothing.
pub fn energy(j: &mut Judge) {
    let mut most = 0.0f32;
    for k in 0..300 {
        let mut w = table();
        let i = throw(&mut w, k)[0];
        w.remove(1);
        let now = |w: &World| {
            let ((at, _), (v, s)) = (w.pose(i), w.speed(i));
            0.5 * v.len2() + 0.5 * s.len2() * die().inertia().x / die().mass + G * at.y
        };
        let mut was = now(&w);
        for _ in 0..480 {
            w.frame();
            let e = now(&w);
            most = most.max((e - was) / was);
            was = e;
        }
    }
    j.say(most < 0.01, format!("energy  the most that came out of nothing in a picture: {:.3}%", most * 100.0));
}
/// Thousands of throws: they end, they lie flat, all sides come as often, and nothing gets in anything.
pub fn throws(j: &mut Judge) {
    const MANY: u32 = 3000;
    let ends: Vec<End> = (0..MANY).map(|k| play(k + 1000)).collect();
    let part = |mut v: Vec<f32>, p: f32| {
        v.sort_by(f32::total_cmp);
        v[((v.len() - 1) as f32 * p) as usize]
    };
    let stills: Vec<f32> = ends.iter().filter_map(|e| e.still).collect();
    let never = MANY as usize - stills.len();
    let hits = ends.iter().map(|e| e.hits).sum::<usize>() as f32 / MANY as f32;
    j.say(never == 0, format!("throws  {MANY}: still after {:.2} s (half of them), {:.2} (nearly all), never {never}. {hits:.0} hits", part(stills.clone(), 0.5), part(stills, 0.98)));
    let leans = ends.iter().filter(|e| e.tops.iter().any(|t| t.1 < 0.9995)).count();
    j.say(leans < 15, format!("throws  leaning on something: {leans}"));
    let mut sides = [0u32; 6];
    ends.iter().flat_map(|e| &e.tops).for_each(|t| sides[t.0] += 1);
    let one = MANY as f32 / 3.0;
    let odd = sides.iter().map(|&s| (s as f32 - one) * (s as f32 - one) / one).sum::<f32>();
    // Below 15.1 in 99 of 100 fair dice.
    j.say(odd < 15.1, format!("throws  sides {sides:?}: {odd:.1}, fair is below 15.1"));
    let (deep, dice) = (ends.iter().map(|e| e.deep * 10.0).collect::<Vec<_>>(), ends.iter().map(|e| e.deep_dice * 10.0).collect::<Vec<_>>());
    let (d, i) = (part(deep.clone(), 1.0), part(dice.clone(), 1.0));
    j.say(d < 1.6 && part(deep.clone(), 0.98) < 0.6, format!("throws  deep in the table: {:.2} mm in half of them, {:.2} in nearly all, {d:.2} the worst", part(deep.clone(), 0.5), part(deep, 0.98)));
    j.say(i < 7.0 && part(dice.clone(), 0.98) < 2.0, format!("throws  deep in each other: {:.2} mm in half of them, {:.2} in nearly all, {i:.2} the worst", part(dice.clone(), 0.5), part(dice, 0.98)));
}
/// What the owner played and called good. A change that is meant to feel different gets a new number here, after they played it.
pub fn grey(j: &mut Judge) {
    const GREY: u32 = 0x5611_fb6e;
    let mark = (0..200).flat_map(|k| play(k).bits).fold(0u32, |m, b| m.wrapping_mul(31).wrapping_add(b));
    j.say(mark == GREY, format!("grey    200 throws end as {mark:08x}, on the day it was called good {GREY:08x}"));
}
