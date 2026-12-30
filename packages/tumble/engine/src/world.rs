//! The engine, for a few dozen loose things and blocks that never move. Nothing ever sleeps, so nothing can wake up wrong.
//!
//! A picture is cut into looks (where does it touch?) and every look into small steps. In a small step everything is pushed
//! apart as if it were a bit soft, moves, and then the pushing speed is taken out again. At the end of a look, what came in fast
//! enough gets its bounce. So what lies still never hops.
use crate::math::*;
use crate::things::*;
use crate::touch::{self, Spot};
use crate::touch_can as tin;

/// Looks in 1/60 s, and small steps in each. A corner of a die that turns goes fast: with half as many it gets in the table.
const LOOKS: u32 = 4;
const SUBS: u32 = 4;
/// A ball or a can that goes further than `FAST` in one look (cm), towards something that is near, gives a picture more looks,
/// until it goes `CREEP` at most. So many in 1/60 s at most.
const FAST: f32 = 2.0;
const CREEP: f32 = 1.5;
const MOST_LOOKS: u32 = 32;
/// Things this close count already, in centimetre. What goes fast counts from further away, so nothing gets in another thing
/// between two looks.
const NEAR: f32 = 0.04;
/// So far they may be in each other before they are pushed apart. Else a contact comes and goes.
const SLOP: f32 = 0.004;
/// The fastest that two things are pushed apart, in cm/s.
const SHOVE: f32 = 60.0;
/// Slower than this (cm/s) a hit is not worth telling, and has no bounce in it.
const HEARD: f32 = 6.0;
/// Air, a part of the speed in a second.
const AIR: f32 = 0.05;
const AIR_TURN: f32 = 0.1;
/// How stiff a contact is, as a part of the rate of the small steps. Stiffer trembles.
const STIFF: f32 = 0.125;
/// The number of the first thing that stands still. Below it are the things that move.
const STILL: usize = 0x8000;

/// Where it is now.
#[derive(Clone, Copy)]
enum Now {
    Ball(Ball),
    Block(Block),
    Can(Can),
}
struct Body {
    pos: V3,
    q: Quat,
    v: V3,
    w: V3,
    /// One over the mass, and one over what it takes to turn it: its own, and in the world.
    im: f32,
    own: V3,
    ii: M3,
    thing: Thing,
    now: Now,
    lo: V3,
    hi: V3,
    /// Moved and turned since the last look.
    dp: V3,
    dr: V3,
    /// How far it can come before the next look, and how far it sticks out from its middle.
    near: f32,
    reach: f32,
    alive: bool,
}
impl Body {
    fn new(t: &Thing, at: V3, q: Quat) -> Body {
        let i = t.inertia();
        let mut b = Body {
            pos: at,
            q,
            v: V3::ZERO,
            w: V3::ZERO,
            im: 1.0 / t.mass,
            own: v3(1.0 / i.x, 1.0 / i.y, 1.0 / i.z),
            ii: M3::ZERO,
            thing: *t,
            now: Now::Ball(Ball { at, r: 0.0 }),
            lo: V3::ZERO,
            hi: V3::ZERO,
            dp: V3::ZERO,
            dr: V3::ZERO,
            near: NEAR,
            reach: t.reach(),
            alive: true,
        };
        b.place(0.0);
        b
    }
    fn place(&mut self, dt: f32) {
        self.near = NEAR + (self.v.len() + self.w.len() * self.reach) * dt;
        let m = self.q.mat();
        self.ii = M3::diag(self.own).turned(m);
        let wide;
        (self.now, wide) = match self.thing.shape {
            Shape::Ball { r } => (Now::Ball(Ball { at: self.pos, r }), V3::all(r)),
            Shape::Block { size, r } => {
                let half = [size.x, size.y, size.z].map(|s| (s * 0.5 - r).max(0.0));
                let b = Block { at: self.pos, axes: m.0, half, r };
                (Now::Block(b), b.wide())
            }
            Shape::Can { high, wide, r, .. } => {
                let c = Can { at: self.pos, axis: m.0[1], side: m.0[0], half: high * 0.5 - r, wide: wide * 0.5 - r, r };
                (Now::Can(c), c.around())
            }
        };
        (self.lo, self.hi) = (self.pos - wide, self.pos + wide);
        (self.dp, self.dr) = (V3::ZERO, V3::ZERO);
    }
    /// What is not as long as it is wide wobbles when it tumbles: what it keeps is not its speed of turning, but that times what
    /// it takes to turn it. Worked out for the end of the small step and not for its start (one step of Newton), so a can that
    /// spins on its rim loses a bit and never gets faster by itself. A cube does not wobble.
    fn wobble(&mut self, h: f32) {
        let o = self.own;
        if o.x == o.y && o.y == o.z {
            return;
        }
        let (m, i) = (self.q.mat(), v3(1.0 / o.x, 1.0 / o.y, 1.0 / o.z));
        let w = m.flip().at(self.w);
        let keeps = v3(w.x * i.x, w.y * i.y, w.z * i.z);
        let col = |e: V3, i: f32| e * i + (w.cross(e) * i - keeps.cross(e)) * h;
        let j = M3([col(v3(1.0, 0.0, 0.0), i.x), col(V3::UP, i.y), col(v3(0.0, 0.0, 1.0), i.z)]);
        self.w = m.at(w - j.inv().at(w.cross(keeps) * h));
    }
    fn at(&self, r: V3) -> V3 {
        self.v + self.w.cross(r)
    }
    fn hit(&mut self, r: V3, p: V3) {
        self.v += p * self.im;
        self.w += self.ii.at(r.cross(p));
    }
}

