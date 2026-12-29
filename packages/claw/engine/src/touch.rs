//! Where do two round things touch? Everything that moves is balls and rods, so this is exact and has no corners to jump over.
use crate::math::*;
use crate::rig::*;

/// A place where two things touch or almost touch.
#[derive(Clone, Copy, Debug)]
pub struct Spot {
    /// From the first to the second.
    pub n: V3,
    /// In the middle between both skins.
    pub at: V3,
    /// Below 0 they are in each other.
    pub gap: f32,
    pub which: u8,
}

fn clamp01(t: f32) -> f32 {
    t.clamp(0.0, 1.0)
}
/// The nearest places on two lines with an end, as a part of each.
fn nearest(p: V3, d: V3, q: V3, e: V3) -> (f32, f32) {
    let (a, b, r) = (d.len2(), e.len2(), p - q);
    let f = e.dot(r);
    if a < 1e-9 && b < 1e-9 {
        return (0.0, 0.0);
    }
    if a < 1e-9 {
        return (0.0, clamp01(f / b));
    }
    let c = d.dot(r);
    if b < 1e-9 {
        return (clamp01(-c / a), 0.0);
    }
    let de = d.dot(e);
    let den = a * b - de * de;
    let mut s = if den > 1e-6 * a * b { clamp01((de * f - c * b) / den) } else { 0.5 };
    let mut t = (de * s + f) / b;
    if t < 0.0 {
        t = 0.0;
        s = clamp01(-c / a);
    } else if t > 1.0 {
        t = 1.0;
        s = clamp01((de - c) / a);
    }
    (s, t)
}
fn spot(p: V3, rp: f32, q: V3, rq: f32, which: u8) -> Spot {
    let d = q - p;
    let l = d.len();
    let n = if l > 1e-5 { d * (1.0 / l) } else { V3::UP };
    let gap = l - rp - rq;
    Spot { n, at: p + n * (rp + gap * 0.5), gap, which }
}
/// Two parts, in the world. Rods that lie along each other touch at both ends of what they share.
pub fn parts(x: &Part, y: &Part, margin: f32, mut out: impl FnMut(Spot)) {
    let (d, e) = (x.b - x.a, y.b - y.a);
    let (s, t) = nearest(x.a, d, y.a, e);
    let first = spot(x.a + d * s, x.r, y.a + e * t, y.r, 0);
    if first.gap > margin {
        return;
    }
    let (a, b) = (d.len2(), e.len2());
    if a > 1e-6 && b > 1e-6 {
        let along = d.dot(e);
        // Less than about 8 degrees.
        if along * along > 0.98 * a * b {
            let (u, v) = (e.dot(x.a - y.a) / b, e.dot(x.b - y.a) / b);
            let (lo, hi) = (clamp01(u.min(v)), clamp01(u.max(v)));
            if (hi - lo) * b.sqrt() > 0.3 {
                for (k, t) in [lo, hi].into_iter().enumerate() {
                    let q = y.a + e * t;
                    let s = clamp01(d.dot(q - x.a) / a);
                    let one = spot(x.a + d * s, x.r, q, y.r, 1 + k as u8);
                    if one.gap <= margin {
                        out(one);
                    }
                }
                return;
            }
        }
    }
    out(first);
}

/// The nearest place of a straight block, and how far. Inside it the nearest side counts.
fn on_block(p: V3, lo: V3, hi: V3) -> (V3, f32) {
    let q = p.max(lo).min(hi);
    let d = q - p;
    let l = d.len();
    if l > 1e-5 {
        return (d * (1.0 / l), l);
    }
    let sides = [
        (p.x - lo.x, v3(1.0, 0.0, 0.0)),
        (hi.x - p.x, v3(-1.0, 0.0, 0.0)),
        (p.y - lo.y, v3(0.0, 1.0, 0.0)),
        (hi.y - p.y, v3(0.0, -1.0, 0.0)),
        (p.z - lo.z, v3(0.0, 0.0, 1.0)),
        (hi.z - p.z, v3(0.0, 0.0, -1.0)),
    ];
    let (deep, n) = sides.into_iter().fold((f32::MAX, V3::UP), |a, b| if b.0 < a.0 { b } else { a });
    (n, -deep)
}
/// A part against a block that stands still. `n` goes into the block.
pub fn block(x: &Part, w: &Wall, margin: f32, mut out: impl FnMut(Spot)) {
    let mut one = |p: V3, which: u8| {
        let (n, far) = on_block(p, w.from, w.to);
        let gap = far - x.r;
        if gap <= margin {
            out(Spot { n, at: p + n * (x.r + gap * 0.5), gap, which });
        }
        far
    };
    let first = one(x.a, 0);
    let d = x.b - x.a;
    if d.len2() < 1e-6 {
        return;
    }
    let last = one(x.b, 1);
    // An edge between the two ends. How far it is goes down and then up again along the rod, so halving finds the place.
    let slope = |t: f32| {
        let p = x.a + d * t;
        (p - p.max(w.from).min(w.to)).dot(d)
    };
    if slope(0.02) >= 0.0 || slope(0.98) <= 0.0 {
        return;
    }
    let (mut lo, mut hi) = (0.02, 0.98);
    for _ in 0..14 {
        let mid = (lo + hi) * 0.5;
        if slope(mid) < 0.0 {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    let p = x.a + d * ((lo + hi) * 0.5);
    let (_, far) = on_block(p, w.from, w.to);
    if far > 0.0 && far < first.min(last) - 0.02 {
        one(p, 2);
    }
}
