//! How far things are in each other, worked out another way than the engine does it, and with twice the digits. It never helps
//! the engine: it only checks.
use crate::machine::*;
use crate::math::*;
use crate::rig::*;

type P = [f64; 3];
fn p(v: V3) -> P {
    [v.x as f64, v.y as f64, v.z as f64]
}
fn sub(a: P, b: P) -> P {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: P, b: P) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn on(a: P, d: P, t: f64) -> P {
    [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]
}
/// From a point to a line with an end.
fn point_line(q: P, a: P, b: P) -> f64 {
    let d = sub(b, a);
    let l = dot(d, d);
    let t = if l < 1e-12 { 0.0 } else { (dot(sub(q, a), d) / l).clamp(0.0, 1.0) };
    let e = sub(q, on(a, d, t));
    dot(e, e).sqrt()
}
/// Between two lines with an end: the four ends, and the place in the middle if there is one.
fn line_line(a: P, b: P, c: P, d: P) -> f64 {
    let mut best = point_line(a, c, d).min(point_line(b, c, d)).min(point_line(c, a, b)).min(point_line(d, a, b));
    let (u, v, r) = (sub(b, a), sub(d, c), sub(a, c));
    let (uu, vv, uv) = (dot(u, u), dot(v, v), dot(u, v));
    let det = uu * vv - uv * uv;
    if det > 1e-9 * uu * vv && det > 0.0 {
        let (ur, vr) = (dot(u, r), dot(v, r));
        let (s, t) = ((uv * vr - vv * ur) / det, (uu * vr - uv * ur) / det);
        if (0.0..=1.0).contains(&s) && (0.0..=1.0).contains(&t) {
            let e = sub(on(a, u, s), on(c, v, t));
            best = best.min(dot(e, e).sqrt());
        }
    }
    best
}
fn world(parts: &[Part], at: (V3, Quat)) -> Vec<Part> {
    parts.iter().map(|x| Part { a: at.0 + at.1.turn(x.a), b: at.0 + at.1.turn(x.b), r: x.r }).collect()
}
fn deepest(x: &[Part], y: &[Part]) -> f64 {
    let mut most = f64::MIN;
    for a in x {
        for b in y {
            most = most.max((a.r + b.r) as f64 - line_line(p(a.a), p(a.b), p(b.a), p(b.b)));
        }
    }
    most
}

/// The deepest of each, in centimetre.
#[derive(Clone, Copy, Debug, Default)]
pub struct Overlap {
    pub toys: f64,
    pub walls: f64,
    pub claw: f64,
}
impl Overlap {
    pub fn worst(&self) -> f64 {
        self.toys.max(self.walls).max(self.claw)
    }
    pub fn or(self, o: Overlap) -> Overlap {
        Overlap { toys: self.toys.max(o.toys), walls: self.walls.max(o.walls), claw: self.claw.max(o.claw) }
    }
}

pub fn overlap(m: &Machine) -> Overlap {
    let mut o = Overlap::default();
    let all: Vec<Vec<Part>> = m
        .items
        .iter()
        .enumerate()
        .map(|(i, it)| if it.at == Where::Gone { vec![] } else { world(&m.toys[it.kind as usize].parts, m.world.pose(i)) })
        .collect();
    let mut hand = world(&hub(), m.world.claw_pose(0));
    for k in 0..FINGERS {
        hand.extend(world(&finger(k), m.world.claw_pose(1 + k)));
    }
    let blocks = walls();
    for (i, x) in all.iter().enumerate() {
        for (j, y) in all[..i].iter().enumerate() {
            // No toy sticks out further than 14 cm.
            if (m.world.pose(i).0 - m.world.pose(j).0).len() > 28.0 {
                continue;
            }
            o.toys = o.toys.max(deepest(x, y));
        }
        o.claw = o.claw.max(deepest(x, &hand));
        for w in &blocks {
            for part in x {
                let r = v3(part.r, part.r, part.r);
                let (lo, hi) = (part.a.min(part.b) - r, part.a.max(part.b) + r);
                let gap = hi.min(w.to) - lo.max(w.from);
                if gap.x < 0.0 || gap.y < 0.0 || gap.z < 0.0 {
                    continue;
                }
                // Forty points along it: less than 2 mm from one to the next.
                for n in 0..=if part.is_ball() { 0 } else { 40 } {
                    let q = part.a + (part.b - part.a) * (n as f32 / 40.0);
                    let far = (q - q.max(w.from).min(w.to)).len();
                    let deep = if far > 1e-6 {
                        part.r - far
                    } else {
                        let side = [q.x - w.from.x, w.to.x - q.x, q.y - w.from.y, w.to.y - q.y, q.z - w.from.z, w.to.z - q.z];
                        part.r + side.into_iter().fold(f32::MAX, f32::min)
                    };
                    o.walls = o.walls.max(deep as f64);
                }
            }
        }
    }
    o
}