/// `n` goes from the first to the second.
fn meet(x: &Now, y: &Now, far: f32, mut out: impl FnMut(Spot)) {
    match (x, y) {
        (Now::Ball(a), Now::Ball(b)) => touch::balls(a, b, far, out),
        (Now::Ball(a), Now::Block(b)) => touch::ball_block(a, b, far, out),
        (Now::Block(a), Now::Ball(b)) => touch::ball_block(b, a, far, |s| out(Spot { n: -s.n, ..s })),
        (Now::Block(a), Now::Block(b)) => touch::blocks(a, b, far, out),
        (Now::Can(a), Now::Can(b)) => tin::cans(a, b, far, out),
        (Now::Can(a), Now::Block(b)) => tin::can_block(a, b, far, out),
        (Now::Can(a), Now::Ball(b)) => tin::can_ball(a, b, far, out),
        (Now::Block(a), Now::Can(b)) => tin::can_block(b, a, far, |s| out(Spot { n: -s.n, ..s })),
        (Now::Ball(a), Now::Can(b)) => tin::can_ball(b, a, far, |s| out(Spot { n: -s.n, ..s })),
    }
}

#[derive(Clone, Copy)]
struct Touch {
    a: usize,
    b: usize,
    /// Which place of which two things: the same in every look. The pairs are in this order.
    key: u64,
    n: V3,
    t: [V3; 2],
    ra: V3,
    rb: V3,
    gap: f32,
    grip: f32,
    bounce: f32,
    /// How fast they came together when we looked.
    speed: f32,
    /// How far from the middle of the spot it can still hold back turning.
    pad: f32,
    /// What one push does, the other way around.
    mn: f32,
    mt: [f32; 3],
    mr: M3,
    /// What it pushes: out, along, and against rolling. And the hardest push out in this look.
    pn: f32,
    pt: [f32; 2],
    pr: V3,
    most: f32,
}
impl Touch {
    fn pair(&self) -> u64 {
        self.key >> 8
    }
}

/// How soft something is: how fast it closes a gap, how much of the push counts, and how much of the old push it forgets.
#[derive(Clone, Copy)]
struct Soft {
    rate: f32,
    mass: f32,
    old: f32,
}
fn soft(hertz: f32, damping: f32, h: f32) -> Soft {
    let o = std::f32::consts::TAU * hertz;
    let a1 = 2.0 * damping + h * o;
    let a2 = h * o * a1;
    let a3 = 1.0 / (1.0 + a2);
    Soft { rate: o / a1, mass: a2 * a3, old: a3 }
}
const HARD: Soft = Soft { rate: 0.0, mass: 1.0, old: 0.0 };

struct Rock {
    still: Still,
    lo: V3,
    hi: V3,
}

