//! The engine, for claw machines and nothing else: a few dozen round toys, blocks that never move, and one claw on a rope.
//! Nothing ever sleeps, so nothing can wake up wrong.
//!
//! A picture is cut into looks (where does it touch?) and every look into small steps. In a small step everything is pushed
//! apart as if it were a bit soft, moves, and then the pushing speed is taken out again. So it does not bounce.
use crate::math::*;
use crate::rig::*;
use crate::touch;

/// Things this close count already, in centimetre. What goes fast counts from further away, so nothing gets in another thing
/// between two looks.
const NEAR: f32 = 0.08;
/// So far they may be in each other before they are pushed apart. Else a contact comes and goes.
const SLOP: f32 = 0.02;
/// The fastest that two things are pushed apart, in cm/s.
const SHOVE: f32 = 60.0;
/// Air, a part of the speed in a second.
const AIR: f32 = 0.1;
const AIR_TURN: f32 = 0.6;
/// How stiff a contact is, as a part of the rate of the small steps. Stiffer trembles.
const STIFF: f32 = 0.125;
/// Slower than this (cm/s) a hit is not worth telling.
const HEARD: f32 = 12.0;
const STATIC: usize = usize::MAX;
/// The claw takes the first places.
const CLAW: usize = 1 + FINGERS;

/// How a picture is cut up: looks, and small steps in each.
pub type Steps = (u32, u32);
/// What the game plays.
pub const FULL: Steps = (2, 4);
/// With flat sides in it: a corner that turns goes faster than two looks can follow.
pub const FLAT: Steps = (4, 4);
pub fn steps_for(kinds: &[Toy]) -> Steps {
    if kinds.iter().all(|k| k.blocks.is_empty()) {
        FULL
    } else {
        FLAT
    }
}
/// Very fine, far too slow to play: the truth that the others should come close to.
pub const FINE: Steps = (32, 8);

/// What the machine wants of the claw in the next picture.
#[derive(Clone, Copy, Debug)]
pub struct Steer {
    /// Where the top of the rope is at the start of this picture, and how fast it goes.
    pub top: V3,
    pub speed: V3,
    /// How long the rope is at the end of this picture, and how fast it gets longer.
    pub rope: f32,
    pub pay_out: f32,
    /// How hard a finger can push, and how fast it wants to turn. More than 0 opens.
    pub torque: f32,
    pub turn: f32,
    /// What the cable does to the claw: it holds it up a bit, and it does not like to be twisted.
    pub push: V3,
    pub twist: V3,
}

/// What something hit.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum On {
    Toy = 0,
    Floor = 1,
    Glass = 2,
    Claw = 3,
}
/// Two things came together that did not touch before.
#[derive(Clone, Copy, Debug)]
pub struct Knock {
    pub speed: f32,
    pub at: V3,
    /// The number of the toy, or none when the claw hit a wall.
    pub toy: Option<usize>,
    pub on: On,
}

