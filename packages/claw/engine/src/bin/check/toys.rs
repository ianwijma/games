//! The four toys of the grey test, that the owner played and called good. The checks play with these, whatever a game puts in.
use claw::math::*;
use claw::rig::*;

const PLUSH: f32 = 0.55;

pub fn toys() -> Vec<Toy> {
    vec![
        // A bear.
        Toy {
            mass: 90.0,
            blocks: vec![],
            grip: PLUSH,
            rolls: 0.08,
            parts: vec![
                rod([0.0, -1.7, 0.0], [0.0, 0.3, 0.0], 3.9),
                ball(0.0, 5.6, 0.3, 3.2),
                ball(-2.6, 8.0, 0.1, 1.3),
                ball(2.6, 8.0, 0.1, 1.3),
                ball(0.0, 5.0, 2.9, 1.3),
                rod([-3.2, 2.0, 0.4], [-5.2, -0.8, 1.4], 1.35),
                rod([3.2, 2.0, 0.4], [5.2, -0.8, 1.4], 1.35),
                rod([-2.0, -4.2, 0.8], [-2.8, -4.4, 4.2], 1.6),
                rod([2.0, -4.2, 0.8], [2.8, -4.4, 4.2], 1.6),
            ],
        },
        // A rabbit.
        Toy {
            mass: 75.0,
            blocks: vec![],
            grip: PLUSH,
            rolls: 0.08,
            parts: vec![
                rod([0.0, -2.0, 0.0], [0.0, -0.2, 0.0], 3.5),
                ball(0.0, 4.4, 0.3, 2.8),
                rod([-1.1, 6.6, 0.0], [-1.9, 11.2, -0.5], 0.9),
                rod([1.1, 6.6, 0.0], [1.9, 11.2, -0.5], 0.9),
                rod([-2.8, 0.8, 0.8], [-4.0, -1.4, 2.0], 1.0),
                rod([2.8, 0.8, 0.8], [4.0, -1.4, 2.0], 1.0),
                rod([-1.8, -4.2, 0.4], [-2.2, -4.2, 4.0], 1.3),
                rod([1.8, -4.2, 0.4], [2.2, -4.2, 4.0], 1.3),
                ball(0.0, -3.6, -3.4, 1.3),
            ],
        },
        // A duck.
        Toy {
            mass: 70.0,
            blocks: vec![],
            grip: PLUSH,
            rolls: 0.08,
            parts: vec![
                rod([0.0, 0.0, -2.2], [0.0, 0.0, 1.8], 4.1),
                ball(0.0, 5.4, 2.8, 3.0),
                rod([-0.8, 4.9, 6.0], [0.8, 4.9, 6.0], 0.7),
                rod([0.0, 1.6, -5.4], [0.0, 3.2, -7.2], 1.0),
                rod([-3.8, 0.6, 1.0], [-4.1, 1.2, -2.6], 1.1),
                rod([3.8, 0.6, 1.0], [4.1, 1.2, -2.6], 1.1),
                rod([-1.8, -3.2, -1.6], [-1.8, -3.2, 2.0], 1.3),
                rod([1.8, -3.2, -1.6], [1.8, -3.2, 2.0], 1.3),
            ],
        },
        // A ball.
        Toy { mass: 60.0, blocks: vec![], grip: 0.35, rolls: 0.03, parts: vec![ball(0.0, 0.0, 0.0, 5.0)] },
    ]
}

/// Things with flat sides, about as those of Crime or Die. They come after the four of above.
pub fn flat() -> Vec<Toy> {
    let block = |at: V3, size: V3, r: f32, lean: f32| Block::new(at, size, r, Quat::about(v3(0.0, 0.0, 1.0), lean));
    vec![
        // A box of bullets.
        Toy { mass: 95.0, grip: 0.5, rolls: 0.05, parts: vec![], blocks: vec![block(V3::ZERO, v3(10.0, 6.0, 5.0), 0.6, 0.0)] },
        // A sandwich.
        Toy { mass: 60.0, grip: 0.5, rolls: 0.05, parts: vec![], blocks: vec![block(V3::ZERO, v3(10.5, 3.6, 10.0), 1.2, 0.0)] },
        // A paper bag, rolled up at the top.
        Toy {
            mass: 80.0,
            grip: 0.5,
            rolls: 0.05,
            parts: vec![],
            blocks: vec![block(v3(0.0, -1.0, 0.0), v3(9.0, 9.0, 6.0), 1.0, 0.0), block(v3(0.0, 4.6, 0.0), v3(8.0, 3.4, 2.0), 0.8, 0.0)],
        },
        // A pistol: blocks and a rod together.
        Toy {
            mass: 110.0,
            grip: 0.4,
            rolls: 0.05,
            parts: vec![rod([-1.6, -0.6, 0.0], [1.4, -0.6, 0.0], 0.5)],
            blocks: vec![block(v3(0.0, 2.0, 0.0), v3(13.0, 3.0, 2.4), 0.6, 0.0), block(v3(-3.8, -2.0, 0.0), v3(3.4, 7.0, 2.2), 0.8, -0.25)],
        },
    ]
}
/// Only paper bags, and then a bit of everything: what lies in the dark machines.
pub const BAGS: [u8; 12] = [6; 12];
pub const DARK: [u8; 24] = [0, 4, 5, 6, 7, 2, 4, 7, 1, 5, 6, 3, 4, 0, 7, 5, 6, 2, 4, 7, 5, 1, 6, 4];

/// 9 bears, 8 rabbits, 8 ducks and 5 balls in 30. The order is that of the grey test.
pub fn mix(count: usize) -> Vec<(u8, u16)> {
    const MIX: [u8; 30] = [0, 1, 2, 3, 0, 1, 2, 0, 1, 2, 3, 0, 1, 2, 0, 1, 2, 3, 0, 1, 2, 0, 1, 3, 2, 0, 1, 2, 3, 0];
    (0..count).map(|n| (MIX[n % 30], n as u16)).collect()
}
