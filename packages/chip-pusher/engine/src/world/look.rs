//! Where do things touch, who carries whom, which chips form a tower, and who has to wake?

use super::*;

/// Movement between two things after which their contact is measured again.
const REUSE: f32 = 0.008;
/// Faster than this (cm/s) is a hit.
const HIT: f32 = 6.0;
/// A chip that was woken gets this long to show that it really moves.
const TRY_FOR: f32 = 0.035;
/// Two things that come together at least this fast (cm/s) make a sound.
const HEARD: f32 = 12.0;
/// More than this in one picture is noise to an ear, and work for nothing.
const MOST_KNOCKS: usize = 48;

/// The side of a block that a plate touches: the one it has to go the least far to get out of.
#[inline(always)]
pub fn block_face(s: &Block, p: &Plate) -> Plate {
    let d = p.c - s.c;
    let (x, y, z) = (v3(1.0, 0.0, 0.0), v3(0.0, 1.0, 0.0), v3(0.0, 0.0, 1.0));
    let gx = d.x.abs() - s.h.x - p.reach(x);
    let gy = d.y.abs() - s.h.y - p.reach(y);
    let gz = d.z.abs() - s.h.z - p.reach(z);
    let (n, ax, az, hx, hz, h) = if gy >= gx && gy >= gz {
        (if d.y >= 0.0 { y } else { -y }, x, z, s.h.x, s.h.z, s.h.y)
    } else if gx >= gz {
        (if d.x >= 0.0 { x } else { -x }, y, z, s.h.y, s.h.z, s.h.x)
    } else {
        (if d.z >= 0.0 { z } else { -z }, x, y, s.h.x, s.h.y, s.h.z)
    };
    Plate { c: s.c + n * h, ax, n, az, shape: Shape::Rect(hx, hz), h: 0.0, e: 0.0, fixed_face: true }
}

fn measure(c: &mut Contact, bodies: &[Body], blocks: &[Block], hot: &[Hot], dt: f32, f: &mut Found) {
    let a = &bodies[c.a as usize];
    let pa = a.plate();
    let fast = |i: u32| {
        let (h, b) = (&hot[i as usize], &bodies[i as usize]);
        if b.rests {
            0.0
        } else {
            v(h.v).len() + v(h.w).len() * b.radius
        }
    };
    let cb;
    if c.b < MAX_BODIES {
        let b = &bodies[c.b as usize];
        cb = b.pos;
        collide(&pa, &b.plate(), MARGIN + (fast(c.a) + fast(c.b)) * dt, f);
    } else {
        let s = &blocks[(c.b - MAX_BODIES) as usize];
        cb = s.c;
        collide(&pa, &block_face(s, &pa), MARGIN + (fast(c.a) + s.v.len()) * dt, f);
    }
    let old = *c;
    c.fresh = false;
    c.slip = V3::ZERO;
    c.tilt = V3::ZERO;
    c.count = f.count as u8;
    if f.count == 0 {
        return;
    }
    let same = old.count > 0 && old.n.dot(f.n) > 0.9;
    // The direction follows within a few looks, it does not snap.
    c.n = if same { (old.n * 0.6 + f.n * 0.4).norm_or(f.n) } else { f.n };
    let mut used = [false; 4];
    for i in 0..f.count {
        let h = f.hits[i];
        c.ra[i] = h.p - a.pos;
        c.rb[i] = h.p - cb;
        c.sep[i] = h.sep;
        c.l[i] = 0.0;
        if same {
            let (mut best, mut at) = (0.12, 9);
            for (j, used) in used.iter().enumerate().take(old.count as usize) {
                let d = (old.ra[j] - c.ra[i]).len2();
                if !used && d < best {
                    best = d;
                    at = j;
                }
            }
            if at < 9 {
                used[at] = true;
                c.l[i] = old.l[at];
            }
        }
    }
    if same {
        // Points that moved too far to be recognised: what they carried is shared, not lost.
        let had: f32 = old.l[..old.count as usize].iter().sum();
        let kept: f32 = c.l[..f.count].iter().sum();
        let new = (0..f.count).filter(|i| c.l[*i] == 0.0).count();
        if had > kept * 1.001 && new > 0 {
            let part = (had - kept) / new as f32;
            for i in 0..f.count {
                if c.l[i] == 0.0 && c.sep[i] < 0.004 {
                    c.l[i] = part;
                }
            }
        }
    }
    // Friction works where the weight presses. Points that only come close, or hang above the
    // table on the far side of a chip that lands on its rim, have no say in it: with the plain
    // middle of all points a falling chip was held at its heart and stuck where it landed.
    let low = c.sep[..f.count].iter().cloned().fold(f32::MAX, f32::min);
    let total: f32 = c.l[..f.count].iter().sum();
    let mut w = [0.0f32; 4];
    let mut all = 0.0;
    for i in 0..f.count {
        let off = (c.sep[i] - low) * (1.0 / 0.003);
        let close = 1.0 / (1.0 + off * off * off * off);
        w[i] = if total > 0.0 { c.l[i] / total + 0.05 * close } else { close };
        all += w[i];
    }
    c.fa = V3::ZERO;
    for i in 0..f.count {
        w[i] /= all;
        c.fa += c.ra[i] * w[i];
    }
    c.fb = c.fa + a.pos - cb;
    c.reach = 0.0;
    for i in 0..f.count {
        c.reach += (c.ra[i] - c.fa).len() * w[i];
    }
    if !same {
        c.rub = V3::ZERO;
        c.twist = 0.0;
    }
}

