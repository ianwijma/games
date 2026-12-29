//! The small steps: contacts push things apart and rub over each other, four contacts at a time.

use super::*;

const PUSH_OUT: f32 = 12.0;
const SLOP: f32 = 0.002;
/// Contact stiffness, as a share of how often the small steps come. Stiffer makes towers walk or fall.
const STIFF: f32 = 0.125;

// What wakes a resting chip.
/// A push from the side and a drag, as a share of what its own friction can hold.
const SIDE: f32 = 0.95;
const DRAG: f32 = 0.6;
/// How fast (cm/s) something has to move over it before its drag counts.
const MOVES: f32 = 0.1;
/// Weight on top: the share of the load that may change, on top of its own weight.
const LOAD: f32 = 0.5;
/// How often that may double when waking up led to nothing.
const DOUBT: f32 = 2.0;
/// How far the middle of that load may move, as a share of the radius.
const SHIFT: f32 = 0.5;

/// One point of four contacts.
#[derive(Clone, Copy)]
pub(super) struct Row {
    xa: W3,
    xb: W3,
    ia: W3,
    ib: W3,
    sep: F4,
    m: F4,
    l: F4,
}

/// Four contacts that share no moving thing.
#[derive(Clone, Copy)]
pub(super) struct Four {
    a: [u32; 4],
    b: [u32; 4],
    id: [u32; 4],
    /// How many rows, one after the other in the list of rows.
    rows: usize,
    n: W3,
    t1: W3,
    t2: W3,
    ima: F4,
    imb: F4,
    lim: F4,
    reach: F4,
    rate: F4,
    ms: F4,
    is: F4,
    j1a: W3,
    j1b: W3,
    j2a: W3,
    j2b: W3,
    i1a: W3,
    i1b: W3,
    i2a: W3,
    i2b: W3,
    ina: W3,
    inb: W3,
    m1: F4,
    m2: F4,
    mt: F4,
    l1: F4,
    l2: F4,
    lt: F4,
}

#[inline(always)]
unsafe fn pick(hot: *const Hot, i: &[u32; 4], part: usize) -> W3 {
    let p = |k: usize| F4::load((hot.add(i[k] as usize) as *const f32).add(part * 4));
    let (x, y, z, _) = turn(p(0), p(1), p(2), p(3));
    W3 { x, y, z }
}
#[inline(always)]
unsafe fn put(hot: *mut Hot, i: &[u32; 4], part: usize, v: W3) {
    let (a, b, c, d) = turn(v.x, v.y, v.z, F4::all(0.0));
    for (k, r) in [a, b, c, d].into_iter().enumerate() {
        r.store((hot.add(i[k] as usize) as *mut f32).add(part * 4));
    }
}

/// Starts from what every contact pressed before.
fn warm(fours: &[Four], mut rows: &[Row], hot: &mut [Hot]) {
    let h = hot.as_mut_ptr();
    for g in fours {
        let (mine, rest) = rows.split_at(g.rows);
        rows = rest;
        // Every index comes from `pack`, which only gives out places inside `hot`.
        unsafe {
            let (mut va, mut wa, mut vb, mut wb) = (pick(h, &g.a, 0), pick(h, &g.a, 1), pick(h, &g.b, 0), pick(h, &g.b, 1));
            let mut sum = F4::all(0.0);
            for r in mine {
                sum = sum + r.l;
                wa = wa.plus(r.ia, r.l);
                wb = wb.minus(r.ib, r.l);
            }
            let p = g.n.times(sum).plus(g.t1, g.l1).plus(g.t2, g.l2);
            va = va.plus(p, g.ima);
            vb = vb.minus(p, g.imb);
            wa = wa.plus(g.i1a, g.l1).plus(g.i2a, g.l2).plus(g.ina, g.lt);
            wb = wb.minus(g.i1b, g.l1).minus(g.i2b, g.l2).minus(g.inb, g.lt);
            put(h, &g.a, 0, va);
            put(h, &g.a, 1, wa);
            put(h, &g.b, 0, vb);
            put(h, &g.b, 1, wb);
        }
    }
}

