//! Where do two flat things touch? Chips are discs with a small bevel, cards are thin rectangles,
//! and the machine is made of straight boxes.
//!
//! The face of a chip is a real circle and its side is a real straight side, so chips in one
//! layer push each other sideways and do not climb.
//!
//! `check touch` holds this against the exact distance. Never change anything here without it.
//!
//! A prize that is thicker than a centimetre is a box with straight sides: see `solid.rs`.

mod solid;

use crate::math::*;

#[derive(Clone, Copy, Debug)]
pub enum Shape {
    /// Radius of the flat face (chip radius minus the bevel).
    Disc(f32),
    /// Half sizes of the flat face.
    Rect(f32, f32),
}

#[derive(Clone, Copy)]
pub struct Plate {
    pub c: V3,
    pub ax: V3,
    pub n: V3,
    pub az: V3,
    pub shape: Shape,
    /// Half the thickness.
    pub h: f32,
    /// The bevel.
    pub e: f32,
    /// One side of a box of the machine.
    pub fixed_face: bool,
}

#[derive(Clone, Copy, Default)]
pub struct Hit {
    pub p: V3,
    pub sep: f32,
}

pub struct Found {
    pub n: V3,
    pub hits: [Hit; 24],
    pub count: usize,
}

struct Points {
    p: [V3; 24],
    n: usize,
}
impl Points {
    #[inline(always)]
    fn new() -> Self {
        Points { p: [V3::ZERO; 24], n: 0 }
    }
    #[inline(always)]
    fn add(&mut self, p: V3) {
        if self.n < 24 {
            self.p[self.n] = p;
            self.n += 1;
        }
    }
}

impl Plate {
    #[inline(always)]
    fn local(&self, p: V3) -> (f32, f32) {
        let d = p - self.c;
        (d.dot(self.ax), d.dot(self.az))
    }
    #[inline(always)]
    fn at(&self, x: f32, z: f32) -> V3 {
        self.c + self.ax * x + self.az * z
    }
    #[inline(always)]
    fn holds(&self, p: V3) -> bool {
        let (x, z) = self.local(p);
        match self.shape {
            Shape::Disc(r) => x * x + z * z <= r * r + 1e-4,
            Shape::Rect(hx, hz) => x.abs() <= hx + 1e-4 && z.abs() <= hz + 1e-4,
        }
    }
    pub fn radius(&self) -> f32 {
        match self.shape {
            Shape::Disc(r) => r + self.e,
            Shape::Rect(hx, hz) => (hx * hx + hz * hz + (self.h - self.e) * (self.h - self.e)).sqrt() + self.e,
        }
    }
    /// How far the thing reaches along a direction.
    #[inline(always)]
    pub fn reach(&self, d: V3) -> f32 {
        let k = self.n.dot(d).abs();
        let flat = match self.shape {
            Shape::Disc(r) => r * (1.0 - k * k).max(0.0).sqrt(),
            Shape::Rect(hx, hz) => self.ax.dot(d).abs() * hx + self.az.dot(d).abs() * hz,
        };
        flat + (self.h - self.e) * k + self.e
    }
    /// The same, but of a rectangle only the part that is close to `other`: what the far end of a wall
    /// does is of no interest to a chip.
    #[inline(always)]
    fn ahead(&self, d: V3, other: &Plate, margin: f32) -> f32 {
        let Shape::Rect(hx, hz) = self.shape else { return self.reach(d) };
        let (x, z) = self.local(other.c);
        let part = |axis: V3, at: f32, half: f32| {
            let k = axis.dot(d);
            let room = other.reach(axis) + margin;
            k * if k > 0.0 { (at + room).min(half) } else { (at - room).max(-half) }
        };
        part(self.ax, x, hx) + part(self.az, z, hz) + (self.h - self.e) * self.n.dot(d).abs() + self.e
    }
    /// The side of the bevel that looks along `down`.
    #[inline(always)]
    fn cap(&self, down: V3) -> V3 {
        let k = self.h - self.e;
        if self.n.dot(down) >= 0.0 {
            self.n * k
        } else {
            self.n * -k
        }
    }
    /// Outline points on the bevel for a contact with a face below: the lowest one and three that
    /// keep it from rocking. They move smoothly when the thing tilts.
    #[inline(always)]
    fn rim(&self, down: V3, out: &mut Points) {
        let cap = self.cap(down);
        match self.shape {
            Shape::Disc(r) => {
                for (x, z) in four_ways(down.dot(self.ax), down.dot(self.az)) {
                    out.add(self.at(x * r, z * r) + cap);
                }
            }
            Shape::Rect(hx, hz) => {
                for (x, z) in [(hx, hz), (hx, -hz), (-hx, -hz), (-hx, hz)] {
                    out.add(self.at(x, z) + cap);
                }
            }
        }
    }
    /// Closest point of the thin plate in the middle, only for edge against edge.
    #[inline(always)]
    fn clamp(&self, p: V3) -> V3 {
        let inner = self.h - self.e;
        let (x, z) = self.local(p);
        match self.shape {
            Shape::Disc(r) => {
                let r = r - inner;
                let l2 = x * x + z * z;
                if l2 > r * r {
                    let k = r / l2.sqrt();
                    self.at(x * k, z * k)
                } else {
                    self.at(x, z)
                }
            }
            Shape::Rect(hx, hz) => self.at(x.clamp(-hx, hx), z.clamp(-hz, hz)),
        }
    }
}