/// Do these two come together in this look, and how fast? Nothing presses yet, so it is a first touch.
#[inline(always)]
fn knock(c: &Contact, bodies: &[Body], blocks: &[Block], hot: &[Hot], dt: f32) -> Option<Knock> {
    let (mut low, mut at) = (f32::MAX, 0);
    for j in 0..c.count as usize {
        if c.sep[j] < low {
            low = c.sep[j];
            at = j;
        }
    }
    let a = &hot[c.a as usize];
    let mut along = v(a.v) + v(a.w).cross(c.ra[at]);
    let with = if c.b < MAX_BODIES {
        let b = &hot[c.b as usize];
        along -= v(b.v) + v(b.w).cross(c.rb[at]);
        With::Body(c.b)
    } else {
        along -= blocks[(c.b - MAX_BODIES) as usize].v;
        With::Block(c.b - MAX_BODIES)
    };
    let speed = -along.dot(c.n);
    if speed < HEARD || low > speed * dt {
        return None;
    }
    Some(Knock { at: bodies[c.a as usize].pos + c.ra[at], speed, a: c.a, with })
}

impl World {
    /// Which chips form a tower? Those that pass a heavy load on to each other, with a really heavy one
    /// somewhere among them. Once a picture is enough. Loose piles never get there, so in a pile
    /// every chip still rests on its own.
    pub(super) fn tie(&mut self) {
        let World { bodies, contacts, live, state, tied, base, heavy, .. } = self;
        let n = bodies.len();
        tied.clear();
        tied.extend(0..n as u32);
        base.clear();
        base.resize(n, false);
        fn root(t: &mut [u32], mut i: u32) -> u32 {
            while t[i as usize] != i {
                t[i as usize] = t[t[i as usize] as usize];
                i = t[i as usize];
            }
            i
        }
        let most = *heavy * BASE / BIND;
        for k in live.iter() {
            let c = &mut contacts[k.id as usize];
            c.tied = false;
            // Only what lies on something: a row that is jammed sideways is no tower.
            if k.b >= MAX_BODIES || c.n.y.abs() < 0.9 || state[k.a as usize] == GONE || state[k.b as usize] == GONE {
                continue;
            }
            // Against the weight of the heaviest of the two: one big chip on a small one is no tower.
            let (a, b) = (&bodies[k.a as usize], &bodies[k.b as usize]);
            let im = if a.size == b.size { a.im } else { a.im.min(b.im) };
            let push = c.l[..c.count as usize].iter().sum::<f32>() * im;
            if push > *heavy {
                c.tied = true;
                let (a, b) = (root(tied, k.a), root(tied, k.b));
                let big = base[a as usize] || base[b as usize] || push > most;
                let (a, b) = (a.min(b), a.max(b));
                tied[b as usize] = a;
                base[a as usize] = big;
            }
        }
        for k in live.iter() {
            let c = &mut contacts[k.id as usize];
            if c.tied {
                c.tied = base[root(tied, k.a) as usize];
            }
        }
    }