fn solve<const PUSH: bool>(fours: &mut [Four], mut rows: &mut [Row], hot: &mut [Hot], h: f32) {
    let ih = F4::all(1.0 / h);
    let (zero, one, slop, most) = (F4::all(0.0), F4::all(1.0), F4::all(SLOP), F4::all(-PUSH_OUT));
    let hp = hot.as_mut_ptr();
    for g in fours {
        let (mine, rest) = rows.split_at_mut(g.rows);
        rows = rest;
        // As in `warm`: every index lies inside `hot`.
        unsafe {
            let (mut va, mut wa, mut vb, mut wb) = (pick(hp, &g.a, 0), pick(hp, &g.a, 1), pick(hp, &g.b, 0), pick(hp, &g.b, 1));
            let dp = pick(hp, &g.a, 2) - pick(hp, &g.b, 2);
            let (dra, drb) = (pick(hp, &g.a, 3), pick(hp, &g.b, 3));
            // In the push pass friction goes first and the hard contact last, in the relax pass
            // the other way round. An impact ends in the relax pass: with friction before it, a
            // chip that lands on its rim would get no grip at all.
            macro_rules! friction {
                () => {
                    let mut sum = zero;
                    for r in mine.iter() {
                        sum = sum + r.l;
                    }
                    let lim = g.lim * sum;
                    let dv = va - vb;
                    let s1 = g.l1 - g.m1 * (dv.dot(g.t1) + wa.dot(g.j1a) - wb.dot(g.j1b));
                    let s2 = g.l2 - g.m2 * (dv.dot(g.t2) + wa.dot(g.j2a) - wb.dot(g.j2b));
                    let k = one.min(lim.over((s1 * s1 + s2 * s2).sqrt() + F4::all(1e-12)));
                    let (s1, s2) = (s1 * k, s2 * k);
                    let (d1, d2) = (s1 - g.l1, s2 - g.l2);
                    g.l1 = s1;
                    g.l2 = s2;
                    let most_t = lim * g.reach;
                    let st = (g.lt - g.mt * (wa - wb).dot(g.n)).min(most_t).max(zero - most_t);
                    let dt = st - g.lt;
                    g.lt = st;
                    let p = g.t1.times(d1).plus(g.t2, d2);
                    va = va.plus(p, g.ima);
                    vb = vb.minus(p, g.imb);
                    wa = wa.plus(g.i1a, d1).plus(g.i2a, d2).plus(g.ina, dt);
                    wb = wb.minus(g.i1b, d1).minus(g.i2b, d2).minus(g.inb, dt);
                };
            }
            if PUSH {
                friction!();
            }

            let moved = dp.dot(g.n);
            for r in mine.iter_mut() {
                let sep = r.sep + moved + dra.dot(r.xa) - drb.dot(r.xb);
                let vn = (va - vb).dot(g.n) + wa.dot(r.xa) - wb.dot(r.xb);
                let l = if PUSH {
                    let soft = ((sep + slop).min(zero) * g.rate).max(most);
                    let bias = sep.if_pos(sep * ih, soft);
                    r.l - r.m * sep.if_pos(one, g.ms) * (vn + bias) - sep.if_pos(zero, g.is) * r.l
                } else {
                    r.l - r.m * (vn + sep.if_pos(sep * ih, zero))
                };
                let l = l.max(zero);
                let d = l - r.l;
                r.l = l;
                let q = g.n.times(d);
                va = va.plus(q, g.ima);
                vb = vb.minus(q, g.imb);
                wa = wa.plus(r.ia, d);
                wb = wb.minus(r.ib, d);
            }
            if !PUSH {
                friction!();
            }
            put(hp, &g.a, 0, va);
            put(hp, &g.a, 1, wa);
            put(hp, &g.b, 0, vb);
            put(hp, &g.b, 1, wb);
        }
    }
}