pub struct World {
    bodies: Vec<Body>,
    rocks: Vec<Rock>,
    touches: Vec<Touch>,
    before: Vec<Touch>,
    /// How long a picture is, and how many looks it has.
    dt: f32,
    looks: u32,
    most_looks: u32,
    /// How long the last small step was.
    h: f32,
    /// What hit what in the last picture.
    pub knocks: Vec<Knock>,
}

impl World {
    /// `parts`: pictures in 1/60 s: 1, 2 or 4. It is the same work and the same end, but you can look more often. Only with a fast
    /// ball or can the end is another one: how many looks it gets is decided in every picture.
    pub fn new(parts: u32) -> World {
        let (dt, looks) = (1.0 / 60.0 / parts as f32, (LOOKS / parts).max(1));
        World {
            bodies: vec![],
            rocks: vec![],
            touches: vec![],
            before: vec![],
            dt,
            looks,
            most_looks: (MOST_LOOKS / parts).max(looks),
            h: dt / (looks * SUBS) as f32,
            knocks: vec![],
        }
    }
    pub fn still(&mut self, s: &Still) {
        let wide = s.block.wide();
        self.rocks.push(Rock { still: *s, lo: s.block.at - wide, hi: s.block.at + wide });
    }
    /// Returns its number. It may not begin in another thing: two blocks that are deep in each other stay like that.
    pub fn thing(&mut self, t: &Thing, at: V3, q: Quat) -> usize {
        self.bodies.push(Body::new(t, at, q));
        self.bodies.len() - 1
    }
    pub fn things(&self) -> usize {
        self.bodies.len()
    }
    pub fn remove(&mut self, i: usize) {
        self.bodies[i].alive = false;
    }
    /// Sets how fast it goes and turns.
    pub fn kick(&mut self, i: usize, v: V3, w: V3) {
        (self.bodies[i].v, self.bodies[i].w) = (v, w);
    }
    /// A push at a point in the world, in g cm/s.
    pub fn push(&mut self, i: usize, at: V3, p: V3) {
        let r = at - self.bodies[i].pos;
        self.bodies[i].hit(r, p);
    }
    pub fn pose(&self, i: usize) -> (V3, Quat) {
        (self.bodies[i].pos, self.bodies[i].q)
    }
    /// How fast it goes and how fast it turns.
    pub fn speed(&self, i: usize) -> (V3, V3) {
        (self.bodies[i].v, self.bodies[i].w)
    }
    /// How far along `way` (a unit vector) a straight line first hits this thing.
    pub fn line(&self, i: usize, from: V3, way: V3) -> Option<f32> {
        let b = &self.bodies[i];
        if !b.alive {
            return None;
        }
        match b.thing.shape {
            Shape::Ball { r } => touch::line_ball(from, way, &Ball { at: b.pos, r }),
            Shape::Block { size, r } => touch::line_block(from, way, &Block::new(b.pos, size, r, b.q)),
            Shape::Can { high, wide, r, .. } => tin::line_can(from, way, &Can::new(b.pos, wide, high, r, b.q)),
        }
    }

    /// How many looks this picture needs. A place that is seen from afar counts as a flat wall, as wide as the world: so a fast
    /// ball that only just misses a can would hit it all the same. Two blocks never ask: a throw of dice stays what it is. Of what
    /// stands still only balls ask: the rest lands on something flat.
    fn looks_now(&self) -> u32 {
        let each = self.dt / self.looks as f32;
        let mut most = 0.0f32;
        // `lo` and `hi` are from the last look: `dp` is how far it went since then. What only comes past counts too: it is within
        // reach of a touch, `wide`, and that is what makes the wall.
        let meets = |x: &Body, d: V3, from: V3, to: V3| {
            let wide = V3::all(NEAR * 2.0 + d.len() / self.looks as f32);
            let (lo, hi) = (x.lo + x.dp - wide, x.hi + x.dp + wide);
            let one = |lo: f32, hi: f32, d: f32, from: f32, to: f32| hi.max(hi + d) > from && lo.min(lo + d) < to;
            one(lo.x, hi.x, d.x, from.x, to.x) && one(lo.z, hi.z, d.z, from.z, to.z) && one(lo.y, hi.y, d.y, from.y, to.y)
        };
        let block = |b: &Body| matches!(b.thing.shape, Shape::Block { .. });
        for (i, x) in self.bodies.iter().enumerate().filter(|(_, x)| x.alive) {
            for y in self.bodies[i + 1..].iter().filter(|y| y.alive && !(block(x) && block(y))) {
                let v = x.v - y.v;
                let fast = v.len();
                if fast * each > FAST && fast > most && meets(x, v * self.dt, y.lo + y.dp, y.hi + y.dp) {
                    most = fast;
                }
            }
            let (fast, ball) = (x.v.len(), matches!(x.thing.shape, Shape::Ball { .. }));
            if ball && fast * each > FAST && fast > most && self.rocks.iter().any(|r| meets(x, x.v * self.dt, r.lo, r.hi)) {
                most = fast;
            }
        }
        let mut looks = self.looks;
        while most * self.dt / looks as f32 > CREEP && looks < self.most_looks {
            looks *= 2;
        }
        looks
    }

