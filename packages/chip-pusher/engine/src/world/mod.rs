//! The chip engine: made for thousands of chips in a pusher, and for nothing else.
//!
//! - A chip rests on its own, also when it rides on the moving shelf. A resting chip costs
//!   almost nothing until somebody pushes it, takes its support away or loads it.
//! - A tower rests and wakes as a whole (`tie`). Single chips asleep in a tower hold it up when it
//!   should fall.
//! - A resting chip on top of an awake one keeps pressing with the weight it had (`pack`).
//! - Contacts are solved four at a time.
//! - A contact that hardly moved is used again without looking at the shapes.
//!
//! Units: centimetre, second, gram. Soft contacts, small sub-steps, a relax pass, no bounce.
//!
//! One picture (`frame`) is cut in looks, and every look in small steps:
//!
//! | File        | What                                                              |
//! | ----------- | ----------------------------------------------------------------- |
//! | `pairs.rs`  | Who could touch whom?                                             |
//! | `look.rs`   | Where do they touch, who carries whom, and who has to wake?       |
//! | `solve.rs`  | The small steps: contacts push and rub, four at a time.           |
//! | `settle.rs` | Everything goes to its new place, and what got nowhere may rest.  |

mod look;
mod pairs;
mod settle;
mod solve;

pub use look::block_face;

use crate::math::*;
use crate::simd::*;
use crate::touch::*;

/// Half as wide as the chip that all of this was tuned with.
pub const USUAL: f32 = 1.2;
/// Every contact reaches at least this far ahead.
const MARGIN: f32 = 0.02;
/// How fast rocking dies out: this share per second.
const ROCKING: f32 = 2.0;
/// A contact that points up at least this much carries.
const UPRIGHT: f32 = 0.5;
const NONE: u32 = u32::MAX;
/// Chips with more than this many times their weight between them belong together, and that is a
/// tower when somewhere in it `BASE` times is passed on. See `tie`.
const BIND: f32 = 3.0;
const BASE: f32 = 8.0;
pub const GRAVITY: f32 = -981.0;

const MAX_BODIES: u32 = 1 << 20;
const AWAKE: u8 = 255;
const GONE: u8 = 254;

/// What the small steps read and write of a thing, together in memory.
#[derive(Clone, Copy, Default)]
#[repr(C, align(16))]
struct Hot {
    v: [f32; 4],
    w: [f32; 4],
    dp: [f32; 4],
    dr: [f32; 4],
}

#[inline(always)]
fn v(a: [f32; 4]) -> V3 {
    v3(a[0], a[1], a[2])
}
#[inline(always)]
fn r(a: V3) -> [f32; 4] {
    [a.x, a.y, a.z, 0.0]
}

#[derive(Clone, Copy)]
pub struct Body {
    pub pos: V3,
    pub q: Quat,
    ax: V3,
    ay: V3,
    az: V3,
    shape: Shape,
    h: f32,
    e: f32,
    im: f32,
    ii: V3,
    mu: f32,
    radius: f32,
    /// How many times as big as a usual chip. 1 for everything that is not a chip.
    size: f32,
    pub alive: bool,
    pub rests: bool,
    /// What it lies on: 0 the world, else the number of a driven block plus one.
    ride: u8,
    still: f32,
    // Gathered while looking at the contacts of one step.
    next_ride: u8,
    held: bool,
    mixed: bool,
    restless: bool,
    wake: bool,
    just_rested: bool,
    /// Where it stood, and which way its face looked, when it last really moved.
    spot: V3,
    face: V3,
    /// Its place and face on average, over the last moment.
    mean_pos: V3,
    mean_face: V3,
    /// Friction that holds it in place while it rests, per small step.
    grip: f32,
    /// Did it really move since it was woken? If not, it takes a stronger push the next time.
    moved: bool,
    doubt: f32,
    /// Woken because what it lies on moves away under it.
    comes: bool,
    /// While it rests: all pushes from the side in this look, added up.
    push: Option<V3>,
    /// Where it was when pairs were looked for, and how far it may go before that is too old.
    from: V3,
    room: f32,
}

impl Body {
    #[inline(always)]
    fn plate(&self) -> Plate {
        Plate { c: self.pos, ax: self.ax, n: self.ay, az: self.az, shape: self.shape, h: self.h, e: self.e, fixed_face: false }
    }
    fn turn(&mut self) {
        let (x, y, z) = self.q.axes();
        self.ax = x;
        self.ay = y;
        self.az = z;
    }
    /// The inverse inertia in the world: xx, yy, zz, xy, xz, yz.
    #[inline(always)]
    fn inertia(&self) -> [f32; 6] {
        let (a, b, c, i) = (self.ax, self.ay, self.az, self.ii);
        [
            a.x * a.x * i.x + b.x * b.x * i.y + c.x * c.x * i.z,
            a.y * a.y * i.x + b.y * b.y * i.y + c.y * c.y * i.z,
            a.z * a.z * i.x + b.z * b.z * i.y + c.z * c.z * i.z,
            a.x * a.y * i.x + b.x * b.y * i.y + c.x * c.y * i.z,
            a.x * a.z * i.x + b.x * b.z * i.y + c.x * c.z * i.z,
            a.y * a.z * i.x + b.y * b.z * i.y + c.y * c.z * i.z,
        ]
    }
}