impl World {
    /// Packs the contacts by four and works out everything that stays the same in the small steps.
    pub(super) fn pack(&mut self, h: f32) {
        let soft = |hz: f32| {
            let (z, w) = (10.0, 2.0 * std::f32::consts::PI * hz);
            let a1 = 2.0 * z + h * w;
            let a2 = h * w * a1;
            let a3 = 1.0 / (1.0 + a2);
            (w / a1, a2 * a3, a3)
        };
        let hertz = STIFF / h;
        let (soft_a, soft_b) = (soft(hertz), soft(hertz * 2.0));
        let World { bodies, contacts, colours, fours, rows: all_rows, hot, .. } = self;
        let first_block = bodies.len();
        let nobody = hot.len() as u32 - 1;
        fours.clear();
        all_rows.clear();
        for (k, list) in colours.iter_mut().enumerate() {
            // Contacts with as many points go together, so no lane does empty work.
            list.sort_by_key(|c| std::cmp::Reverse(contacts[*c as usize].count));
            // Too many neighbours for the colours: one by one.
            let width = if k == 64 { 1 } else { 4 };
            for ids in list.chunks(width) {
                let (mut a, mut b, mut id) = ([nobody; 4], [nobody; 4], [NONE; 4]);
                let mut rows = 0;
                let mut n = [v3(0.0, 1.0, 0.0); 4];
                let (mut fa, mut fb, mut rub) = ([V3::ZERO; 4], [V3::ZERO; 4], [V3::ZERO; 4]);
                let (mut ima, mut imb, mut mu, mut reach, mut lt) = ([0.0; 4], [0.0; 4], [0.0; 4], [0.0; 4], [0.0; 4]);
                let (mut rate, mut ms, mut is) = ([0.0; 4], [0.0; 4], [0.0; 4]);
                let (mut ja, mut jb) = ([[0.0f32; 4]; 6], [[0.0f32; 4]; 6]);
                let (mut ra, mut rb) = ([[V3::ZERO; 4]; 4], [[V3::ZERO; 4]; 4]);
                let (mut sep, mut l, mut on) = ([[1.0f32; 4]; 4], [[0.0f32; 4]; 4], [[0.0f32; 4]; 4]);
                for (i, &c) in ids.iter().enumerate() {
                    let k = &contacts[c as usize];
                    id[i] = c;
                    a[i] = k.a;
                    n[i] = k.n;
                    fa[i] = k.fa;
                    fb[i] = k.fb;
                    rub[i] = k.rub;
                    mu[i] = k.mu;
                    reach[i] = k.reach;
                    lt[i] = k.twist;
                    rows = rows.max(k.count as usize);
                    let p = &bodies[k.a as usize];
                    if !p.rests {
                        ima[i] = p.im;
                        let m = p.inertia();
                        for q in 0..6 {
                            ja[q][i] = m[q];
                        }
                    }
                    let mut s = soft_a;
                    if k.b < MAX_BODIES {
                        b[i] = k.b;
                        let p = &bodies[k.b as usize];
                        if !p.rests {
                            imb[i] = p.im;
                            let m = p.inertia();
                            for q in 0..6 {
                                jb[q][i] = m[q];
                            }
                        }
                    } else {
                        b[i] = (first_block + (k.b - MAX_BODIES) as usize) as u32;
                        s = soft_b;
                    }
                    (rate[i], ms[i], is[i]) = s;
                    // A resting chip on top of one that is awake. The solver sees it as a rock that hangs
                    // there: it would take its weight off what is under it, and without weight there is
                    // no grip. A tower smeared out like that, layer by layer. So it keeps pressing with
                    // what it carried when it came to rest, until what is under it moves and wakes it.
                    let hangs = k.b < MAX_BODIES && (bodies[k.a as usize].rests && k.n.y > UPRIGHT || bodies[k.b as usize].rests && k.n.y < -UPRIGHT);
                    if hangs {
                        is[i] = 0.0;
                    }
                    for j in 0..k.count as usize {
                        ra[j][i] = k.ra[j];
                        rb[j][i] = k.rb[j];
                        sep[j][i] = k.sep[j];
                        l[j][i] = k.l[j];
                        on[j][i] = if hangs { 0.0 } else { 1.0 };
                    }
                }
                let sym = |m: &[[f32; 4]; 6]| [F4::of(m[0]), F4::of(m[1]), F4::of(m[2]), F4::of(m[3]), F4::of(m[4]), F4::of(m[5])];
                let (ja, jb) = (sym(&ja), sym(&jb));
                let by = |m: &[F4; 6], t: W3| W3 {
                    x: m[0] * t.x + m[3] * t.y + m[4] * t.z,
                    y: m[3] * t.x + m[1] * t.y + m[5] * t.z,
                    z: m[4] * t.x + m[5] * t.y + m[2] * t.z,
                };
                let (ima, imb) = (F4::of(ima), F4::of(imb));
                let im = ima + imb;
                let t1v = [n[0].any_perp(), n[1].any_perp(), n[2].any_perp(), n[3].any_perp()];
                let (n, t1) = (W3::of(n), W3::of(t1v));
                let t2 = n.cross(t1);
                let tiny = F4::all(1e-12);
                for j in 0..rows {
                    let (xa, xb) = (W3::of(ra[j]).cross(n), W3::of(rb[j]).cross(n));
                    let (ia, ib) = (by(&ja, xa), by(&jb, xb));
                    let k = im + xa.dot(ia) + xb.dot(ib);
                    all_rows.push(Row { xa, xb, ia, ib, sep: F4::of(sep[j]), m: F4::of(on[j]).over(k + tiny), l: F4::of(l[j]) });
                }
                let (fa, fb, rub) = (W3::of(fa), W3::of(fb), W3::of(rub));
                let (j1a, j1b, j2a, j2b) = (fa.cross(t1), fb.cross(t1), fa.cross(t2), fb.cross(t2));
                let (i1a, i1b, i2a, i2b) = (by(&ja, j1a), by(&jb, j1b), by(&ja, j2a), by(&jb, j2b));
                let (ina, inb) = (by(&ja, n), by(&jb, n));
                let some = F4::of(id.map(|i| if i == NONE { 0.0 } else { 1.0 }));
                fours.push(Four {
                    a,
                    b,
                    id,
                    rows,
                    n,
                    t1,
                    t2,
                    ima,
                    imb,
                    lim: F4::of(mu),
                    reach: F4::of(reach),
                    rate: F4::of(rate),
                    ms: F4::of(ms),
                    is: F4::of(is),
                    m1: some.over(im + j1a.dot(i1a) + j1b.dot(i1b) + tiny),
                    m2: some.over(im + j2a.dot(i2a) + j2b.dot(i2b) + tiny),
                    mt: some.over(n.dot(ina) + n.dot(inb) + tiny),
                    j1a,
                    j1b,
                    j2a,
                    j2b,
                    i1a,
                    i1b,
                    i2a,
                    i2b,
                    ina,
                    inb,
                    l1: rub.dot(t1),
                    l2: rub.dot(t2),
                    lt: F4::of(lt),
                });
            }
        }
    }