impl Default for Found {
    fn default() -> Self {
        Found::new()
    }
}

impl Found {
    pub fn new() -> Self {
        Found { n: V3::ZERO, hits: [Hit::default(); 24], count: 0 }
    }
    #[inline(always)]
    fn add(&mut self, p: V3, sep: f32) {
        if self.count < 24 {
            self.hits[self.count] = Hit { p, sep };
            self.count += 1;
        }
    }
    #[inline(always)]
    pub fn lowest(&self) -> f32 {
        let mut m = f32::MAX;
        for h in &self.hits[..self.count] {
            m = m.min(h.sep);
        }
        m
    }
    #[inline(always)]
    fn near_only(&mut self, margin: f32) {
        let mut k = 0;
        for i in 0..self.count {
            if self.hits[i].sep < margin {
                self.hits[k] = self.hits[i];
                k += 1;
            }
        }
        self.count = k;
    }
    /// Keep the points that carry the thing: the deepest, the farthest from it, and the two
    /// that span the largest area.
    fn reduce(&mut self, margin: f32) {
        self.near_only(margin);
        let k = self.count;
        if k <= 4 {
            return;
        }
        let h = self.hits;
        let mut keep = [0usize; 4];
        for i in 1..k {
            if h[i].sep < h[keep[0]].sep - 1e-5 {
                keep[0] = i;
            }
        }
        let a = h[keep[0]].p;
        let mut best = -1.0;
        for (i, q) in h[..k].iter().enumerate() {
            let d = (q.p - a).len2();
            if d > best {
                best = d;
                keep[1] = i;
            }
        }
        let b = h[keep[1]].p;
        let (mut hi, mut lo, mut ih, mut il) = (1e-6, -1e-6, usize::MAX, usize::MAX);
        for (i, q) in h[..k].iter().enumerate() {
            let s = (b - a).cross(q.p - a).dot(self.n);
            if s > hi {
                hi = s;
                ih = i;
            }
            if s < lo {
                lo = s;
                il = i;
            }
        }
        let mut used = 2;
        for i in [ih, il] {
            if i != usize::MAX {
                keep[used] = i;
                used += 1;
            }
        }
        for i in 0..used {
            self.hits[i] = h[keep[i]];
        }
        self.count = used;
    }
}

