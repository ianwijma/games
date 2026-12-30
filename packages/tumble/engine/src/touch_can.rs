//! Where does a can touch something? A can is a core, a cylinder with sharp edges, and `r` around it everywhere: so its rim is
//! round. It really is round: it rolls on its side and spins on its rim without a corner to jump over.
//!
//! As in `touch.rs`: what is given are places of one thing and the nearest place of the other. Each is true by itself, and
//! together they are the whole spot on which one lies on the other. `check touches` holds it against another method.
use crate::math::*;
use crate::things::*;
use crate::touch::{to_block, Spot, EDGES};

/// Tilted less than this from flat, the lowest place of a rim could be anywhere: four fixed ones carry it then.
const LEVEL: f32 = 0.004;

/// Which way to the core of a can, and how far. Inside it the nearest side counts, and then `far` is below 0.
fn to_can(p: V3, c: &Can) -> (V3, f32) {
    let d = p - c.at;
    let y = d.dot(c.axis);
    let out = d - c.axis * y;
    let far_out = out.len();
    let u = if far_out > 1e-6 { out * (1.0 / far_out) } else { c.side };
    let (dy, dx) = (y.clamp(-c.half, c.half) - y, far_out.min(c.wide) - far_out);
    let far = (dy * dy + dx * dx).sqrt();
    if far > 1e-5 {
        return ((c.axis * dy + u * dx) * (1.0 / far), far);
    }
    let (cap, side) = (c.half - y.abs(), c.wide - far_out);
    if cap < side {
        (c.axis * if y < 0.0 { 1.0 } else { -1.0 }, -cap)
    } else {
        (-u, -side)
    }
}

/// The place on a rim that is the nearest to something else. `to` says which way that is, and how far.
fn rim(c: &Can, end: f32, towards: V3, to: impl Fn(V3) -> (V3, f32)) -> V3 {
    let middle = c.middle(end);
    let flat = |v: V3| v - c.axis * v.dot(c.axis);
    let u0 = flat(towards - middle).unit();
    let u0 = if u0.len2() > 0.5 { u0 } else { c.side };
    let place = |u: V3| middle + u * c.wide;
    // On a flat side the nearest place is where that side looks: then it is found at once.
    let look = |u: V3| flat(to(place(u)).0);
    let n0 = look(u0);
    if n0.len2() < 1e-6 {
        return place(u0);
    }
    let u1 = n0.unit();
    let n1 = look(u1);
    if n1.len2() > 1e-6 && n1.unit().dot(u1) > 0.999_999 {
        return place(u1);
    }
    // Else by halving the piece of the rim that it has to be on. The way to the other thing says which half.
    let around = c.axis.cross(u0);
    let (mut lo, mut mid, mut hi) = (-around, u0, around);
    for _ in 0..13 {
        if look(mid).dot(c.axis.cross(mid)) > 0.0 {
            lo = mid;
        } else {
            hi = mid;
        }
        mid = (lo + hi).unit();
    }
    place(mid)
}
fn from_can(p: V3, c: &Can, (n, far): (V3, f32), other: f32, which: u8) -> Spot {
    let gap = far - c.r - other;
    Spot { n, at: p + n * (c.r + gap * 0.5), gap, which }
}

/// A can against a ball. `n` goes from the can to the ball.
pub fn can_ball(c: &Can, x: &Ball, margin: f32, mut out: impl FnMut(Spot)) {
    let (n, far) = to_can(x.at, c);
    let gap = far - x.r - c.r;
    if gap <= margin {
        out(Spot { n: -n, at: x.at + n * (x.r + gap * 0.5), gap, which: 0 });
    }
}