struct Body {
    /// The middle of its weight.
    pos: V3,
    q: Quat,
    v: V3,
    w: V3,
    /// One over the mass, and one over what it takes to turn it: its own, and in the world.
    im: f32,
    own: M3,
    ii: M3,
    /// From the middle of its weight.
    parts: Vec<Part>,
    blocks: Vec<Block>,
    /// Where they are now.
    world: Vec<Part>,
    flat: Vec<Block>,
    lo: V3,
    hi: V3,
    /// From the origin of the thing to the middle of its weight.
    middle: V3,
    grip: f32,
    rolls: f32,
    /// Moved and turned since the last look.
    dp: V3,
    dr: V3,
    /// How far it can come before the next look, and how far it sticks out from its middle.
    near: f32,
    reach: f32,
    alive: bool,
}
impl Body {
    fn new(t: &Toy, at: V3, q: Quat) -> Body {
        let (parts, blocks, mass) = (&t.parts, &t.blocks, t.mass);
        // Weight of a cubic centimetre, so that the whole has the right mass. Parts that stand in each other count twice.
        let rho = mass / (parts.iter().map(Part::volume).sum::<f32>() + blocks.iter().map(Block::volume).sum::<f32>());
        let mut middle = V3::ZERO;
        for p in parts {
            middle += (p.a + p.b) * (0.5 * p.volume() * rho / mass);
        }
        for b in blocks {
            middle += b.at * (b.volume() * rho / mass);
        }
        /// What a weight adds that is so far from the middle.
        fn far(d: V3, m: f32) -> M3 {
            M3([
                v3(d.len2() - d.x * d.x, -d.x * d.y, -d.x * d.z) * m,
                v3(-d.x * d.y, d.len2() - d.y * d.y, -d.y * d.z) * m,
                v3(-d.x * d.z, -d.y * d.z, d.len2() - d.z * d.z) * m,
            ])
        }
        let mut inertia = M3::ZERO;
        for p in parts {
            let (m, r, l) = (p.volume() * rho, p.r, (p.b - p.a).len());
            // A round bar with two half balls at its ends.
            let bar = std::f32::consts::PI * r * r * l * rho;
            let caps = m - bar;
            let along = 0.5 * bar * r * r + 0.4 * caps * r * r;
            let across = bar * (l * l / 12.0 + r * r / 4.0) + caps * (0.4 * r * r + 0.375 * r * l + 0.25 * l * l);
            let u = (p.b - p.a).unit();
            let mut own = M3::diag(across);
            for (k, e) in [u.x, u.y, u.z].into_iter().enumerate() {
                own.0[k] += u * (e * (along - across));
            }
            inertia = inertia.plus(own).plus(far((p.a + p.b) * 0.5 - middle, m));
        }
        for b in blocks {
            let (m, s) = (b.volume() * rho, b.whole());
            let (x, y, z) = (s.x * s.x, s.y * s.y, s.z * s.z);
            let own = M3([v3(y + z, 0.0, 0.0), v3(0.0, x + z, 0.0), v3(0.0, 0.0, x + y)].map(|c| c * (m / 3.0)));
            inertia = inertia.plus(own.turned(M3(b.axes))).plus(far(b.at - middle, m));
        }
        let parts: Vec<Part> = parts.iter().map(|p| Part { a: p.a - middle, b: p.b - middle, r: p.r }).collect();
        let blocks: Vec<Block> = blocks.iter().map(|b| Block { at: b.at - middle, ..*b }).collect();
        let mut b = Body {
            pos: at + q.turn(middle),
            q,
            v: V3::ZERO,
            w: V3::ZERO,
            im: 1.0 / mass,
            own: inertia.inv(),
            ii: M3::ZERO,
            world: parts.clone(),
            flat: blocks.clone(),
            parts,
            blocks,
            lo: V3::ZERO,
            hi: V3::ZERO,
            middle,
            grip: t.grip,
            rolls: t.rolls,
            dp: V3::ZERO,
            dr: V3::ZERO,
            near: NEAR,
            reach: 0.0,
            alive: true,
        };
        b.reach = b.parts.iter().map(|p| p.a.len().max(p.b.len()) + p.r).fold(0.0, f32::max);
        b.reach = b.blocks.iter().flat_map(|b| (0..8).map(|n| b.corner(n).len() + b.r)).fold(b.reach, f32::max);
        b.place(0.0);
        b
    }
    fn place(&mut self, dt: f32) {
        self.near = NEAR + (self.v.len() + self.w.len() * self.reach) * dt;
        let m = self.q.mat();
        self.ii = self.own.turned(m);
        (self.lo, self.hi) = (v3(1e9, 1e9, 1e9), v3(-1e9, -1e9, -1e9));
        for (w, p) in self.world.iter_mut().zip(&self.parts) {
            *w = Part { a: self.pos + m.at(p.a), b: self.pos + m.at(p.b), r: p.r };
            let r = v3(p.r, p.r, p.r);
            self.lo = self.lo.min(w.a.min(w.b) - r);
            self.hi = self.hi.max(w.a.max(w.b) + r);
        }
        for (w, b) in self.flat.iter_mut().zip(&self.blocks) {
            *w = b.moved(self.pos, m);
            let wide = w.wide();
            self.lo = self.lo.min(w.at - wide);
            self.hi = self.hi.max(w.at + wide);
        }
        (self.dp, self.dr) = (V3::ZERO, V3::ZERO);
    }
    fn origin(&self) -> V3 {
        self.pos - self.q.turn(self.middle)
    }
    fn at(&self, r: V3) -> V3 {
        self.v + self.w.cross(r)
    }
    fn hit(&mut self, r: V3, p: V3) {
        self.v += p * self.im;
        self.w += self.ii.at(r.cross(p));
    }
}