    pub(super) fn small_steps(&mut self, h: f32) {
        let n = self.bodies.len();
        self.carry.clear();
        self.carry.resize(self.awake.len(), [V3::ZERO; 2]);
        for sub in 0..self.steps.subs {
            for &i in &self.awake {
                let (b, u) = (&self.bodies[i as usize], &mut self.hot[i as usize]);
                u.v[1] += GRAVITY * h;
                let w = v(u.w);
                // A chip that rocks on others loses that within a few swings, as clay does. Not
                // its turning on the spot, and not one that tumbles or rolls.
                if b.held && b.ay.y.abs() > 0.75 {
                    let turning = b.ay * w.dot(b.ay);
                    u.w = r(turning + (w - turning) * (1.0 - ROCKING * h));
                } else if w.len2() > 4.0 {
                    // Spin of a flat thing: the wobble of a chip that settles.
                    let l = v3(w.dot(b.ax), w.dot(b.ay), w.dot(b.az));
                    let t = l.cross(v3(l.x / b.ii.x, l.y / b.ii.y, l.z / b.ii.z));
                    let d = v3(t.x * b.ii.x, t.y * b.ii.y, t.z * b.ii.z) * -h;
                    u.w = r((w + b.ax * d.x + b.ay * d.y + b.az * d.z) * (1.0 - 0.4 * h));
                }
            }
            // Start from what every contact pressed in the last small step. Going over all contacts
            // for that is needed only once: after that, the change of speed of a thing says what
            // its contacts did together.
            if sub == 0 {
                for (c, &i) in self.carry.iter_mut().zip(&self.awake) {
                    let u = &self.hot[i as usize];
                    *c = [v(u.v), v(u.w)];
                }
                warm(&self.fours, &self.rows, &mut self.hot);
                for (c, &i) in self.carry.iter_mut().zip(&self.awake) {
                    let u = &self.hot[i as usize];
                    // What it adds, minus the speed it now has: the end of the step completes it.
                    *c = [v(u.v) - c[0] - v(u.v), v(u.w) - c[1] - v(u.w)];
                }
            } else {
                for (c, &i) in self.carry.iter_mut().zip(&self.awake) {
                    let u = &mut self.hot[i as usize];
                    let (nv, nw) = (v(u.v) + c[0], v(u.w) + c[1]);
                    *c = [c[0] - nv, c[1] - nw];
                    u.v = r(nv);
                    u.w = r(nw);
                }
            }
            solve::<true>(&mut self.fours, &mut self.rows, &mut self.hot, h);
            for &i in &self.awake {
                let u = &mut self.hot[i as usize];
                for k in 0..3 {
                    u.dp[k] += u.v[k] * h;
                    u.dr[k] += u.w[k] * h;
                }
            }
            for &i in &self.riders {
                let u = &mut self.hot[i as usize];
                for k in 0..3 {
                    u.dp[k] += u.v[k] * h;
                }
            }
            for u in &mut self.hot[n..] {
                for k in 0..3 {
                    u.dp[k] += u.v[k] * h;
                }
            }
            solve::<false>(&mut self.fours, &mut self.rows, &mut self.hot, h);
            for (c, &i) in self.carry.iter_mut().zip(&self.awake) {
                let u = &self.hot[i as usize];
                *c = [c[0] + v(u.v), c[1] + v(u.w)];
            }
        }
    }