/// A box of the machine, always straight. `driven` ones move and can carry chips.
#[derive(Clone, Copy)]
pub struct Block {
    pub c: V3,
    pub h: V3,
    pub v: V3,
    pub mu: f32,
    pub driven: bool,
}

#[derive(Clone, Copy)]
struct Contact {
    a: u32,
    /// A body, or `MAX_BODIES` plus the number of a block.
    b: u32,
    count: u8,
    /// Must be measured again.
    fresh: bool,
    /// Part of a tower.
    tied: bool,
    n: V3,
    ra: [V3; 4],
    rb: [V3; 4],
    sep: [f32; 4],
    l: [f32; 4],
    fa: V3,
    fb: V3,
    rub: V3,
    twist: f32,
    reach: f32,
    mu: f32,
    slip: V3,
    tilt: V3,
    /// What it carried when a side came to rest: one for each side, because they rest and wake on
    /// their own. A resting side compares with this and nothing else. It never gets used to more.
    was: [Felt; 2],
}

/// What a contact does to a resting thing: how hard it presses, where, and which way it pulls.
#[derive(Clone, Copy, Default)]
struct Felt {
    load: f32,
    /// The places of its points, each times what it carries.
    lever: V3,
    pull: V3,
}

impl Contact {
    /// Touching is not enough: does one press on the other?
    #[inline(always)]
    fn carries(&self) -> bool {
        self.l[..self.count as usize].iter().any(|l| *l > 0.0)
    }
    fn felt(&self, side: usize) -> Felt {
        let at = if side == 0 { &self.ra } else { &self.rb };
        let mut f = Felt { load: 0.0, lever: V3::ZERO, pull: self.rub };
        for j in 0..self.count as usize {
            f.load += self.l[j];
            f.lever += at[j] * self.l[j];
        }
        f
    }
}

/// How the work of one picture is cut up.
#[derive(Clone, Copy)]
pub struct Steps {
    /// Times per picture that contacts are looked at.
    pub looks: u32,
    /// Small steps per look.
    pub subs: u32,
}

/// How busy the last picture was.
#[derive(Default, Clone, Copy, Debug)]
pub struct Counts {
    pub awake: u32,
    pub resting: u32,
    pub contacts: u32,
    pub solved: u32,
    pub measured: u32,
}

/// Two things that hit each other. Only for the sound: it changes nothing in the physics.
#[derive(Clone, Copy)]
pub struct Knock {
    pub at: V3,
    /// How fast they came together, cm/s.
    pub speed: f32,
    pub a: u32,
    pub with: With,
}

#[derive(Clone, Copy, PartialEq)]
pub enum With {
    Body(u32),
    Block(u32),
    /// Not from in here: a pin of the board above the shelf (`parts/pins.rs`).
    Pin,
}

/// A contact and its two sides, so most contacts can be skipped without looking them up.
#[derive(Clone, Copy)]
struct Link {
    id: u32,
    a: u32,
    b: u32,
}

pub struct World {
    pub bodies: Vec<Body>,
    pub blocks: Vec<Block>,
    pub steps: Steps,
    /// Off: nothing ever rests. Only for the checks, to see that resting changes nothing.
    pub rest: bool,
    pub counts: Counts,
    /// What hit what in the last picture.
    pub knocks: Vec<Knock>,
    /// Half as wide as the widest chip, and never less than `USUAL`. Set it before the first one is there.
    pub widest: f32,
    /// `BIND` as the speed that load gives one chip in a small step.
    heavy: f32,
    /// For `tie`: the group of every thing, and whether that group is a tower.
    tied: Vec<u32>,
    base: Vec<bool>,
    hot: Vec<Hot>,
    awake: Vec<u32>,
    riders: Vec<u32>,
    /// Resting things whose support moves.
    carried: Vec<u32>,
    /// Resting things that something fast is about to hit.
    hit: Vec<u32>,
    contacts: Vec<Contact>,
    free: Vec<u32>,
    live: Vec<Link>,
    /// Per thing: AWAKE, GONE, or the ground it rests on. Small, so it is quick to go through.
    state: Vec<u8>,
    /// Places of things that are gone. Theirs can be used again once no contact names them.
    leaving: Vec<u32>,
    vacant: Vec<u32>,
    fours: Vec<solve::Four>,
    rows: Vec<solve::Row>,
    /// Per thing: what all its contacts together do to its speed in one small step.
    carry: Vec<[V3; 2]>,
    colours: Vec<Vec<u32>>,
    used: Vec<u64>,
    stale: bool,
    // Reused lists.
    bounds: Vec<pairs::Bounds>,
    table: Vec<(u64, u32)>,
    cell_start: Vec<u32>,
    cell_items: Vec<u32>,
    big: Vec<u32>,
}