#[derive(Clone, Copy)]
struct Touch {
    a: usize,
    b: usize,
    /// Which two parts of which two things: the same in every look. The list is in this order.
    key: u64,
    n: V3,
    t: [V3; 2],
    ra: V3,
    rb: V3,
    gap: f32,
    grip: f32,
    /// How fast they came together when we looked.
    speed: f32,
    /// How far from the middle of the spot it can still hold back turning.
    pad: f32,
    /// What one push does, the other way around.
    mn: f32,
    mt: [f32; 3],
    mr: M3,
    /// What it pushes: out, along, and against rolling.
    pn: f32,
    pt: [f32; 2],
    pr: V3,
}

#[derive(Clone, Copy, Default)]
struct Hinge {
    p: V3,
    side: [f32; 2],
    motor: f32,
    limit: [f32; 2],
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

pub struct World {
    bodies: Vec<Body>,
    walls: Vec<Wall>,
    touches: Vec<Touch>,
    before: Vec<Touch>,
    hinges: [Hinge; FINGERS],
    rope: f32,
    steer: Steer,
    has_claw: bool,
    steps: Steps,
    /// What hit what in the last picture.
    pub knocks: Vec<Knock>,
}

impl World {
    pub fn new(steps: Steps, walls: Vec<Wall>) -> World {
        let still = Steer {
            top: HOME,
            speed: V3::ZERO,
            rope: 1.0,
            pay_out: 0.0,
            torque: 0.0,
            turn: 0.0,
            push: V3::ZERO,
            twist: V3::ZERO,
        };
        World {
            bodies: vec![],
            walls,
            touches: vec![],
            before: vec![],
            hinges: [Hinge::default(); FINGERS],
            rope: 0.0,
            steer: still,
            has_claw: false,
            steps,
            knocks: vec![],
        }
    }
    fn first_toy(&self) -> usize {
        if self.has_claw {
            CLAW
        } else {
            0
        }
    }

    /// The claw hangs below `top`, open. It has to come before the toys.
    pub fn claw(&mut self, top: V3, rope: f32) {
        assert!(self.bodies.is_empty(), "the claw comes first");
        self.has_claw = true;
        let at = top - V3::UP * (rope + TOP);
        self.bodies.push(Body::new(&Toy::round(hub(), HUB_MASS, STEEL, 0.0), at, Quat::ONE));
        for k in 0..FINGERS {
            let one = Toy::round(finger(k), FINGER_MASS, STEEL, 0.0);
            self.bodies.push(Body::new(&one, at + hinge_at(k), Quat::about(hinge_axis(k), OPEN)));
        }
        self.steer.top = top;
        self.steer.rope = rope;
    }
    /// Puts a toy in place `i`: a new one at the end, or one where the old toy is gone.
    pub fn toy(&mut self, i: usize, t: &Toy, at: V3, q: Quat) {
        let body = Body::new(t, at, q);
        let i = i + self.first_toy();
        if i == self.bodies.len() {
            self.bodies.push(body);
        } else {
            self.bodies[i] = body;
        }
    }
    pub fn remove(&mut self, i: usize) {
        let i = i + self.first_toy();
        self.bodies[i].alive = false;
    }
    pub fn kick(&mut self, i: usize, v: V3, w: V3) {
        let i = i + self.first_toy();
        (self.bodies[i].v, self.bodies[i].w) = (v, w);
    }
    pub fn steer(&mut self, s: &Steer) {
        self.steer = *s;
    }
    pub fn pose(&self, i: usize) -> (V3, Quat) {
        let b = &self.bodies[i + self.first_toy()];
        (b.origin(), b.q)
    }
    /// How fast it goes and how fast it turns.
    pub fn speed(&self, i: usize) -> (V3, V3) {
        let b = &self.bodies[i + self.first_toy()];
        (b.v, b.w)
    }
    /// 0 is the middle of the claw, 1 and on are the fingers. Their origin is the hinge.
    pub fn claw_pose(&self, k: usize) -> (V3, Quat) {
        (self.bodies[k].origin(), self.bodies[k].q)
    }
    pub fn claw_speed(&self) -> (V3, V3) {
        (self.bodies[0].v, self.bodies[0].w)
    }

