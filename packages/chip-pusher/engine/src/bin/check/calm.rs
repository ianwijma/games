//! Does something tremble?

use crate::rig::*;
use crate::{said, Said};
use chip_pusher::machine::*;
use chip_pusher::math::*;

/// For the middle and a point on the rim of every chip, over half a second: the way it went minus how
/// far it got. Smooth motion gives nothing, trembling adds up. Seen from the table or from the shelf,
/// whichever is calmer. A pop is one jump of more than 0.1 mm out of the blue.
pub fn shake(scene: &str) -> Said {
    // Chips, towers, their layers, does the shelf move, and how much may visibly shake (%).
    let (chips, towers, layers, moving, most) = match scene {
        "still" => (300, 4, 20, false, 0.6),
        "high" => (300, 3, 35, false, 0.6),
        "play" => (300, 0, 0, true, 3.0),
        "towers" => (300, 4, 20, true, 3.0),
        "deep" => (1000, 0, 0, true, 4.0),
        _ => panic!("no scene {scene}"),
    };
    const WINDOW: usize = 30;
    const SETTLE: usize = 240;
    let frames = if moving { 480 } else { 300 };
    let mut m = machine(0, 1.0, false);
    m.fill(chips);
    m.moving = moving;
    for f in 0..SETTLE {
        if f == SETTLE / 3 && towers > 0 {
            m.towers_on_table(towers, layers, &[]);
        }
        m.frame();
    }
    let gone = [v3(0.0, -99.0, 0.0); 2];
    let who: Vec<u32> = m.pieces.iter().map(|p| p.serial).collect();
    let mut trail: Vec<Vec<[V3; 2]>> = vec![];
    let mut shelf = vec![];
    for f in 0..frames {
        if moving && f % 20 == 0 {
            let x = m.rng.range(-11.0, 11.0);
            m.drop(x, 0);
        }
        m.frame();
        let here = |(i, serial): (usize, &u32)| {
            if m.pieces[i].place != Place::Table || m.pieces[i].serial != *serial {
                return gone;
            }
            let (p, q) = m.pose(i);
            [p, p + q.axes().0 * CHIP_R]
        };
        trail.push(who.iter().enumerate().map(here).collect());
        shelf.push(m.shelf_z);
    }
    let (mut all, mut pops) = (vec![], 0usize);
    for i in 0..who.len() {
        for w in (0..frames - WINDOW).step_by(WINDOW) {
            if trail[w + WINDOW][i][0].y < -5.0 {
                continue;
            }
            let (mut worst, mut far) = (0.0f32, 0.0f32);
            for k in 0..2 {
                let (mut best, mut best_net) = (f32::MAX, 0.0);
                for ride in [0.0, 1.0] {
                    let at = |t: usize| trail[t][i][k] - v3(0.0, 0.0, shelf[t] * ride);
                    let way: f32 = (w..w + WINDOW).map(|t| (at(t + 1) - at(t)).len()).sum();
                    let net = (at(w + WINDOW) - at(w)).len();
                    if way - net < best {
                        best = way - net;
                        best_net = net;
                    }
                }
                worst = worst.max(best);
                far = far.max(best_net);
            }
            // What is thrown about or falls is not trembling.
            if far > 1.5 {
                continue;
            }
            all.push(worst * 10.0 * 60.0 / WINDOW as f32); // mm a second
            for ride in [0.0f32, 1.0] {
                let step = |t: usize| (trail[t + 1][i][1] - trail[t][i][1] - v3(0.0, 0.0, (shelf[t + 1] - shelf[t]) * ride)).len();
                pops += (w + 1..w + WINDOW - 1).filter(|t| step(*t) > 0.01 && step(*t - 1) < 0.002 && step(*t + 1) < 0.002).count();
            }
        }
    }
    all.sort_by(|a, b| a.total_cmp(b));
    let share = all.iter().filter(|x| **x > 0.5).count() as f32 / all.len() as f32 * 100.0;
    let pops = pops as f32 / (all.len() as f32 * WINDOW as f32 / 60.0) * 100.0;
    said(share < most, format!("{scene}: visibly shaking {share:.1}% (at most {most}%), the worst 1% {:.2} mm/s, pops {pops:.1} a second in 100 chips", all[(all.len() - 1) * 99 / 100]))
}
