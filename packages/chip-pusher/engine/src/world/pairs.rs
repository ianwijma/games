//! Who could touch whom until the next picture? A grid of columns, cut in thin layers.

use super::*;

/// A chip that needs more room than this is too fast for the grid and is checked against all.
const WIDE: f32 = 1.2;
/// The grid: columns a bit wider than a chip, cut in thin layers. The cell is wide enough for two
/// chips that both use their room. It belongs to a chip of 2.4 cm (`USUAL`): with wider ones on the
/// table all columns are wider (`World::widest`). `LAYER` belongs to how thick a chip is, and only for how fast
/// this goes: a chip is in every layer that it touches.
const CELL: f32 = 2.0 * USUAL + 2.0 * (WIDE * 0.25 + MARGIN);
const LAYER: f32 = 0.45;
/// How far from the front of the shelf a chip that rests on it can touch one on the table.
const NEAR: f32 = 3.0;

#[derive(Clone, Copy)]
pub(super) struct Bounds {
    lo: V3,
    hi: V3,
}
impl Bounds {
    #[inline(always)]
    fn meets(&self, o: &Bounds) -> bool {
        !(self.hi.x < o.lo.x || o.hi.x < self.lo.x || self.hi.y < o.lo.y || o.hi.y < self.lo.y || self.hi.z < o.lo.z || o.hi.z < self.lo.z)
    }
}

#[inline(always)]
fn key(a: u32, b: u32) -> u64 {
    ((a as u64) << 32) | b as u64
}
#[inline(always)]
fn spot(k: u64, mask: usize) -> usize {
    (k.wrapping_mul(0x9E37_79B9_7F4A_7C15) >> 40) as usize & mask
}

fn block_bounds(s: &Block, dt: f32) -> Bounds {
    let g = v3(s.v.x.abs(), s.v.y.abs(), s.v.z.abs()) * dt;
    Bounds { lo: s.c - s.h - g, hi: s.c + s.h + g }
}