    /// Everything that touches or almost touches, with what each of them pushed the last time.
    fn look(&mut self, dt: f32) {
        for b in &mut self.bodies {
            if b.alive {
                b.place(dt);
            }
        }
        std::mem::swap(&mut self.touches, &mut self.before);
        self.touches.clear();
        let (bodies, before, touches) = (&self.bodies, &self.before, &mut self.touches);
        // The order is the order of the keys, so the old ones are found by walking along.
        let mut walk = 0;
        let mut add = |a: usize, b: usize, key: u64, s: touch::Spot, grip: f32, pad: f32| {
            while walk < before.len() && before[walk].key < key {
                walk += 1;
            }
            let old = before.get(walk).filter(|o| o.key == key);
            let (x, y) = (&bodies[a], bodies.get(b));
            let (ra, rb) = (s.at - x.pos, y.map_or(V3::ZERO, |y| s.at - y.pos));
            let t0 = s.n.aside();
            let t = [t0, s.n.cross(t0)];
            let mut k = x.ii.arm(ra).plus(M3::diag(x.im));
            let mut kr = x.ii;
            let mut speed = x.at(ra).dot(s.n);
            if let Some(y) = y {
                k = k.plus(y.ii.arm(rb)).plus(M3::diag(y.im));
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
                speed,
                pad,
                mn: 1.0 / s.n.dot(k.at(s.n)),
                mt: [a11 * det, -a01 * det, a00 * det],
                mr: kr.inv(),
                pn: 0.0,
                pt: [0.0; 2],
                pr: V3::ZERO,
            };
            if let Some(o) = old {
                let along = o.t[0] * o.pt[0] + o.t[1] * o.pt[1];
                one.pn = o.pn;
                one.pt = [along.dot(t[0]), along.dot(t[1])];
                one.pr = o.pr;
            }
            touches.push(one);
        };
        for i in 0..bodies.len() {
            let x = &bodies[i];
            if !x.alive {
                continue;
            }
            // The parts of the claw do not touch each other.
            let first = if self.has_claw && i < CLAW { CLAW } else { i + 1 };
            for (j, y) in bodies.iter().enumerate().skip(first) {
                if !y.alive {
                    continue;
                }
                let far = x.near + y.near;
                let wide = v3(far, far, far);
                let (lo, hi) = (y.lo - wide, y.hi + wide);
                if x.hi.x < lo.x || x.lo.x > hi.x || x.hi.z < lo.z || x.lo.z > hi.z || x.hi.y < lo.y || x.lo.y > hi.y {
                    continue;
                }
                let grip = (x.grip * y.grip).sqrt();
                for (m, p) in x.world.iter().enumerate() {
                    // Most parts are nowhere near the other thing.
                    let (a, b, r) = (p.a.min(p.b), p.a.max(p.b), p.r);
                    if b.x + r < lo.x || a.x - r > hi.x || b.z + r < lo.z || a.z - r > hi.z || b.y + r < lo.y || a.y - r > hi.y {
                        continue;
                    }
                    let (half, mid) = ((p.b - p.a) * 0.5, (p.a + p.b) * 0.5);
                    for (n, q) in y.world.iter().enumerate() {
                        let most = half.len() + (q.b - q.a).len() * 0.5 + r + q.r + far;
                        if (mid - (q.a + q.b) * 0.5).len2() > most * most {
                            continue;
                        }
                        let pad = (x.rolls * r).max(y.rolls * q.r);
                        let key = (i as u64) << 40 | (j as u64) << 24 | (m as u64) << 16 | (n as u64) << 8;
                        touch::parts(p, q, far, |s| add(i, j, key | s.which as u64, s, grip, pad));
                    }
                    for (n, q) in y.flat.iter().enumerate() {
                        let pad = (x.rolls * r).max(y.rolls * q.r);
                        let key = (i as u64) << 40 | (j as u64) << 24 | (m as u64) << 16 | ((y.world.len() + n) as u64) << 8;
                        touch::rod_block(p, q, far, |s| add(i, j, key | s.which as u64, s, grip, pad));
                    }
                }
                for (m, p) in x.flat.iter().enumerate() {
                    let key = (i as u64) << 40 | (j as u64) << 24 | ((x.world.len() + m) as u64) << 16;
                    for (n, q) in y.world.iter().enumerate() {
                        let pad = (x.rolls * p.r).max(y.rolls * q.r);
                        let key = key | (n as u64) << 8;
                        touch::rod_block(q, p, far, |s| add(i, j, key | s.which as u64, touch::Spot { n: -s.n, ..s }, grip, pad));
                    }
                    for (n, q) in y.flat.iter().enumerate() {
                        let pad = (x.rolls * p.r).max(y.rolls * q.r);
                        let key = key | ((y.world.len() + n) as u64) << 8;
                        touch::blocks(p, q, far, |s| add(i, j, key | s.which as u64, s, grip, pad));
                    }
                }
            }
            let near = v3(x.near, x.near, x.near);
            let (lo, hi) = (x.lo - near, x.hi + near);
            for (j, w) in self.walls.iter().enumerate() {
                if hi.x < w.from.x || lo.x > w.to.x || hi.z < w.from.z || lo.z > w.to.z || hi.y < w.from.y || lo.y > w.to.y {
                    continue;
                }
                let grip = (x.grip * w.grip).sqrt();
                for (m, p) in x.world.iter().enumerate() {
                    let key = (i as u64) << 40 | (0x8000 + j as u64) << 24 | (m as u64) << 16;
                    touch::block(p, w, x.near, |s| add(i, STATIC, key | s.which as u64, s, grip, x.rolls * p.r));
                }
                for (m, p) in x.flat.iter().enumerate() {
                    let key = (i as u64) << 40 | (0x8000 + j as u64) << 24 | ((x.world.len() + m) as u64) << 16;
                    let wall = Block::between(w.from, w.to);
                    touch::blocks(p, &wall, x.near, |s| add(i, STATIC, key | s.which as u64, s, grip, x.rolls * p.r));
                }
            }
        }
    }