    /// Everything that touches or almost touches, with what each of them pushed the last time.
    fn look(&mut self, dt: f32) {
        for b in self.bodies.iter_mut().filter(|b| b.alive) {
            b.place(dt);
        }
        std::mem::swap(&mut self.touches, &mut self.before);
        self.touches.clear();
        let (bodies, before, touches) = (&self.bodies, &self.before, &mut self.touches);
        // Pairs come in the order of their keys, so the old ones are found by walking along. Within a pair any order will do.
        let mut walk = 0;
        let mut add = |a: usize, b: usize, s: Spot, grip: f32, bounce: f32, pad: f32| {
            let pair = (a as u64) << 24 | (b as u64) << 8;
            let key = pair | s.which as u64;
            while walk < before.len() && before[walk].key < pair {
                walk += 1;
            }
            let old = before[walk..].iter().take_while(|o| o.pair() == pair >> 8).find(|o| o.key == key);
            let (x, y) = (&bodies[a], bodies.get(b));
            let (ra, rb) = (s.at - x.pos, y.map_or(V3::ZERO, |y| s.at - y.pos));
            let t0 = s.n.aside();
            let t = [t0, s.n.cross(t0)];
            let mut k = x.ii.arm(ra).plus(M3::diag(V3::all(x.im)));
            let mut kr = x.ii;
            let mut speed = x.at(ra).dot(s.n);
            if let Some(y) = y {
                k = k.plus(y.ii.arm(rb)).plus(M3::diag(V3::all(y.im)));
                kr = kr.plus(y.ii);
                speed -= y.at(rb).dot(s.n);
            }
            let (k0, k1) = (k.at(t[0]), k.at(t[1]));
            let (a00, a01, a11) = (t[0].dot(k0), t[0].dot(k1), t[1].dot(k1));
            let det = 1.0 / (a00 * a11 - a01 * a01);
            let mut one = Touch {
                a,
                b,
                key,
                n: s.n,
                t,
                ra,
                rb,
                gap: s.gap,
                grip,
                bounce,
                speed,
                pad,
                mn: 1.0 / s.n.dot(k.at(s.n)),
                mt: [a11 * det, -a01 * det, a00 * det],
                mr: if pad > 0.0 { kr.inv() } else { M3::ZERO },
                pn: 0.0,
                pt: [0.0; 2],
                pr: V3::ZERO,
                most: 0.0,
            };
            if let Some(o) = old {
                let along = o.t[0] * o.pt[0] + o.t[1] * o.pt[1];
                one.pn = o.pn;
                one.pt = [along.dot(t[0]), along.dot(t[1])];
                one.pr = o.pr;
            }
            touches.push(one);
        };
        let apart = |lo: V3, hi: V3, from: V3, to: V3| hi.x < from.x || lo.x > to.x || hi.z < from.z || lo.z > to.z || hi.y < from.y || lo.y > to.y;
        for (i, x) in bodies.iter().enumerate().filter(|(_, x)| x.alive) {
            for (j, y) in bodies.iter().enumerate().skip(i + 1).filter(|(_, y)| y.alive) {
                let far = x.near + y.near;
                if apart(x.lo, x.hi, y.lo - V3::all(far), y.hi + V3::all(far)) {
                    continue;
                }
                let (p, q) = (&x.thing, &y.thing);
                let (grip, bounce) = ((p.grip * q.grip).sqrt(), p.bounce.max(q.bounce));
                let pad = (p.rolls * x.reach).max(q.rolls * y.reach);
                meet(&x.now, &y.now, far, |s| add(i, j, s, grip, bounce, pad));
            }
            let near = V3::all(x.near);
            for (j, rock) in self.rocks.iter().enumerate() {
                if apart(x.lo - near, x.hi + near, rock.lo, rock.hi) {
                    continue;
                }
                let s = &rock.still;
                let (grip, bounce) = ((x.thing.grip * s.grip).sqrt(), x.thing.bounce.max(s.bounce));
                meet(&x.now, &Now::Block(s.block), x.near, |s| add(i, STILL + j, s, grip, bounce, x.thing.rolls * x.reach));
            }
        }
    }