impl World {
    pub(super) fn find_pairs(&mut self, dt: f32) {
        self.stale = false;
        // The driven blocks may have moved since. Resting riders move along with them.
        let n = self.bodies.len();
        self.bounds.clear();
        self.big.clear();
        let (mut lo, mut hi) = (v3(1e9, 1e9, 1e9), v3(-1e9, -1e9, -1e9));
        for (i, b) in self.bodies.iter_mut().enumerate() {
            if !b.alive {
                self.bounds.push(Bounds { lo: v3(1e9, 1e9, 1e9), hi: v3(-1e9, -1e9, -1e9) });
                continue;
            }
            // A resting chip on the shelf has the speed of the shelf, so it gets that room as well.
            let speed = v(self.hot[i].v).len() + v(self.hot[i].w).len() * b.radius;
            b.room = 0.05 + speed * dt * 1.1;
            b.from = b.pos;
            let p = b.plate();
            let g = b.room + MARGIN;
            let e = v3(p.reach(v3(1.0, 0.0, 0.0)) + g, p.reach(v3(0.0, 1.0, 0.0)) + g, p.reach(v3(0.0, 0.0, 1.0)) + g);
            self.bounds.push(Bounds { lo: b.pos - e, hi: b.pos + e });
            if matches!(b.shape, Shape::Rect(..)) || b.room > WIDE {
                self.big.push(i as u32);
            } else {
                lo = v3(lo.x.min(b.pos.x), lo.y.min(b.pos.y - e.y), lo.z.min(b.pos.z));
                hi = v3(hi.x.max(b.pos.x), hi.y.max(b.pos.y + e.y), hi.z.max(b.pos.z));
            }
        }

        // What we know already, to keep it.
        let size = (self.live.len() * 2 + 16).next_power_of_two();
        let mask = size - 1;
        self.table.clear();
        self.table.resize(size, (u64::MAX, NONE));
        let mut keep: Vec<Link> = Vec::with_capacity(self.live.len() + 64);
        let ground: Vec<u8> = self.blocks.iter().enumerate().map(|(k, s)| if s.driven { k as u8 + 1 } else { 0 }).collect();
        for &k in &self.live {
            let a = self.state[k.a as usize];
            let b = if k.b < MAX_BODIES { self.state[k.b as usize] } else { ground[(k.b - MAX_BODIES) as usize] };
            if a < GONE && a == b {
                // Both rest on the same ground: nothing changed.
                keep.push(k);
            } else {
                let id = key(k.a, k.b);
                let mut s = spot(id, mask);
                while self.table[s].1 != NONE {
                    s = (s + 1) & mask;
                }
                self.table[s] = (id, k.id);
            }
        }

        // Two chips of the usual size give exactly `CELL` and `NEAR`: `more` is 0 then.
        let more = 2.0 * (self.widest - USUAL);
        let (cell, near) = (CELL + more, NEAR + more);
        let World { bodies, blocks, bounds, table, contacts, free, big, cell_start, cell_items, state, .. } = self;
        let mut pair = |a: u32, b: u32, mu: f32| {
            let id = key(a, b);
            let mut s = spot(id, mask);
            while table[s].1 != NONE {
                if table[s].0 == id {
                    let c = table[s].1;
                    if c & 0x8000_0000 == 0 {
                        table[s].1 = c | 0x8000_0000;
                        keep.push(Link { id: c, a, b });
                    }
                    return;
                }
                s = (s + 1) & mask;
            }
            let c = Contact {
                a,
                b,
                count: 0,
                fresh: true,
                tied: false,
                n: V3::ZERO,
                ra: [V3::ZERO; 4],
                rb: [V3::ZERO; 4],
                sep: [0.0; 4],
                l: [0.0; 4],
                fa: V3::ZERO,
                fb: V3::ZERO,
                rub: V3::ZERO,
                twist: 0.0,
                reach: 0.0,
                mu,
                slip: V3::ZERO,
                tilt: V3::ZERO,
                was: [Felt::default(); 2],
            };
            if let Some(i) = free.pop() {
                contacts[i as usize] = c;
                keep.push(Link { id: i, a, b });
            } else {
                contacts.push(c);
                keep.push(Link { id: contacts.len() as u32 - 1, a, b });
            }
        };
        let mut meet = |i: u32, j: u32| {
            // Two resting things on the same ground have nothing new to say to each other.
            let (s, t) = (state[i as usize], state[j as usize]);
            if (s != t || s == AWAKE) && bounds[i as usize].meets(&bounds[j as usize]) {
                let (a, b) = (i.min(j), i.max(j));
                pair(a, b, (bodies[a as usize].mu * bodies[b as usize].mu).sqrt());
            }
        };

        if hi.x >= lo.x {
            let at = |v: f32, lo: f32, size: f32, n: usize| (((v - lo) / size) as isize).clamp(0, n as isize - 1) as usize;
            let nx = (((hi.x - lo.x) / cell) as usize + 1).min(96);
            let nz = (((hi.z - lo.z) / cell) as usize + 1).min(96);
            let ny = (((hi.y - lo.y) / LAYER) as usize + 1).min(80);
            let cells = nx * nz * ny;
            cell_start.clear();
            cell_start.resize(cells + 1, 0);
            let is_big = |i: usize| -> bool { matches!(bodies[i].shape, Shape::Rect(..)) || bodies[i].room > WIDE };
            let span = |i: usize| {
                let b = &bodies[i];
                let (x, z) = (at(b.pos.x, lo.x, cell, nx), at(b.pos.z, lo.z, cell, nz));
                (x, z, at(bounds[i].lo.y, lo.y, LAYER, ny), at(bounds[i].hi.y, lo.y, LAYER, ny))
            };
            for i in 0..n {
                if bodies[i].alive && !is_big(i) {
                    let (x, z, y0, y1) = span(i);
                    for y in y0..=y1 {
                        cell_start[(z * nx + x) * ny + y + 1] += 1;
                    }
                }
            }
            for c in 0..cells {
                cell_start[c + 1] += cell_start[c];
            }
            cell_items.clear();
            cell_items.resize(cell_start[cells] as usize, 0);
            let mut fill = cell_start.clone();
            for i in 0..n {
                if bodies[i].alive && !is_big(i) {
                    let (x, z, y0, y1) = span(i);
                    for y in y0..=y1 {
                        let c = (z * nx + x) * ny + y;
                        cell_items[fill[c] as usize] = i as u32;
                        fill[c] += 1;
                    }
                }
            }
            // Chips on the shelf against chips on the table: only near the front of what they lie on.
            let front = |ride: u8| blocks[ride as usize - 1].c.z + blocks[ride as usize - 1].h.z;
            for i in 0..n {
                let mine = state[i];
                if mine == GONE || is_big(i) {
                    continue;
                }
                let awake = mine == AWAKE;
                if !awake && (mine == 0 || (bodies[i].pos.z - front(mine)).abs() > near) {
                    continue;
                }
                let (x, z, y0, y1) = span(i);
                for cz in z.saturating_sub(1)..=(z + 1).min(nz - 1) {
                    for cx in x.saturating_sub(1)..=(x + 1).min(nx - 1) {
                        let column = (cz * nx + cx) * ny;
                        for y in y0..=y1 {
                            for &j in &cell_items[cell_start[column + y] as usize..cell_start[column + y + 1] as usize] {
                                // Each pair once, in the first layer they share. Two that are awake: from
                                // the lower number. One that rests on the shelf only asks for the table.
                                let other = state[j as usize];
                                if j as usize == i || (awake && other == AWAKE && (j as usize) < i) || (!awake && other != 0) {
                                    continue;
                                }
                                let first = at(bounds[j as usize].lo.y, lo.y, LAYER, ny).max(y0);
                                if first == y {
                                    meet(i as u32, j);
                                }
                            }
                        }
                    }
                }
            }
        }
        for (k, &i) in big.iter().enumerate() {
            for j in 0..n as u32 {
                if j != i && bodies[j as usize].alive && !big[..=k].contains(&j) {
                    meet(i, j);
                }
            }
        }
        for (k, s) in blocks.iter().enumerate() {
            let w = block_bounds(s, dt);
            for i in 0..n {
                // Also for resting chips, when the wall or the shelf can come to them.
                if state[i] != GONE && state[i] != ground[k] && bounds[i].meets(&w) {
                    pair(i as u32, MAX_BODIES + k as u32, (bodies[i].mu * s.mu).sqrt());
                }
            }
        }
        // Gone: free the place, and wake what leaned on it.
        for &(_, c) in table.iter() {
            if c != NONE && c & 0x8000_0000 == 0 {
                let k = &contacts[c as usize];
                if k.carries() {
                    bodies[k.a as usize].wake = true;
                    if k.b < MAX_BODIES {
                        bodies[k.b as usize].wake = true;
                    }
                }
                free.push(c);
            }
        }
        self.live = keep;
        // No contact names what is gone any more, so from now on a new chip can have its place.
        self.vacant.append(&mut self.leaving);
    }
}