    /// Which two things push each other now, and did not in the look before?
    fn listen(&mut self) {
        // The part of a key that says which two things it is about.
        let two = |t: &Touch| t.key >> 24;
        let first = self.first_toy();
        let mut old = 0;
        let mut k = 0;
        while k < self.touches.len() {
            let pair = two(&self.touches[k]);
            let mut hardest: Option<Touch> = None;
            while k < self.touches.len() && two(&self.touches[k]) == pair {
                let t = self.touches[k];
                if t.pn > 0.0 && hardest.is_none_or(|h| t.speed > h.speed) {
                    hardest = Some(t);
                }
                k += 1;
            }
            while old < self.before.len() && two(&self.before[old]) < pair {
                old += 1;
            }
            let Some(t) = hardest.filter(|t| t.speed > HEARD) else { continue };
            if self.before[old..].iter().take_while(|o| two(o) == pair).any(|o| o.pn > 0.0) {
                continue;
            }
            // The claw comes before the toys, and a wall after all of them.
            let on = if t.b == STATIC {
                let wall = &self.walls[(pair & 0x7fff) as usize];
                if wall.floor {
                    On::Floor
                } else {
                    On::Glass
                }
            } else if t.a < first {
                On::Claw
            } else {
                On::Toy
            };
            let toy = if t.a >= first { Some(t.a - first) } else { (t.b != STATIC).then(|| t.b - first) };
            self.knocks.push(Knock { speed: t.speed, at: self.bodies[t.a].pos + t.ra, toy, on });
        }
    }