    /// Which places push now, came in fast, and did not push in the look before? One for each pair: the hardest. So a die that
    /// rolls over is heard at every corner.
    fn listen(&mut self) {
        let (mut k, mut old) = (0, 0);
        while k < self.touches.len() {
            let two = self.touches[k].pair();
            while old < self.before.len() && self.before[old].pair() < two {
                old += 1;
            }
            let mut hardest: Option<Touch> = None;
            while k < self.touches.len() && self.touches[k].pair() == two {
                let t = self.touches[k];
                k += 1;
                if t.most <= 0.0 || t.speed < HEARD || hardest.is_some_and(|h| h.speed >= t.speed) {
                    continue;
                }
                if !self.before[old..].iter().take_while(|o| o.pair() == two).any(|o| o.key == t.key && o.most > 0.0) {
                    hardest = Some(t);
                }
            }
            if let Some(t) = hardest {
                let b = if t.b < STILL { Other::Thing(t.b) } else { Other::Still(t.b - STILL) };
                self.knocks.push(Knock { speed: t.speed, at: self.bodies[t.a].pos + t.ra, a: t.a, b });
            }
        }
    }

    fn two(bodies: &mut [Body], a: usize, b: usize) -> (&mut Body, Option<&mut Body>) {
        if b >= STILL {
            return (&mut bodies[a], None);
        }
        let (x, y) = bodies.split_at_mut(b);
        (&mut x[a], Some(&mut y[0]))
    }
    /// Everything pushes at once as hard as it did in the small step before.
    fn warm(&mut self) {
        for t in self.touches.iter().filter(|t| t.pn != 0.0) {
            let p = t.n * t.pn + t.t[0] * t.pt[0] + t.t[1] * t.pt[1];
            let (a, b) = World::two(&mut self.bodies, t.a, t.b);
            a.hit(t.ra, -p);
            a.w -= a.ii.at(t.pr);
            if let Some(b) = b {
                b.hit(t.rb, p);
                b.w += b.ii.at(t.pr);
            }
        }
    }
    /// `ahead`: also what would only touch in the next small step. With something fast, the last pass may not do that: it still has
    /// the old direction, so a ball that comes past gets a tiny push, and the bounce makes a real hit of it.
    fn solve(&mut self, h: f32, s: Soft, ahead: bool) {
        let bias = s.rate > 0.0;
        for t in &mut self.touches {
            let (a, mut b) = World::two(&mut self.bodies, t.a, t.b);
            let speed = |a: &Body, b: &Option<&mut Body>| match b {
                Some(b) => b.at(t.rb) - a.at(t.ra),
                None => -a.at(t.ra),
            };
            // Out of each other.
            let moved = match &b {
                Some(b) => b.dp + b.dr.cross(t.rb),
                None => V3::ZERO,
            } - a.dp
                - a.dr.cross(t.ra);
            let gap = t.gap + moved.dot(t.n);
            if !ahead && gap > 0.0 && t.pn == 0.0 {
                continue;
            }
            let (extra, mass, old) = if gap > 0.0 {
                (gap / h, 1.0, 0.0)
            } else if bias {
                ((s.rate * (gap + SLOP).min(0.0)).max(-SHOVE), s.mass, s.old)
            } else {
                (0.0, 1.0, 0.0)
            };
            let v = speed(a, &b).dot(t.n);
            let pn = (t.pn - t.mn * mass * (v + extra) - old * t.pn).max(0.0);
            // It only almost touches. Many do.
            if pn == 0.0 && t.pn == 0.0 {
                (t.pt, t.pr) = ([0.0; 2], V3::ZERO);
                continue;
            }
            let p = t.n * (pn - t.pn);
            t.pn = pn;
            t.most = t.most.max(pn);
            a.hit(t.ra, -p);
            if let Some(b) = &mut b {
                b.hit(t.rb, p);
            }
            // Against rolling and spinning: a soft thing lies on a flat spot, not on a point.
            if t.pad > 0.0 {
                let w = b.as_ref().map_or(V3::ZERO, |b| b.w) - a.w;
                let mut pr = t.pr - t.mr.at(w);
                let (l, most) = (pr.len(), t.pad * t.pn);
                if l > most {
                    pr = pr * (most / l.max(1e-12));
                }
                let p = pr - t.pr;
                t.pr = pr;
                a.w -= a.ii.at(p);
                if let Some(b) = &mut b {
                    b.w += b.ii.at(p);
                }
            }
            // Grip goes last, or what lands has nothing to hold on to.
            let v = speed(a, &b);
            let (v0, v1) = (v.dot(t.t[0]), v.dot(t.t[1]));
            let mut pt = [t.pt[0] - t.mt[0] * v0 - t.mt[1] * v1, t.pt[1] - t.mt[1] * v0 - t.mt[2] * v1];
            let (l, most) = ((pt[0] * pt[0] + pt[1] * pt[1]).sqrt(), t.grip * t.pn);
            if l > most {
                let k = most / l.max(1e-12);
                pt = [pt[0] * k, pt[1] * k];
            }
            let p = t.t[0] * (pt[0] - t.pt[0]) + t.t[1] * (pt[1] - t.pt[1]);
            t.pt = pt;
            a.hit(t.ra, -p);
            if let Some(b) = &mut b {
                b.hit(t.rb, p);
            }
        }
    }
    /// What came in fast and was stopped goes back with a part of that speed.
    fn bounce(&mut self) {
        for t in &mut self.touches {
            if t.bounce == 0.0 || t.speed < HEARD || t.most == 0.0 {
                continue;
            }
            let (a, mut b) = World::two(&mut self.bodies, t.a, t.b);
            let v = match &b {
                Some(b) => b.at(t.rb) - a.at(t.ra),
                None => -a.at(t.ra),
            }
            .dot(t.n);
            let pn = (t.pn - t.mn * (v - t.bounce * t.speed)).max(0.0);
            let p = t.n * (pn - t.pn);
            t.pn = pn;
            a.hit(t.ra, -p);
            if let Some(b) = &mut b {
                b.hit(t.rb, p);
            }
        }
    }