    /// Who wakes takes others along, at the same moment. What really moves takes everything that lies
    /// on it: one layer per look would shear a tower a little with every push. And chips with a heavy
    /// load between them wake together, whatever the reason, so a tower is awake or asleep as a whole.
    fn rise(&mut self) {
        let World { bodies, contacts, live, state, carried, .. } = self;
        carried.clear();
        carried.extend((0..bodies.len()).filter(|i| state[*i] < GONE && bodies[*i].wake).map(|i| i as u32));
        if carried.is_empty() {
            return;
        }
        // Who takes along whom, among the resting. The last bit says: only when it really moves.
        let n = bodies.len();
        let mut start = vec![0u32; n + 1];
        let mut on: Vec<(u32, u32)> = vec![];
        for k in live.iter() {
            if k.b < MAX_BODIES && state[k.a as usize] < GONE && state[k.b as usize] < GONE {
                let c = &contacts[k.id as usize];
                let sum: f32 = c.l[..c.count as usize].iter().sum();
                if sum <= 0.0 {
                    continue;
                }
                if c.tied {
                    on.push((k.a, k.b << 1));
                    on.push((k.b, k.a << 1));
                    start[k.a as usize + 1] += 1;
                    start[k.b as usize + 1] += 1;
                } else if c.n.y.abs() > UPRIGHT {
                    let (low, high) = if c.n.y > 0.0 { (k.b, k.a) } else { (k.a, k.b) };
                    on.push((low, high << 1 | 1));
                    start[low as usize + 1] += 1;
                }
            }
        }
        for i in 0..n {
            start[i + 1] += start[i];
        }
        let mut upper = vec![0u32; on.len()];
        let mut fill = start.clone();
        for (from, to) in on {
            upper[fill[from as usize] as usize] = to;
            fill[from as usize] += 1;
        }
        while let Some(i) = carried.pop() {
            let comes = bodies[i as usize].comes;
            for &u in &upper[start[i as usize] as usize..start[i as usize + 1] as usize] {
                if u & 1 == 1 && !comes {
                    continue;
                }
                let b = &mut bodies[(u >> 1) as usize];
                if !b.wake || (comes && !b.comes) {
                    b.wake = true;
                    b.comes |= comes;
                    carried.push(u >> 1);
                }
            }
        }
    }