    fn two(&mut self, a: usize, b: usize) -> (&mut Body, Option<&mut Body>) {
        if b == STATIC {
            return (&mut self.bodies[a], None);
        }
        let (x, y) = self.bodies.split_at_mut(b);
        (&mut x[a], Some(&mut y[0]))
    }
    /// The middle of the claw, and finger `k`.
    fn hinged(&mut self, k: usize) -> (&mut Body, &mut Body) {
        let (x, y) = self.bodies.split_at_mut(1 + k);
        (&mut x[0], &mut y[0])
    }

    /// Everything pushes at once as hard as it did in the small step before.
    fn warm(&mut self) {
        for i in 0..self.touches.len() {
            let t = self.touches[i];
            if t.pn == 0.0 {
                continue;
            }
            let p = t.n * t.pn + t.t[0] * t.pt[0] + t.t[1] * t.pt[1];
            let (a, b) = self.two(t.a, t.b);
            a.hit(t.ra, -p);
            a.w -= a.ii.at(t.pr);
            if let Some(b) = b {
                b.hit(t.rb, p);
                b.w += b.ii.at(t.pr);
            }
        }
        if !self.has_claw {
            return;
        }
        for k in 0..FINGERS {
            let j = self.hinges[k];
            let (a, b) = self.hinged(k);
            let axis = a.q.turn(hinge_axis(k));
            let (ra, rb) = (a.q.turn(hinge_at(k) - a.middle), b.q.turn(-b.middle));
            let s0 = axis.aside();
            let twist = s0 * j.side[0] + axis.cross(s0) * j.side[1] + axis * (j.motor + j.limit[0] - j.limit[1]);
            a.hit(ra, -j.p);
            b.hit(rb, j.p);
            a.w -= a.ii.at(twist);
            b.w += b.ii.at(twist);
        }
        let (top, rope) = (self.steer.top, self.rope);
        let hub = &mut self.bodies[0];
        let r = hub.q.turn(V3::UP * TOP - hub.middle);
        let up = (top - hub.pos - r).unit();
        hub.hit(r, up * rope);
    }

    fn solve_claw(&mut self, h: f32, s: Soft, length: f32) {
        let (steer, bias) = (self.steer, s.rate > 0.0);
        for k in 0..FINGERS {
            let mut j = self.hinges[k];
            let (a, b) = self.hinged(k);
            let own = hinge_axis(k);
            let axis = a.q.turn(own);
            let (ra, rb) = (a.q.turn(hinge_at(k) - a.middle), b.q.turn(-b.middle));

            // The motor first, the hinge itself last: that one may never give way.
            let turned = a.q.back().times(b.q);
            let turned = if turned.w < 0.0 { Quat { x: -turned.x, y: -turned.y, z: -turned.z, w: -turned.w } } else { turned };
            let angle = 2.0 * libm::atan2f(turned.v().dot(own), turned.w);
            let m = 1.0 / axis.dot(a.ii.at(axis) + b.ii.at(axis));
            let spin = |a: &mut Body, b: &mut Body, p: f32| {
                a.w -= a.ii.at(axis * p);
                b.w += b.ii.at(axis * p);
            };
            let most = steer.torque * h;
            let was = j.motor;
            j.motor = (was - m * ((b.w - a.w).dot(axis) - steer.turn)).clamp(-most, most);
            spin(a, b, j.motor - was);
            for (e, sign, room) in [(0, 1.0, angle - SHUT), (1, -1.0, OPEN - angle)] {
                let (extra, mass, old) = if room > 0.0 {
                    (room / h, 1.0, 0.0)
                } else if bias {
                    (s.rate * room, s.mass, s.old)
                } else {
                    (0.0, 1.0, 0.0)
                };
                let v = (b.w - a.w).dot(axis) * sign;
                let was = j.limit[e];
                j.limit[e] = (was - m * mass * (v + extra) - old * was).max(0.0);
                spin(a, b, sign * (j.limit[e] - was));
            }
            // Its axis stays the axis of the claw.
            let off = b.q.turn(own).cross(axis);
            let s0 = axis.aside();
            for (e, u) in [s0, axis.cross(s0)].into_iter().enumerate() {
                let m = 1.0 / u.dot(a.ii.at(u) + b.ii.at(u));
                let extra = if bias { -s.rate * off.dot(u) } else { 0.0 };
                let (mass, old) = if bias { (s.mass, s.old) } else { (1.0, 0.0) };
                let p = -m * mass * ((b.w - a.w).dot(u) + extra) - old * j.side[e];
                j.side[e] += p;
                a.w -= a.ii.at(u * p);
                b.w += b.ii.at(u * p);
            }
            let k3 = a.ii.arm(ra).plus(b.ii.arm(rb)).plus(M3::diag(a.im + b.im)).inv();
            let gap = (b.pos + rb) - (a.pos + ra);
            let v = b.at(rb) - a.at(ra);
            let p = if bias { -k3.at(v + gap * s.rate) * s.mass - j.p * s.old } else { -k3.at(v) };
            j.p += p;
            a.hit(ra, -p);
            b.hit(rb, p);
            self.hinges[k] = j;
        }
        // The rope only pulls.
        let hub = &mut self.bodies[0];
        let r = hub.q.turn(V3::UP * TOP - hub.middle);
        let d = steer.top - hub.pos - r;
        let far = d.len().max(1e-3);
        let up = d * (1.0 / far);
        let room = length - far;
        let m = 1.0 / (hub.im + up.dot(hub.ii.arm(r).at(up)));
        let v = steer.pay_out - (steer.speed - hub.at(r)).dot(up);
        let (extra, mass, old) = if room > 0.0 {
            (room / h, 1.0, 0.0)
        } else if bias {
            (s.rate * room, s.mass, s.old)
        } else {
            (0.0, 1.0, 0.0)
        };
        let was = self.rope;
        self.rope = (was - m * mass * (v + extra) - old * was).max(0.0);
        hub.hit(r, up * (self.rope - was));
    }