/// The place on a line that is the nearest to a can, when that is not at one of its ends. How far it is goes down and then up
/// again along the line, so halving finds it.
fn between(a: V3, b: V3, c: &Can) -> Option<V3> {
    let d = b - a;
    let slope = |t: f32| {
        let (n, far) = to_can(a + d * t, c);
        if far > 0.0 {
            -n.dot(d)
        } else {
            0.0
        }
    };
    if slope(0.001) >= 0.0 || slope(0.999) <= 0.0 {
        return None;
    }
    let (mut lo, mut hi) = (0.001, 0.999);
    for _ in 0..16 {
        let mid = (lo + hi) * 0.5;
        let s = slope(mid);
        if s == 0.0 {
            return Some(a + d * mid);
        }
        if s < 0.0 {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    Some(a + d * ((lo + hi) * 0.5))
}

/// A can against a block, also one that stands still. `n` goes from the can to the block.
pub fn can_block(c: &Can, b: &Block, margin: f32, mut out: impl FnMut(Spot)) {
    let most = margin + c.r + b.r;
    // How far the middle is says a lot: most blocks are nowhere near.
    let (_, middle) = to_block(c.at, b);
    if middle > c.core() + most {
        return;
    }
    // Its two rims: four places that turn with it, and the nearest one.
    for (k, end) in [-1.0f32, 1.0].into_iter().enumerate() {
        let m = c.middle(end);
        if to_block(m, b).1 > c.wide + most {
            continue;
        }
        let other = c.axis.cross(c.side);
        for (j, u) in [c.side, other, -c.side, -other].into_iter().enumerate() {
            let p = m + u * c.wide;
            let to = to_block(p, b);
            if to.1 <= most {
                out(from_can(p, c, to, b.r, (k * 5 + j) as u8));
            }
        }
        let (n, _) = to_block(m, b);
        if (n - c.axis * n.dot(c.axis)).len() > LEVEL {
            let p = rim(c, end, m + n, |p| to_block(p, b));
            let to = to_block(p, b);
            if to.1 <= most {
                out(from_can(p, c, to, b.r, (k * 5 + 4) as u8));
            }
        }
    }
    // The corners of the block, and its edges.
    let corners: [V3; 8] = std::array::from_fn(|n| b.corner(n));
    let mut far = [0.0f32; 8];
    let mut give = |p: V3, which: u8| {
        let (n, far) = to_can(p, c);
        let gap = far - c.r - b.r;
        if gap <= margin {
            out(Spot { n: -n, at: p + n * (b.r + gap * 0.5), gap, which });
        }
        far
    };
    for (k, &p) in corners.iter().enumerate() {
        far[k] = give(p, 10 + k as u8);
    }
    for (k, &(i, j)) in EDGES.iter().enumerate() {
        let (p, q) = (corners[i], corners[j]);
        let long = (q - p).len();
        if long < 1e-3 || (far[i] + far[j] - long) * 0.5 > most {
            continue;
        }
        let d = (q - p) * (1.0 / long);
        let which = 18 + 2 * k as u8;
        // Along a lid: it touches from where it comes over the lid to where it leaves it.
        if d.dot(c.axis).abs() < 0.1 {
            let from = p - c.at;
            let (o, e) = (from - c.axis * from.dot(c.axis), d - c.axis * d.dot(c.axis));
            let (a, h, l) = (e.len2(), o.dot(e), o.len2() - c.wide * c.wide);
            let under = h * h - a * l;
            let y = from.dot(c.axis).abs();
            if under > 0.0 && y > c.half - 0.5 * c.r {
                let root = under.sqrt();
                for (m, t) in [(-h - root) / a, (-h + root) / a].into_iter().enumerate() {
                    if t > 1e-3 * long && t < 0.999 * long {
                        give(p + d * t, which + m as u8);
                    }
                }
                continue;
            }
        }
        if let Some(near) = between(p, q, c) {
            give(near, which);
        }
    }
}

/// Two cans. `n` goes from the first to the second.
pub fn cans(x: &Can, y: &Can, margin: f32, mut out: impl FnMut(Spot)) {
    let most = margin + x.r + y.r;
    let d = y.at - x.at;
    let far = x.core() + y.core() + most;
    if d.len2() > far * far {
        return;
    }
    let along = x.axis.dot(y.axis);
    if along.abs() > 0.995 {
        // One stands on the other, or they stand side by side. Which of the two: what is the furthest apart.
        let up = d.dot(x.axis);
        let aside = d - x.axis * up;
        let off = aside.len();
        let (high, wide) = (up.abs() - x.half - y.half, off - x.wide - y.wide);
        // Beside each other they share nothing: then it is rim on rim, below.
        if high >= wide && wide < -0.02 {
            if high <= most + 0.7 {
                stacked(x, y, up, aside, off, margin, out);
            }
            return;
        }
    }
    // Over each other as a cross.
    let r = x.at - y.at;
    let den = 1.0 - along * along;
    if den > 1e-3 {
        let (c, f) = (x.axis.dot(r), y.axis.dot(r));
        let (s, t) = ((along * f - c) / den, (f - along * c) / den);
        if s.abs() < x.half && t.abs() < y.half {
            let (p, q) = (x.at + x.axis * s, y.at + y.axis * t);
            let l = (q - p).len();
            let gap = l - x.wide - x.r - y.wide - y.r;
            if gap <= margin && l > 1e-3 {
                let n = (q - p) * (1.0 / l);
                out(Spot { n, at: p + n * (x.wide + x.r + gap * 0.5), gap, which: 0 });
            }
        }
    }
    // Each rim, where it is the nearest to the other can.
    for (k, end) in [-1.0f32, 1.0].into_iter().enumerate() {
        let m = x.middle(end);
        let (n, far) = to_can(m, y);
        if far <= x.wide + most {
            let p = rim(x, end, m + n, |p| to_can(p, y));
            let to = to_can(p, y);
            if to.1 <= most {
                out(from_can(p, x, to, y.r, 1 + k as u8));
            }
        }
    }
    for (k, end) in [-1.0f32, 1.0].into_iter().enumerate() {
        let m = y.middle(end);
        let (n, far) = to_can(m, x);
        if far <= y.wide + most {
            let p = rim(y, end, m + n, |p| to_can(p, x));
            let to = to_can(p, x);
            if to.1 <= most {
                let one = from_can(p, y, to, x.r, 3 + k as u8);
                out(Spot { n: -one.n, ..one });
            }
        }
    }
}
/// Lid on lid, nearly level. What they share is the piece where two circles lie over each other: its two corners, and the
/// furthest place of each.
fn stacked(x: &Can, y: &Can, up: f32, aside: V3, off: f32, margin: f32, mut out: impl FnMut(Spot)) {
    let nx = if up < 0.0 { -x.axis } else { x.axis };
    let ny = if y.axis.dot(nx) < 0.0 { -y.axis } else { y.axis };
    let n = (nx + ny).unit();
    let (lid, foot) = (x.at + nx * x.half, y.at - ny * y.half);
    // Right above each other `aside` is only noise.
    let e = if off > 0.05 { aside * (1.0 / off) } else { x.side };
    let f = nx.cross(e);
    let mut give = |p: V3, which: u8| {
        let (a, b) = (p + n * ((lid - p).dot(nx) / n.dot(nx)), p + n * ((foot - p).dot(ny) / n.dot(ny)));
        let gap = (b - a).dot(n) - x.r - y.r;
        if gap <= margin {
            out(Spot { n, at: a + n * (x.r + gap * 0.5), gap, which });
        }
    };
    if off <= (x.wide - y.wide).abs().max(0.05) {
        // One lies wholly on the other.
        let (m, w) = if x.wide < y.wide { (lid, x.wide) } else { (foot, y.wide) };
        for (k, u) in [e, f, -e, -f].into_iter().enumerate() {
            give(m + u * w, 5 + k as u8);
        }
        return;
    }
    let s = (off * off + x.wide * x.wide - y.wide * y.wide) / (2.0 * off);
    let t = (x.wide * x.wide - s * s).max(0.0).sqrt();
    let over = |c: V3| c - nx * (c - lid).dot(nx);
    for (k, p) in [lid + e * x.wide, lid + e * s + f * t, over(foot) - e * y.wide, lid + e * s - f * t].into_iter().enumerate() {
        give(p, 5 + k as u8);
    }
}

/// How far along `way` (a unit vector) a straight line first hits a can. Its rim counts as sharp.
pub fn line_can(from: V3, way: V3, c: &Can) -> Option<f32> {
    let (w, h) = (c.wide + c.r, c.half + c.r);
    let d = from - c.at;
    let (y, dy) = (d.dot(c.axis), way.dot(c.axis));
    let (o, e) = (d - c.axis * y, way - c.axis * dy);
    let (a, b, l) = (e.len2(), o.dot(e), o.len2() - w * w);
    let under = b * b - a * l;
    let side = (a > 1e-9 && under >= 0.0).then(|| (-b - under.sqrt()) / a).filter(|t| (y + dy * t).abs() <= h);
    let lid = (dy.abs() > 1e-9).then(|| (if dy > 0.0 { -h } else { h } - y) / dy).filter(|&t| (o + e * t).len2() <= w * w);
    [side, lid].into_iter().flatten().filter(|&t| t >= 0.0).reduce(f32::min)
}
