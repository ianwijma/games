//! A box with straight sides: a prize that is too thick to be a flat thing with round edges, such as a
//! small crate. Chips and cards never come here.
//!
//! First the exact answer: how far are the two apart, and which way (`nearest`)? The side of the box that
//! looks that way is a flat thing like any other, so `flats` finds the points that carry. When it does not
//! find what `nearest` saw, that one point is the contact: nothing is missed.

use super::*;

/// `flats` may be this much off (cm): nothing found so high, and nothing so deep.
const HIGHER: f32 = 0.03;
const DEEPER: f32 = 0.1;

impl Plate {
    #[inline(always)]
    pub fn solid(&self) -> bool {
        matches!(self.shape, Shape::Rect(..)) && self.h > self.e + 1e-4
    }
    /// The closest point of what is left without the round edges.
    fn core(&self, p: V3) -> V3 {
        let k = self.h - self.e;
        let (x, z) = self.local(p);
        let y = (p - self.c).dot(self.n).clamp(-k, k);
        let (x, z) = match self.shape {
            Shape::Disc(r) => {
                let s = r / (x * x + z * z).sqrt().max(r);
                (x * s, z * s)
            }
            Shape::Rect(hx, hz) => (x.clamp(-hx, hx), z.clamp(-hz, hz)),
        };
        self.at(x, z) + self.n * y
    }
    /// The same box, with the side that looks along `w` as its flat side. Others stay as they are.
    fn laid(&self, w: V3) -> Plate {
        let Shape::Rect(hx, hz) = self.shape else { return *self };
        if !self.solid() {
            return *self;
        }
        let k = self.h - self.e;
        let (x, y, z) = (self.ax.dot(w).abs(), self.n.dot(w).abs(), self.az.dot(w).abs());
        if y >= x && y >= z {
            *self
        } else if x >= z {
            Plate { ax: self.n, n: self.ax, shape: Shape::Rect(k, hz), h: hx + self.e, ..*self }
        } else {
            Plate { az: self.n, n: self.az, shape: Shape::Rect(hx, k), h: hz + self.e, ..*self }
        }
    }
    /// Only that side, with its round edges. It has an outside, as a part of the machine has.
    fn side(&self, w: V3) -> Plate {
        let b = self.laid(w);
        let n = if b.n.dot(w) >= 0.0 { b.n } else { -b.n };
        Plate { c: b.c + n * (b.h - b.e), n, h: b.e, fixed_face: true, ..b }
    }
}

/// The directions of the straight edges.
fn edges(p: &Plate) -> ([V3; 3], usize) {
    match p.shape {
        Shape::Disc(_) => ([V3::ZERO; 3], 0),
        Shape::Rect(..) => ([p.ax, p.az, p.n], if p.solid() { 3 } else { 2 }),
    }
}

/// From b to a: the direction in which they are the furthest apart, how far, and the middle between them.
fn nearest(a: &Plate, b: &Plate) -> (V3, f32, V3) {
    let d = a.c - b.c;
    let gap = |w: V3| d.dot(w) - a.reach(w) - b.reach(w);
    // Without their round edges they are apart, except after a very hard hit. Then going to and fro
    // between the two ends at their closest points.
    let mut pa = a.core(b.core(a.c));
    let mut pb = b.core(pa);
    for _ in 0..40 {
        let q = a.core(pb);
        let step = (q - pa).len2();
        pa = q;
        pb = b.core(pa);
        if step < 1e-9 {
            break;
        }
    }
    let far = (pa - pb).len();
    let middle = |w: V3| (pa + pb + w * (b.e - a.e)) * 0.5;
    let mut best = (b.n, f32::MIN);
    if far > 1e-3 {
        let mut w = (pa - pb) * (1.0 / far);
        // Beside a part of the machine, and lower than its side: that part goes on down there.
        if b.fixed_face && w.dot(b.n) < 0.0 {
            w = (w - b.n * w.dot(b.n)).norm_or(b.n);
        }
        best = (w, gap(w));
        if best.1 > far - a.e - b.e - 0.002 {
            return (w, best.1, middle(w));
        }
    }
    // In each other, or not there yet: the sides, and every edge of one along every edge of the other.
    let mut look = |w: V3| {
        let up = if b.fixed_face { w.dot(b.n) } else { 0.0 };
        let same = if up.abs() > 1e-3 { up > 0.0 } else { d.dot(w) >= 0.0 };
        let w = if same { w } else { -w };
        let g = gap(w);
        if g > best.1 + 0.002 {
            best = (w, g);
        }
    };
    look(b.n);
    look(a.n);
    let ((ea, na), (eb, nb)) = (edges(a), edges(b));
    for w in ea[..na].iter().chain(&eb[..nb]) {
        look(*w);
    }
    for x in &ea[..na] {
        for y in &eb[..nb] {
            let w = x.cross(*y);
            let l = w.len();
            if l > 0.05 {
                look(w * (1.0 / l));
            }
        }
    }
    // The side of a chip is round: straight to the closest place.
    for (disc, other) in [(a, b), (b, a)] {
        if let Shape::Disc(_) = disc.shape {
            let to = other.core(disc.c) - disc.c;
            let flat = to - disc.n * to.dot(disc.n);
            if flat.len2() > 1e-4 {
                look(flat.norm_or(disc.n));
            }
        }
    }
    (best.0, best.1, middle(best.0))
}

/// Contact when at least one of them is a box. The direction points from `b` to `a`.
pub fn collide(a: &Plate, b: &Plate, margin: f32, f: &mut Found) {
    f.count = 0;
    let (w, sep, p) = nearest(a, b);
    if sep >= margin {
        return;
    }
    if !a.solid() {
        flats(a, &b.side(w), margin, f);
    } else if b.fixed_face {
        flats(&a.laid(w), b, margin, f);
    } else {
        // Which side carries: the one that looks straight at the other.
        let (sa, sb) = (a.side(-w), b.side(w));
        if !b.solid() || -w.dot(sa.n) > w.dot(sb.n) + 0.001 {
            flats(&b.laid(w), &sa, margin, f);
            f.n = -f.n;
        } else {
            flats(&a.laid(w), &sb, margin, f);
        }
    }
    let off = f.lowest() - sep;
    if f.count == 0 || f.n.dot(w) < 0.9 || !(-DEEPER..=HIGHER).contains(&off) {
        f.count = 0;
        f.n = w;
        f.add(p, sep);
    }
}