impl World {
    pub fn new(steps: Steps) -> World {
        World {
            bodies: vec![],
            blocks: vec![],
            steps,
            rest: true,
            counts: Counts::default(),
            knocks: vec![],
            widest: USUAL,
            heavy: 0.0,
            tied: vec![],
            base: vec![],
            hot: vec![],
            awake: vec![],
            riders: vec![],
            carried: vec![],
            hit: vec![],
            contacts: vec![],
            free: vec![],
            live: vec![],
            state: vec![],
            leaving: vec![],
            vacant: vec![],
            fours: vec![],
            rows: vec![],
            carry: vec![],
            colours: (0..65).map(|_| vec![]).collect(),
            used: vec![],
            stale: true,
            bounds: vec![],
            table: vec![],
            cell_start: vec![],
            cell_items: vec![],
            big: vec![],
        }
    }

    /// `h` is half its thickness. Gives back its place, which may be that of something that is gone.
    #[allow(clippy::too_many_arguments)]
    pub fn add_chip(&mut self, radius: f32, h: f32, bevel: f32, density: f32, mu: f32, pos: V3, q: Quat) -> usize {
        let m = std::f32::consts::PI * radius * radius * 2.0 * h * density;
        let side = m * (3.0 * radius * radius + 4.0 * h * h) / 12.0;
        let i = self.add(Shape::Disc(radius - bevel), h, bevel, m, v3(side, 0.5 * m * radius * radius, side), mu, pos, q);
        self.bodies[i].size = radius / USUAL;
        i
    }

    /// `h` is half its size.
    pub fn add_card(&mut self, h: V3, density: f32, mu: f32, pos: V3, q: Quat) -> usize {
        self.add_box(h, h.y, density, mu, pos, q)
    }

    /// The same with straight sides, when its edges are less round (`e`) than half its thickness.
    pub fn add_box(&mut self, h: V3, e: f32, density: f32, mu: f32, pos: V3, q: Quat) -> usize {
        let m = 8.0 * h.x * h.y * h.z * density;
        let i = v3(h.y * h.y + h.z * h.z, h.x * h.x + h.z * h.z, h.x * h.x + h.y * h.y) * (m / 3.0);
        self.add(Shape::Rect(h.x - e, h.z - e), h.y, e, m, i, mu, pos, q)
    }

    #[allow(clippy::too_many_arguments)]
    fn add(&mut self, shape: Shape, h: f32, e: f32, m: f32, i: V3, mu: f32, pos: V3, q: Quat) -> usize {
        let mut b = Body {
            pos,
            q,
            ax: V3::ZERO,
            ay: V3::ZERO,
            az: V3::ZERO,
            shape,
            h,
            e,
            im: 1.0 / m,
            ii: v3(1.0 / i.x, 1.0 / i.y, 1.0 / i.z),
            mu,
            radius: 0.0,
            size: 1.0,
            alive: true,
            rests: false,
            ride: 0,
            still: 0.0,
            next_ride: 0,
            held: false,
            mixed: false,
            restless: false,
            wake: false,
            just_rested: false,
            spot: pos,
            face: V3::ZERO,
            mean_pos: pos,
            mean_face: V3::ZERO,
            grip: 0.0,
            moved: true,
            doubt: 1.0,
            comes: false,
            push: None,
            from: pos,
            room: 0.0,
        };
        b.turn();
        b.radius = b.plate().radius();
        self.stale = true;
        if let Some(i) = self.vacant.pop() {
            let i = i as usize;
            self.bodies[i] = b;
            self.hot[i] = Hot::default();
            self.state[i] = AWAKE;
            return i;
        }
        self.bodies.push(b);
        self.hot.push(Hot::default());
        self.state.push(AWAKE);
        self.bodies.len() - 1
    }

    /// The place that the next new thing gets.
    pub fn next(&self) -> usize {
        self.vacant.last().map_or(self.bodies.len(), |i| *i as usize)
    }

    /// Its speed and its spin.
    pub fn motion(&self, i: usize) -> (V3, V3) {
        (v(self.hot[i].v), v(self.hot[i].w))
    }

