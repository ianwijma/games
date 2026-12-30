//! Where do two things touch? All of it is exact, and has no corners to jump over.
//!
//! The nearest places of two blocks are always a corner and a side, or two edges that cross. So those are looked at, all of
//! them: each one is true by itself, and together they are the whole spot on which one lies on the other. As in
//! `packages/claw`, where it comes from.
use crate::math::*;
use crate::things::*;

/// A place where two things touch or almost touch.
#[derive(Clone, Copy, Debug)]
pub struct Spot {
    /// From the first to the second.
    pub n: V3,
    /// In the middle between both skins.
    pub at: V3,
    /// Below 0 they are in each other.
    pub gap: f32,
    /// Which place it is: the same number for the same place, the next time.
    pub which: u8,
}

fn spot(p: V3, rp: f32, q: V3, rq: f32, which: u8) -> Spot {
    let d = q - p;
    let l = d.len();
    let n = if l > 1e-5 { d * (1.0 / l) } else { V3::UP };
    let gap = l - rp - rq;
    Spot { n, at: p + n * (rp + gap * 0.5), gap, which }
}
pub fn balls(x: &Ball, y: &Ball, margin: f32, mut out: impl FnMut(Spot)) {
    let one = spot(x.at, x.r, y.at, y.r, 0);
    if one.gap <= margin {
        out(one);
    }
}

/// The two corners of every edge of a block.
pub(crate) const EDGES: [(usize, usize); 12] = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)];

/// Which way to the core of a block, and how far. Inside it the nearest side counts.
pub(crate) fn to_block(p: V3, b: &Block) -> (V3, f32) {
    let d = p - b.at;
    let l = b.axes.map(|a| d.dot(a));
    let mut n = V3::ZERO;
    for k in 0..3 {
        n += b.axes[k] * (l[k].clamp(-b.half[k], b.half[k]) - l[k]);
    }
    let far = n.len();
    if far > 1e-5 {
        return (n * (1.0 / far), far);
    }
    let k = (1..3).fold(0, |k, i| if b.half[i] - l[i].abs() < b.half[k] - l[k].abs() { i } else { k });
    (b.axes[k] * if l[k] < 0.0 { 1.0 } else { -1.0 }, l[k].abs() - b.half[k])
}
/// A ball against a block. `n` goes into the block.
pub fn ball_block(x: &Ball, b: &Block, margin: f32, mut out: impl FnMut(Spot)) {
    let (n, far) = to_block(x.at, b);
    let gap = far - x.r - b.r;
    if gap <= margin {
        out(Spot { n, at: x.at + n * (x.r + gap * 0.5), gap, which: 0 });
    }
}
/// How far along `way` (a unit vector) a straight line first hits a ball.
pub fn line_ball(from: V3, way: V3, x: &Ball) -> Option<f32> {
    let d = from - x.at;
    let (b, l) = (d.dot(way), d.len2() - x.r * x.r);
    let under = b * b - l;
    (under >= 0.0).then(|| -b - under.max(0.0).sqrt()).filter(|&t| t >= 0.0)
}
/// The same for a block. Its edges count as sharp.
pub fn line_block(from: V3, way: V3, x: &Block) -> Option<f32> {
    let d = from - x.at;
    let (mut near, mut far) = (0.0f32, f32::MAX);
    for k in 0..3 {
        let (p, v, h) = (d.dot(x.axes[k]), way.dot(x.axes[k]), x.half[k] + x.r);
        if v.abs() < 1e-9 {
            if p.abs() > h {
                return None;
            }
            continue;
        }
        let (a, b) = ((-h - p) / v, (h - p) / v);
        near = near.max(a.min(b));
        far = far.min(a.max(b));
    }
    (near <= far).then_some(near)
}
/// Two edges that cross: the nearest places are not at an end of either.
fn cross(p: (V3, V3, f32), q: (V3, V3, f32), margin: f32, which: u8) -> Option<Spot> {
    let (d, e) = (p.1 - p.0, q.1 - q.0);
    let (a, b, de) = (d.len2(), e.len2(), d.dot(e));
    let r = p.0 - q.0;
    let den = a * b - de * de;
    // Along each other their ends say it all.
    if den <= 1e-4 * a * b {
        return None;
    }
    let (c, f) = (d.dot(r), e.dot(r));
    let (s, t) = ((de * f - c * b) / den, (a * f - de * c) / den);
    if !(0.001..=0.999).contains(&s) || !(0.001..=0.999).contains(&t) {
        return None;
    }
    let one = spot(p.0 + d * s, p.2, q.0 + e * t, q.2, which);
    (one.gap <= margin).then_some(one)
}
/// Two blocks. `n` goes from the first to the second.
pub fn blocks(x: &Block, y: &Block, margin: f32, mut out: impl FnMut(Spot)) {
    let most = margin + x.r + y.r;
    let (cx, cy): ([V3; 8], [V3; 8]) = (std::array::from_fn(|n| x.corner(n)), std::array::from_fn(|n| y.corner(n)));
    let (mut fx, mut fy) = ([0.0f32; 8], [0.0f32; 8]);
    for (k, &p) in cx.iter().enumerate() {
        let (n, far) = to_block(p, y);
        fx[k] = far;
        let gap = far - x.r - y.r;
        if gap <= margin {
            out(Spot { n, at: p + n * (x.r + gap * 0.5), gap, which: k as u8 });
        }
    }
    for (k, &p) in cy.iter().enumerate() {
        let (n, far) = to_block(p, x);
        fy[k] = far;
        let gap = far - x.r - y.r;
        if gap <= margin {
            out(Spot { n: -n, at: p + n * (y.r + gap * 0.5), gap, which: 8 + k as u8 });
        }
    }
    // Most edges are nowhere near the other block.
    let close = |far: &[f32; 8], c: &[V3; 8], (i, j): (usize, usize)| (far[i] + far[j] - (c[j] - c[i]).len()) * 0.5 <= most;
    let near: [bool; 12] = std::array::from_fn(|k| close(&fy, &cy, EDGES[k]));
    for (k, &(i, j)) in EDGES.iter().enumerate() {
        if !close(&fx, &cx, (i, j)) {
            continue;
        }
        for (l, &(m, n)) in EDGES.iter().enumerate() {
            if !near[l] {
                continue;
            }
            if let Some(one) = cross((cx[i], cx[j], x.r), (cy[m], cy[n], y.r), margin, (16 + k * 12 + l) as u8) {
                out(one);
            }
        }
    }
}