    /// One picture.
    pub fn frame(&mut self) {
        // More looks, but as many small steps: how stiff things are stays the same. Only with the most looks the steps are shorter,
        // and then what was pushed in the last one counts for less.
        let looks = self.looks_now();
        let subs = (self.looks * SUBS / looks).max(1);
        let h = self.dt / (looks * subs) as f32;
        if h != self.h {
            let k = h / self.h;
            for t in &mut self.touches {
                (t.pn, t.pt, t.pr) = (t.pn * k, t.pt.map(|p| p * k), t.pr * k);
            }
            self.h = h;
        }
        let give = soft(STIFF / h, 10.0, h);
        let (air, air_turn) = (1.0 / (1.0 + h * AIR), 1.0 / (1.0 + h * AIR_TURN));
        self.knocks.clear();
        for _ in 0..looks {
            self.look(h * subs as f32);
            for _ in 0..subs {
                for b in self.bodies.iter_mut().filter(|b| b.alive) {
                    b.v.y -= G * h;
                    b.v = b.v * air;
                    b.w = b.w * air_turn;
                    b.wobble(h);
                }
                self.warm();
                self.solve(h, give, true);
                for b in self.bodies.iter_mut().filter(|b| b.alive) {
                    let (d, r) = (b.v * h, b.w * h);
                    b.pos += d;
                    b.dp += d;
                    b.dr += r;
                    b.q = b.q.spun(r);
                }
                self.solve(h, HARD, looks == self.looks);
            }
            self.bounce();
            self.listen();
        }
    }
}