    /// Sets how fast it goes and spins.
    pub fn kick(&mut self, i: usize, to: V3, spin: V3) {
        self.hot[i].v = r(to);
        self.hot[i].w = r(spin);
        self.bodies[i].wake = false;
        self.bodies[i].rests = false;
        self.bodies[i].still = 0.0;
        self.state[i] = AWAKE;
        self.stale = true;
    }

    /// Takes something out for a while, before it has touched anything. It keeps its place, and somebody
    /// else moves it (`lead`) until `let_go`.
    pub fn lift(&mut self, i: usize) {
        self.bodies[i].alive = false;
        self.state[i] = GONE;
        self.stale = true;
    }
    pub fn lead(&mut self, i: usize, pos: V3, q: Quat, speed: V3, spin: V3) {
        let b = &mut self.bodies[i];
        b.pos = pos;
        b.q = q;
        b.turn();
        self.hot[i].v = r(speed);
        self.hot[i].w = r(spin);
    }
    /// And back in, where it is and as fast as it goes.
    pub fn let_go(&mut self, i: usize) {
        let b = &mut self.bodies[i];
        b.alive = true;
        b.spot = b.pos;
        b.mean_pos = b.pos;
        self.state[i] = AWAKE;
        self.stale = true;
    }

    pub fn remove(&mut self, i: usize) {
        if self.state[i] == GONE {
            return;
        }
        self.bodies[i].alive = false;
        self.state[i] = GONE;
        self.leaving.push(i as u32);
        self.stale = true;
    }

    /// For the checks: the state of one thing and all its contacts.
    pub fn about(&self, i: u32) -> String {
        let b = &self.bodies[i as usize];
        let h = &self.hot[i as usize];
        let mut s = format!(
            "{} y {:.4} v {:.3} {:.3} {:.3} w {:.2} {:.2} {:.2} still {:.3} held {}",
            if b.rests { "rests" } else { "awake" },
            b.pos.y,
            h.v[0],
            h.v[1],
            h.v[2],
            h.w[0],
            h.w[1],
            h.w[2],
            b.still,
            b.held
        );
        for k in self.live.iter().filter(|k| k.a == i || k.b == i) {
            let c = &self.contacts[k.id as usize];
            let o = if k.a == i { k.b } else { k.a };
            let n = c.count as usize;
            let other = if o >= MAX_BODIES { format!("block {}", o - MAX_BODIES) } else { format!("{o}{}", if self.bodies[o as usize].rests { "r" } else { "" }) };
            s += &format!("\n      with {other}: n {:.2} {:.2} {:.2} rub {:.2} {:.2} {:.2} sep {:.4?} l {:.3?}", c.n.x, c.n.y, c.n.z, c.rub.x, c.rub.y, c.rub.z, &c.sep[..n], &c.l[..n]);
        }
        s
    }

    /// One picture of `dt` seconds.
    pub fn frame(&mut self, dt: f32) {
        let look_dt = dt / self.steps.looks as f32;
        let h = look_dt / self.steps.subs as f32;
        self.stale = true;
        self.knocks.clear();
        self.heavy = -GRAVITY * h * BIND;
        self.tie();
        for _ in 0..self.steps.looks {
            if self.stale {
                self.find_pairs(dt);
            }
            let heard = self.knocks.len();
            self.look(look_dt);
            self.brace(look_dt, heard);

            let n = self.bodies.len();
            self.awake.clear();
            self.riders.clear();
            for i in 0..n {
                match self.state[i] {
                    // Resting on the table: its place in `hot` was cleared when it came to rest.
                    0 | GONE => {}
                    AWAKE => {
                        self.hot[i].dp = [0.0; 4];
                        self.hot[i].dr = [0.0; 4];
                        self.awake.push(i as u32);
                    }
                    ride => {
                        self.hot[i] = Hot { v: r(self.blocks[ride as usize - 1].v), ..Hot::default() };
                        self.riders.push(i as u32);
                    }
                }
            }
            // The machine and one empty place come after the bodies.
            self.hot.truncate(n);
            for s in &self.blocks {
                self.hot.push(Hot { v: r(s.v), ..Hot::default() });
            }
            self.hot.push(Hot::default());

            self.pack(h);
            self.small_steps(h);
            self.unpack(h);
            self.settle(look_dt);
            for &i in &self.riders {
                let b = &mut self.bodies[i as usize];
                b.pos += v(self.hot[i as usize].dp);
            }
            for s in &mut self.blocks {
                s.c += s.v * look_dt;
            }
            for &i in &self.awake {
                let b = &self.bodies[i as usize];
                self.stale |= (b.pos - b.from).len2() > b.room * b.room;
            }
        }
        // Only bodies stay, so a new chip gets the next place.
        self.hot.truncate(self.bodies.len());
        self.counts.awake = self.awake.len() as u32;
        self.counts.resting = self.state.iter().filter(|s| **s < GONE).count() as u32;
    }
}