    /// What the small steps did goes back to the contacts, and pushes wake what rested.
    pub(super) fn unpack(&mut self, h: f32) {
        let World { fours, rows, contacts, bodies, hot, carried: shoved, .. } = self;
        shoved.clear();
        let mut first = 0;
        for g in fours.iter() {
            let (l1, l2, lt) = (g.l1.get(), g.l2.get(), g.lt.get());
            let mut l = [[0.0f32; 4]; 4];
            for (j, r) in rows[first..first + g.rows].iter().enumerate() {
                l[j] = r.l.get();
            }
            first += g.rows;
            for i in 0..4 {
                if g.id[i] == NONE {
                    continue;
                }
                let c = &mut contacts[g.id[i] as usize];
                let (ha, hb) = (&hot[g.a[i] as usize], &hot[g.b[i] as usize]);
                let (dpa, dra, dpb, drb) = (v(ha.dp), v(ha.dr), v(hb.dp), v(hb.dr));
                let dp = dpa - dpb;
                let mut sum = 0.0;
                for (j, l) in l.iter().enumerate().take(c.count as usize) {
                    c.l[j] = l[i];
                    sum += l[i];
                    c.sep[j] += dp.dot(c.n) + dra.dot(c.ra[j].cross(c.n)) - drb.dot(c.rb[j].cross(c.n));
                }
                let t1 = c.n.any_perp();
                c.rub = t1 * l1[i] + c.n.cross(t1) * l2[i];
                c.twist = lt[i];
                let slip = dp + dra.cross(c.fa) - drb.cross(c.fb);
                c.slip += slip;
                c.tilt += dra - drb;

                // A resting side feels a new load, or something sliding over it.
                let ra = bodies[c.a as usize].rests;
                let rb = c.b < MAX_BODIES && bodies[c.b as usize].rests;
                if ra || rb {
                    let me = if ra { c.a } else { c.b } as usize;
                    let weight = -GRAVITY * h / bodies[me].im;
                    let slide = v(ha.v) + v(ha.w).cross(c.fa) - v(hb.v) - v(hb.w).cross(c.fb);
                    // What its friction with the ground can hold. Pushed or dragged harder than a part
                    // of that, it has to find out itself whether it moves.
                    let hold = bodies[me].grip.max(0.2 * weight);
                    let side = if ra { 0 } else { 1 };
                    let (was, now) = (c.was[side], c.felt(side));
                    // Something new always counts in full: a chip that lands on one that hangs over
                    // the edge must be able to tip it.
                    let doubt = if was.load < 0.5 * weight { 1.0 } else { bodies[me].doubt.min(DOUBT) };
                    // Doubt is only for weight that shifts inside a pile. A push from the side or a
                    // drag is never ignored, or a tower would stick to the table.
                    let flat = c.n.y.abs() <= 0.7;
                    let press = if flat { f32::MAX } else { doubt * (weight + LOAD * was.load) };
                    if flat {
                        // All pushes from the side together decide: jammed between two others that push
                        // equally hard, it goes nowhere.
                        let push = (c.n * (now.load - was.load) + now.pull - was.pull) * if ra { 1.0 } else { -1.0 };
                        if bodies[me].push.is_none() {
                            shoved.push(me as u32);
                        }
                        bodies[me].push = Some(bodies[me].push.unwrap_or(V3::ZERO) + push);
                    }
                    let drag = DRAG * hold;
                    // A pull counts only when the other side really moves: loads shift all the time.
                    let pulled = (now.pull - was.pull).len2() > drag * drag && slide.len2() > MOVES * MOVES;
                    let pressed = (now.load - was.load).abs() > press;
                    // The same weight on another place is a change as well: that is how a tower that is
                    // pushed over tells the chips below. Only the place counts here, not how much more.
                    let part = now.load / was.load.max(1e-9);
                    let turn = (weight + SHIFT * was.load) * bodies[me].radius;
                    let shifted = !flat && was.load > 2.0 * weight && part > 0.5 && ((now.lever * (1.0 / part)) - was.lever).cross(c.n).len2() > turn * turn;
                    let slid = sum > 0.0 && slide.len2() > 0.8 * 0.8;
                    if pressed || shifted || pulled || slid {
                        bodies[me].wake = true;
                    }
                }
            }
        }
        for i in shoved.drain(..) {
            let b = &mut bodies[i as usize];
            let push = b.push.take().unwrap_or(V3::ZERO);
            let hold = b.grip.max(0.2 * -GRAVITY * h / b.im) * SIDE;
            if push.x * push.x + push.z * push.z > hold * hold {
                b.wake = true;
            }
        }
    }
}