    fn solve_touches(&mut self, h: f32, s: Soft) {
        let bias = s.rate > 0.0;
        let mut touches = std::mem::take(&mut self.touches);
        for t in &mut touches {
            let (a, mut b) = self.two(t.a, t.b);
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
            a.hit(t.ra, -p);
            if let Some(b) = &mut b {
                b.hit(t.rb, p);
            }
            // Against rolling and spinning: a soft toy lies on a flat spot, not on a point.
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
        self.touches = touches;
    }

    /// One picture of 1/60 s.
    pub fn frame(&mut self) {
        let (looks, subs) = self.steps;
        let h = 1.0 / 60.0 / (looks * subs) as f32;
        let give = soft(STIFF / h, 10.0, h);
        let hold = soft(0.25 / h, 5.0, h);
        let (air, air_turn) = (1.0 / (1.0 + h * AIR), 1.0 / (1.0 + h * AIR_TURN));
        let mut length = self.steer.rope - self.steer.pay_out / 60.0;
        self.knocks.clear();
        for _ in 0..looks {
            self.look(h * subs as f32);
            for _ in 0..subs {
                for (i, b) in self.bodies.iter_mut().enumerate() {
                    if !b.alive {
                        continue;
                    }
                    b.v.y -= G * h;
                    b.v = b.v * air;
                    b.w = b.w * air_turn;
                    if i == 0 && self.has_claw {
                        b.v += self.steer.push * (b.im * h);
                        b.w += b.ii.at(self.steer.twist) * h;
                    }
                }
                self.warm();
                if self.has_claw {
                    self.solve_claw(h, hold, length);
                }
                self.solve_touches(h, give);
                for b in &mut self.bodies {
                    if !b.alive {
                        continue;
                    }
                    let (d, r) = (b.v * h, b.w * h);
                    b.pos += d;
                    b.dp += d;
                    b.dr += r;
                    b.q = b.q.spun(r);
                }
                self.steer.top += self.steer.speed * h;
                length += self.steer.pay_out * h;
                if self.has_claw {
                    self.solve_claw(h, HARD, length);
                }
                self.solve_touches(h, HARD);
            }
            self.listen();
        }
    }
}
