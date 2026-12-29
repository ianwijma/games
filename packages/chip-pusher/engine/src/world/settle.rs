//! Everything goes to its new place, and what got nowhere for a moment may rest.

use super::*;

/// A chip whose average place stays within this distance (cm) for `REST_AFTER` got nowhere, so it
/// lies still. Measured over 24 tables: with this a tower walks as far as when nothing ever rests
/// (4.1 against 4.2 cm a minute). At 0.012 it was a brake (3.2). For a chip of another size it is as much
/// bigger as the chip is: they have the same shape, and a wide one tilts further with the same turn. Without
/// that a pile of wide ones hardly ever rests. Over 8 towers of all sizes that is no brake either.
const NOWHERE: f32 = 0.003;
/// But not when it goes faster than this (cm/s): then it is on its way.
const CALM: f32 = 3.0;
pub(super) const REST_AFTER: f32 = 0.2;

impl World {
    pub(super) fn settle(&mut self, dt: f32) {
        let World { bodies, blocks, hot, awake, live, contacts, rest, state, .. } = self;
        let mut slept = false;
        let mut ready: Vec<u32> = vec![];
        for &i in awake.iter() {
            let (b, h) = (&mut bodies[i as usize], &mut hot[i as usize]);
            b.pos += v(h.dp);
            b.q = b.q.spin(v(h.dr));
            b.turn();
            if b.held {
                b.ride = b.next_ride;
            }
            let ground = if b.ride > 0 { blocks[b.ride as usize - 1].v } else { V3::ZERO };
            // Still is: it did not get anywhere. Trembling on the spot counts as still, so it ends.
            // Looked at over a twelfth of a second: trembling averages out, going somewhere does not.
            let k = (dt * 12.0).min(1.0);
            b.spot += ground * dt;
            b.mean_pos += ground * dt;
            b.mean_pos += (b.pos - b.mean_pos) * k;
            b.mean_face += (b.ay - b.mean_face) * k;
            let way = (b.mean_pos - b.spot).len2().max((b.mean_face - b.face).len2() * b.radius * b.radius);
            let fast = (v(h.v) - ground).len2() + v(h.w).len2() * b.radius * b.radius * 0.5;
            let nowhere = NOWHERE * b.size;
            if b.held && way < nowhere * nowhere && fast < CALM * CALM {
                b.still += dt;
            } else {
                b.still = 0.0;
                b.moved = true;
                b.spot = b.mean_pos;
                b.face = b.mean_face;
            }
            if *rest && b.still > REST_AFTER && b.held && !b.mixed && !b.restless && !b.wake {
                b.just_rested = true;
                ready.push(i);
            }
        }
        if !ready.is_empty() {
            // A tower comes to rest as a whole or not at all.
            let mut on: Vec<(u32, u32)> = vec![];
            for k in live.iter() {
                if k.b < MAX_BODIES
                    && (bodies[k.a as usize].just_rested || bodies[k.b as usize].just_rested)
                    && state[k.a as usize] == AWAKE
                    && state[k.b as usize] == AWAKE
                    && contacts[k.id as usize].tied
                {
                    on.push((k.a, k.b));
                }
            }
            let mut changed = !on.is_empty();
            while changed {
                changed = false;
                for &(a, b) in &on {
                    if bodies[a as usize].just_rested != bodies[b as usize].just_rested {
                        bodies[a as usize].just_rested = false;
                        bodies[b as usize].just_rested = false;
                        changed = true;
                    }
                }
            }
            for i in ready {
                let b = &mut bodies[i as usize];
                if b.just_rested {
                    b.rests = true;
                    b.doubt = if b.moved { 1.0 } else { (b.doubt * 2.0).min(64.0) };
                    b.moved = false;
                    state[i as usize] = b.ride;
                    slept = true;
                    let ground = if b.ride > 0 { blocks[b.ride as usize - 1].v } else { V3::ZERO };
                    hot[i as usize] = Hot { v: r(ground), ..Hot::default() };
                }
            }
        }
        if slept {
            // Remember what a chip carries when it comes to rest, to notice a change later.
            let just = |i: u32| i < MAX_BODIES && state[i as usize] != AWAKE && bodies[i as usize].just_rested;
            let mut grips: Vec<(u32, f32)> = vec![];
            for k in live.iter() {
                let (ja, jb) = (just(k.a), just(k.b));
                if ja || jb {
                    let c = &mut contacts[k.id as usize];
                    for (side, just) in [(0, ja), (1, jb)] {
                        if just {
                            c.was[side] = c.felt(side);
                        }
                    }
                    let load: f32 = c.l[..c.count as usize].iter().sum();
                    // What lies under it holds it.
                    if ja && c.n.y > 0.5 {
                        grips.push((k.a, load * c.mu));
                    } else if jb && c.n.y < -0.5 {
                        grips.push((k.b, load * c.mu));
                    }
                }
            }
            for &i in awake.iter() {
                let b = &mut bodies[i as usize];
                if b.just_rested {
                    b.grip = 0.0;
                    b.just_rested = false;
                }
            }
            for (i, g) in grips {
                bodies[i as usize].grip += g;
            }
        }
    }
}