#[inline(always)]
fn smooth(x: f32, lo: f32, hi: f32) -> f32 {
    let t = ((x - lo) / (hi - lo)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Four directions in the plane of a chip for a slope (x, z) that points down. The first is the
/// steepest way down, so the lowest point of the rim is always one of them. Without a slope they
/// are fixed, so a chip that lies flat keeps the same four points. In between they turn smoothly:
/// a jump here is what makes a chip rock for ever.
#[inline(always)]
fn four_ways(x: f32, z: f32) -> [(f32, f32); 4] {
    let slope = (x * x + z * z).sqrt();
    // Half a degree is what a loaded pile gives in. There the fixed points are right to 0.02 mm,
    // and points that wander would lose what they carry.
    if slope < 0.008 {
        return [(1.0, 0.0), (0.0, 1.0), (0.0, -1.0), (-1.0, 0.0)];
    }
    // The fixed direction closest to down, turned towards it as far as the slope is steep.
    let (dx, dz) = (x / slope, z / slope);
    let (bx, bz) = if dx.abs() >= dz.abs() { (dx.signum(), 0.0) } else { (0.0, dz.signum()) };
    let w = smooth(slope, 0.008, 0.04);
    let (mut ux, mut uz) = (bx + (dx - bx) * w, bz + (dz - bz) * w);
    let k = 1.0 / (ux * ux + uz * uz).sqrt();
    ux *= k;
    uz *= k;
    // The two at the sides are where the rim is about 0.05 mm higher than at the lowest point. When
    // a leaning chip rocks, its lowest point runs along the rim. With the points far apart the rim
    // sinks in between them, and pushing it out again lifts the chip for free: it rocks for ever.
    let c = (1.0 - (0.004 + 0.000032 / slope) / slope).clamp(0.0, 0.995);
    let s = (1.0 - c * c).sqrt();
    [(ux, uz), (ux * c - uz * s, uz * c + ux * s), (ux * c + uz * s, uz * c - ux * s), (-ux, -uz)]
}

/// Where the edges of a rectangle (moved by `cap`) cross the outline of a plate. With `to`: only the
/// edges on that side of the rectangle.
///
/// That matters when the face of `other` looks at the rectangle: only an edge on its own side can be
/// what it touches. The edges at the far side lie behind that, so for them the face seems to be far
/// away. When such an edge was the only one that crossed, the two seemed to be apart. A chip flat
/// against a wall of 20 cm "saw" the foot of that wall and slid into it.
fn rect_edges_in(rect: &Plate, cap: V3, other: &Plate, to: Option<V3>, out: &mut Points) {
    let Shape::Rect(hx, hz) = rect.shape else { return };
    let k = [rect.at(hx, hz) + cap, rect.at(hx, -hz) + cap, rect.at(-hx, -hz) + cap, rect.at(-hx, hz) + cap];
    let sides = to.map(|to| {
        let (x, z) = (to.dot(rect.ax), to.dot(rect.az));
        [x, -z, -x, z]
    });
    for i in 0..4 {
        if sides.is_some_and(|s| s[i] <= 0.0) {
            continue;
        }
        let (p, q) = (k[i], k[(i + 1) % 4]);
        let (px, pz) = other.local(p);
        let (qx, qz) = other.local(q);
        let (dx, dz) = (qx - px, qz - pz);
        let (t0, t1);
        match other.shape {
            Shape::Disc(r) => {
                let long = (dx * dx + dz * dz).sqrt();
                if long < 1e-4 {
                    continue;
                }
                // From the point of the edge closest to the middle of the chip, half a chord to both
                // sides. The table is a hundred times wider than a chip: solving for the whole edge
                // at once loses the last digits, and a chip on the edge would lose its support.
                let (ex, ez) = (dx / long, dz / long);
                let at = -(px * ex + pz * ez);
                let (fx, fz) = (px + ex * at, pz + ez * at);
                let half = r * r - fx * fx - fz * fz;
                if half <= 0.0 {
                    continue;
                }
                let half = half.sqrt();
                let e = (q - p) * (1.0 / long);
                for s in [at - half, at + half] {
                    if s > 0.0 && s < long {
                        out.add(p + e * s);
                    }
                }
                continue;
            }
            Shape::Rect(ox, oz) => {
                let (mut lo, mut hi) = (0.0f32, 1.0f32);
                let mut miss = false;
                for (o, d, h) in [(px, dx, ox), (pz, dz, oz)] {
                    if d.abs() < 1e-9 {
                        miss |= o.abs() > h;
                    } else {
                        let (a, b) = ((-h - o) / d, (h - o) / d);
                        lo = lo.max(a.min(b));
                        hi = hi.min(a.max(b));
                    }
                }
                if miss || lo > hi {
                    continue;
                }
                t0 = lo;
                t1 = hi;
            }
        }
        for t in [t0, t1] {
            if t > 0.0 && t < 1.0 {
                out.add(p + (q - p) * t);
            }
        }
    }
}

/// Two chips that lie (almost) flat on or next to each other: nearly every contact in the game.
#[inline(always)]
#[allow(clippy::too_many_arguments)]
fn chips(a: &Plate, b: &Plate, ra: f32, rb: f32, d: V3, na: V3, nb: V3, margin: f32, f: &mut Found) {
    let n = (na + nb).norm_or(nb);
    let dy = d.dot(n);
    let h = a.h + b.h;
    // Far above each other. Both lean the same from here, and a leaning chip reaches further.
    let lean = n.dot(na).min(1.0);
    if dy > h * lean + (ra + rb) * (1.0 - lean * lean).sqrt() + a.e + b.e + margin {
        return;
    }
    let flat = d - n * dy;
    let l = flat.len();
    if l > ra + rb + a.e + b.e + margin {
        return;
    }
    let (ka, kb) = (1.0 / n.dot(na), 1.0 / n.dot(nb));
    let gap = |p: V3| -> f32 { (a.c - p).dot(na) * ka - (b.c - p).dot(nb) * kb - h };
    // The line between the middles. Almost exactly on top of each other it is noise, so there it
    // turns smoothly into a direction of the chip itself.
    let own = (a.ax - n * a.ax.dot(n)).norm_or(n.any_perp());
    let w = smooth(l, 0.05, 0.3);
    let u = if l > 1e-4 { (own * (1.0 - w) + flat * (w / l)).norm_or(own) } else { own };
    let side = l - (ra + rb + a.e + b.e);
    if l < ra + rb {
        let v = n.cross(u);
        // The way in which the two faces come closer: from there the lowest point.
        let slope = na * ka - nb * kb;
        let ways = four_ways(slope.dot(u), slope.dot(v));
        let steep = (slope.dot(u) * slope.dot(u) + slope.dot(v) * slope.dot(v)).sqrt();
        let (ax, az) = (flat.dot(u), flat.dot(v));
        // Which face carries: the one that the lowest rim touches.
        let mut face = n;
        for (i, (x, z)) in ways.into_iter().enumerate() {
            let way = u * x + v * z;
            // The furthest point of the overlap that way: on the rim of a, of b, or where they cross.
            let on_a = (way - na * way.dot(na)).norm_or(way) * ra;
            let on_b = (way - nb * way.dot(nb)).norm_or(way) * rb;
            let pa = a.c + on_a;
            let pb = b.c + on_b;
            // How far a point lies inside the rim of the other one. A hair outside still counts:
            // two chips right on top of each other have the same rim.
            let inside = |p: V3, c: V3, m: V3, r: f32| {
                let q = p - c;
                r - (q.len2() - q.dot(m) * q.dot(m)).max(0.0).sqrt()
            };
            let (in_b, in_a) = (inside(pa, b.c, nb, rb), inside(pb, a.c, na, ra));
            let (p, own) = if in_b > -0.01 {
                (pa - na * a.h, nb)
            } else if in_a > -0.01 {
                (pb + nb * b.h, na)
            } else {
                // The two points where the circles cross, seen along the contact.
                let l2 = (ax * ax + az * az).max(1e-8);
                let t = ((l2 + rb * rb - ra * ra) / (2.0 * l2)).clamp(-4.0, 4.0);
                let o = ((rb * rb / l2 - t * t).max(0.0)).sqrt();
                let s = if x * -az + z * ax >= 0.0 { o } else { -o };
                let q = b.c + u * (ax * t - az * s) + v * (az * t + ax * s);
                (q + n * ((b.c - q).dot(nb) * kb + b.h * kb), n)
            };
            if i == 0 {
                // A rim on a face: the face says which way. Rim on rim: in between. Never a jump,
                // because every jump is a kick.
                let (wa, wb) = (smooth(in_a, -0.15, 0.25), smooth(in_b, -0.15, 0.25));
                let askew = smooth(steep, 0.01, 0.06);
                face = (n * (1.0 - askew) + (na * wa + nb * wb + n * 0.05).norm_or(n) * askew).norm_or(n);
            }
            // The gap at that spot, measured along the face that carries.
            let s = ((a.c - p).dot(na) - a.h) / face.dot(na) - ((b.c - p).dot(nb) + b.h) / face.dot(nb);
            // Two ways can end in the same corner: once is enough.
            if !f.hits[..f.count].iter().any(|o| (o.p - p).len2() < 0.01) {
                f.add(p + face * (s * 0.5 * (own.dot(na) - own.dot(nb)).signum().max(0.0)), s);
            }
        }
        f.n = face;
        // In one layer: push sideways, not up.
        if f.lowest() >= side {
            f.near_only(margin);
            return;
        }
        f.count = 0;
    }
    let p = b.c + n * (dy * 0.5) + u * (l * 0.5);
    let up = gap(p) + a.e + b.e;
    if up <= 0.0 {
        if side < margin {
            f.n = u;
            // Side against side: they touch along the height they share, at its top and its bottom.
            let (lo, hi) = ((dy - a.h + a.e).max(b.e - b.h), (dy + a.h - a.e).min(b.h - b.e));
            let (ta, tb) = (na.dot(u), nb.dot(u));
            let foot = b.c + u * (rb + b.e + side * 0.5);
            let mut at = |y: f32| f.add(foot + n * y, side + (y - dy) * ta - y * tb);
            if hi - lo > 0.04 {
                at(lo);
                at(hi);
            } else {
                at((lo + hi) * 0.5);
            }
            f.near_only(margin);
        }
        return;
    }
    // Bevel against bevel: the only place where a chip can climb.
    let out = (l - ra - rb).max(0.0);
    let far = (out * out + up * up).sqrt();
    let sep = far - a.e - b.e;
    if sep < margin && far > 1e-5 {
        f.n = (u * out + n * up) * (1.0 / far);
        f.add(p, sep);
    }
}

/// Contact between two plates. The direction points from `b` to `a`.
#[inline(always)]
pub fn collide(a: &Plate, b: &Plate, margin: f32, f: &mut Found) {
    if a.solid() || b.solid() {
        solid::collide(a, b, margin, f);
    } else {
        flats(a, b, margin, f);
    }
}

/// The same for chips, cards and the sides of the machine: things that are flat.
fn flats(a: &Plate, b: &Plate, margin: f32, f: &mut Found) {
    f.count = 0;
    let cos = a.n.dot(b.n);
    let d = a.c - b.c;
    let nb = if b.fixed_face || d.dot(b.n) >= 0.0 { b.n } else { -b.n };
    let na = if b.fixed_face {
        if a.n.dot(nb) >= 0.0 {
            a.n
        } else {
            -a.n
        }
    } else if d.dot(a.n) >= 0.0 {
        a.n
    } else {
        -a.n
    };
    let near = cos.abs() > 0.99;
    // Chips on chips, up to 40 degrees askew.
    if cos.abs() > 0.77 && na.dot(nb) > 0.0 {
        if let (Shape::Disc(ra), Shape::Disc(rb)) = (a.shape, b.shape) {
            chips(a, b, ra, rb, d, na, nb, margin, f);
            return;
        }
    }

    // Face of b against the outline of a.
    let mut fb = Found::new();
    fb.n = nb;
    let mut pts = Points::new();
    a.rim(-nb, &mut pts);
    if let (Shape::Disc(r), true) = (a.shape, cos.abs() < 0.25) {
        // On its side against a wall or the table: the whole side touches, so both edges do.
        let u = (a.n * cos - b.n) * if b.n.dot(nb) > 0.0 { 1.0 } else { -1.0 };
        let c = a.c + u.norm_or(-nb) * r;
        let k = a.n * (a.h - a.e);
        pts.n = 0;
        pts.add(c + k);
        pts.add(c - k);
    }
    for p in &pts.p[..pts.n] {
        if b.holds(*p) {
            let s = (*p - b.c).dot(nb) - b.h - a.e;
            fb.add(*p - nb * (a.e + s * 0.5), s);
        }
    }
    let slope = nb.dot(na);
    let cap_b = if b.fixed_face { V3::ZERO } else { b.cap(nb) };
    if slope > 0.25 {
        let mut pts = Points::new();
        rect_edges_in(b, cap_b, a, None, &mut pts);
        // Those lie on the outline of a by definition: asking again only loses them to rounding.
        let sure = pts.n;
        // Also the corners of the table: a card can lie over one.
        if near || b.fixed_face {
            b.rim(nb, &mut pts);
        }
        for (i, p) in pts.p[..pts.n].iter().enumerate() {
            if i < sure || a.holds(*p) {
                let s = ((a.c - *p).dot(na) - a.h) / slope - b.e;
                fb.add(*p + nb * (b.e + s * 0.5), s);
            }
        }
        let mut pts = Points::new();
        rect_edges_in(a, a.cap(-nb), b, None, &mut pts);
        for p in &pts.p[..pts.n] {
            let s = (*p - b.c).dot(nb) - b.h - a.e;
            fb.add(*p - nb * (a.e + s * 0.5), s);
        }
    }
    // What touches a face is the part that comes furthest towards it. When that part is not over the
    // face, the points that are say nothing: they lie higher, and the two would seem to be apart.
    // Not for a chip or card that lies on it: there the edges count as well, so nothing is missing.
    const SAME: f32 = 0.05;
    let whole = slope > 0.25 && (near || b.fixed_face);
    if !whole && fb.count > 0 && fb.lowest() > (a.c - b.c).dot(nb) - b.h - a.ahead(-nb, b, margin) + SAME {
        fb.count = 0;
    }
    // Face of a against the outline of b.
    let mut fa = Found::new();
    fa.n = na;
    if !near {
        let mut pts = Points::new();
        rect_edges_in(b, if b.fixed_face { V3::ZERO } else { b.cap(na) }, a, Some(na), &mut pts);
        let sure = pts.n;
        b.rim(na, &mut pts);
        for (i, p) in pts.p[..pts.n].iter().enumerate() {
            if i < sure || a.holds(*p) {
                let s = (a.c - *p).dot(na) - a.h - b.e;
                fa.add(*p + na * (b.e + s * 0.5), s);
            }
        }
        if fa.count > 0 && fa.lowest() > (a.c - b.c).dot(na) - a.h - b.ahead(na, a, margin) + SAME {
            fa.count = 0;
        }
    }
    if fb.count > 0 || fa.count > 0 {
        let sb = if fb.count > 0 { fb.lowest() } else { f32::MIN };
        let sa = if fa.count > 0 { fa.lowest() } else { f32::MIN };
        // A part of the machine has an outside. However deep something was hit into it, out is out.
        let out = b.fixed_face && fb.count > 0 && sb.max(sa) <= -0.3;
        let pick = if out || sb + 0.004 >= sa { fb } else { fa };
        // Else a face can only be the answer when the plates do not pass through each other there.
        if out || pick.lowest() > -0.3 {
            *f = pick;
            f.reduce(margin);
            return;
        }
    }

    // Edge against edge: walk to the closest points of the two middles.
    let e = a.h + b.h;
    let mut pa = a.clamp(b.clamp(a.c));
    let mut pb = b.clamp(pa);
    for _ in 0..60 {
        let q = a.clamp(pb);
        let step = (q - pa).len2();
        pa = q;
        pb = b.clamp(pa);
        if step < 1e-8 {
            break;
        }
    }
    let gap = pa - pb;
    let dist = gap.len();
    if dist < 1e-4 {
        f.n = if b.fixed_face { nb } else { (d - b.n * d.dot(b.n)).norm_or(nb) };
        f.add(pa, -e);
        return;
    }
    let sep = dist - e;
    if sep < margin {
        f.n = gap * (1.0 / dist);
        f.add(pb + f.n * (b.h + sep * 0.5), sep);
    }
}