    /// Looks at every contact of something that is awake, and decides who stays awake.
    pub(super) fn look(&mut self, dt: f32) {
        self.rise();
        let World { bodies, blocks, contacts, hot, live, colours, used, counts, state, hit, knocks, .. } = self;
        let n = bodies.len();
        for i in 0..n {
            // What is gone stays gone, also when somebody that leaned on it calls.
            if state[i] == GONE || (state[i] != AWAKE && !bodies[i].wake) {
                continue;
            }
            let b = &mut bodies[i];
            b.held = false;
            b.mixed = false;
            b.restless = false;
            b.next_ride = 0;
            if b.wake {
                b.wake = false;
                if b.rests {
                    b.rests = false;
                    b.moved = false;
                    b.spot = b.pos;
                    b.face = b.ay;
                    b.mean_pos = b.pos;
                    b.mean_face = b.ay;
                    state[i] = AWAKE;
                    // Not moving yet. If nothing comes of it, it may rest again soon.
                    b.still = if b.comes { 0.0 } else { settle::REST_AFTER - TRY_FOR };
                    b.comes = false;
                }
            }
        }
        for c in colours.iter_mut() {
            c.clear();
        }
        used.clear();
        used.resize(n, 0);
        counts.contacts = live.len() as u32;
        counts.solved = 0;
        counts.measured = 0;
        let mut f = Found::new();
        hit.clear();
        for &Link { id, a, b } in live.iter() {
            let (ia, ib) = (a as usize, b as usize);
            let block = b >= MAX_BODIES;
            let sa = state[ia];
            let ra = sa != AWAKE;
            // The ground of the other side, and whether it can move by itself.
            let (rb, ground) = if block {
                let k = ib - MAX_BODIES as usize;
                (true, if blocks[k].driven { k as u8 + 1 } else { 0 })
            } else {
                let s = state[ib];
                (s != AWAKE, if s == AWAKE { bodies[ib].ride } else { s })
            };
            if ra && rb && sa == ground {
                continue;
            }
            let c = &mut contacts[id as usize];
            if ra && rb {
                // Both still, but on different ground: the shelf moves one towards the other.
                measure(c, bodies, blocks, hot, dt, &mut f);
                counts.measured += 1;
                if c.count > 0 && f.lowest() < 0.006 {
                    bodies[ia].wake = true;
                    if !block {
                        bodies[ib].wake = true;
                    }
                }
                c.fresh = true;
                continue;
            }
            let leaned = (ra || rb) && c.carries();
            if c.fresh || c.count == 0 || c.slip.len2() > REUSE * REUSE || c.tilt.len2() > 0.004 * 0.004 {
                measure(c, bodies, blocks, hot, dt, &mut f);
                counts.measured += 1;
            }
            if c.count == 0 {
                // It let go: the other side may have lost its support.
                if leaned {
                    bodies[ia].wake |= ra;
                    if !block {
                        bodies[ib].wake |= rb;
                    }
                }
                continue;
            }
            if knocks.len() < MOST_KNOCKS && !c.carries() {
                knocks.extend(knock(c, bodies, blocks, hot, dt));
            }
            // Something fast is about to hit a resting chip: it wakes now, so it can give way.
            if (ra != rb) && !block {
                let (fast, calm) = if ra { (ib, ia) } else { (ia, ib) };
                let towards = v(hot[ia].v).dot(c.n) - v(hot[ib].v).dot(c.n);
                if towards < -HIT || v(hot[fast].w).len2() * bodies[fast].radius * bodies[fast].radius > 4.0 * HIT * HIT {
                    hit.push(calm as u32);
                }
            }
            // What really moves takes along what lies on it.
            if !block && ra != rb {
                let (high, low) = if ra { (ia, ib) } else { (ib, ia) };
                if (if ra { c.n.y } else { -c.n.y }) > UPRIGHT && bodies[low].moved {
                    bodies[high].wake = true;
                    bodies[high].comes = true;
                } else if c.tied {
                    // They became part of a tower: from now on they belong together.
                    bodies[high].wake = true;
                    bodies[low].wake = true;
                }
            }
            // Who carries whom?
            if c.n.y > 0.5 {
                let b = &mut bodies[ia];
                b.held = true;
                b.next_ride = b.next_ride.max(ground);
            } else if c.n.y < -0.5 && !block {
                let g = bodies[ia].ride;
                let b = &mut bodies[ib];
                b.held = true;
                b.next_ride = b.next_ride.max(g);
            }
            let same = bodies[ia].ride == ground;
            if !same {
                bodies[ia].mixed = true;
            }
            if !block {
                if !same {
                    bodies[ib].mixed = true;
                }
                // A neighbour that moves right now.
                if !ra && bodies[ia].still == 0.0 {
                    bodies[ib].restless = true;
                }
                if !rb && bodies[ib].still == 0.0 {
                    bodies[ia].restless = true;
                }
            }
            counts.solved += 1;
            // A colour that neither side has: contacts of one colour can be solved together.
            let taken = (if ra { 0 } else { used[ia] }) | (if rb { 0 } else { used[ib] });
            let colour = (!taken).trailing_zeros() as usize;
            if colour < 64 {
                if !ra {
                    used[ia] |= 1 << colour;
                }
                if !rb {
                    used[ib] |= 1 << colour;
                }
            }
            colours[colour.min(64)].push(id);
        }
    }

    /// Wakes what is about to be hit, and looks again so that it already gives way in this look.
    /// `heard`: how many knocks there were before this look, because looking again hears them again.
    pub(super) fn brace(&mut self, dt: f32, heard: usize) {
        if self.hit.is_empty() {
            return;
        }
        // Also what touches those, or they would be hit against a wall.
        for i in 0..self.hit.len() {
            self.bodies[self.hit[i] as usize].wake = true;
        }
        for k in &self.live {
            if k.b < MAX_BODIES && self.state[k.a as usize] < GONE && self.state[k.b as usize] < GONE && self.contacts[k.id as usize].count > 0 {
                if self.hit.contains(&k.a) {
                    self.bodies[k.b as usize].wake = true;
                } else if self.hit.contains(&k.b) {
                    self.bodies[k.a as usize].wake = true;
                }
            }
        }
        self.knocks.truncate(heard);
        self.look(dt);
        self.hit.clear();
    }
}
