//! What never changes: the box, the hole and the claw, and what a toy is made of. The page draws exactly this (`facts` in
//! `web.rs`). Soft toys are balls and rods with round ends, and so is a bent steel finger. What has flat sides is a block with
//! round edges.
use crate::math::*;

/// A ball when both ends are the same.
#[derive(Clone, Copy, Debug)]
pub struct Part {
    pub a: V3,
    pub b: V3,
    pub r: f32,
}
pub const fn ball(x: f32, y: f32, z: f32, r: f32) -> Part {
    Part { a: v3(x, y, z), b: v3(x, y, z), r }
}
pub const fn rod(a: [f32; 3], b: [f32; 3], r: f32) -> Part {
    Part { a: v3(a[0], a[1], a[2]), b: v3(b[0], b[1], b[2]), r }
}
impl Part {
    pub fn is_ball(&self) -> bool {
        (self.b - self.a).len2() < 1e-6
    }
    pub fn volume(&self) -> f32 {
        let (l, r) = ((self.b - self.a).len(), self.r);
        std::f32::consts::PI * r * r * (l + 4.0 / 3.0 * r)
    }
}
/// Flat sides with round edges: a core with sharp ones, and `r` around it everywhere.
#[derive(Clone, Copy, Debug)]
pub struct Block {
    pub at: V3,
    /// Which way its sides look: three unit vectors, square to each other.
    pub axes: [V3; 3],
    /// Half the size of the core. 0 is fine: then it is `r` thick to both sides.
    pub half: [f32; 3],
    pub r: f32,
}
impl Block {
    /// `size` is the whole of it, with the round edges.
    pub fn new(at: V3, size: V3, r: f32, turn: Quat) -> Block {
        let half = [size.x, size.y, size.z].map(|s| (s * 0.5 - r).max(0.0));
        Block { at, axes: turn.mat().0, half, r }
    }
    /// One that stands still, from corner to corner, with sharp edges.
    pub fn between(from: V3, to: V3) -> Block {
        let d = (to - from) * 0.5;
        Block { at: (from + to) * 0.5, axes: Quat::ONE.mat().0, half: [d.x, d.y, d.z], r: 0.0 }
    }
    pub fn moved(&self, at: V3, turn: M3) -> Block {
        Block { at: at + turn.at(self.at), axes: self.axes.map(|a| turn.at(a)), ..*self }
    }
    /// Corner 0 to 7 of the core. Bit `k` says at which end of axis `k` it is.
    pub fn corner(&self, n: usize) -> V3 {
        (0..3).fold(self.at, |p, k| p + self.axes[k] * if n >> k & 1 == 1 { self.half[k] } else { -self.half[k] })
    }
    /// Half the size with the edges, along its own axes.
    pub fn whole(&self) -> V3 {
        v3(self.half[0] + self.r, self.half[1] + self.r, self.half[2] + self.r)
    }
    /// Half the straight box around it, whichever way it is turned.
    pub fn wide(&self) -> V3 {
        (0..3).fold(v3(self.r, self.r, self.r), |w, k| {
            let a = self.axes[k];
            w + v3(a.x.abs(), a.y.abs(), a.z.abs()) * self.half[k]
        })
    }
    /// As if its edges were sharp.
    pub fn volume(&self) -> f32 {
        let s = self.whole();
        8.0 * s.x * s.y * s.z
    }
}

/// One kind of toy. The game says what it is.
#[derive(Clone, Debug)]
pub struct Toy {
    pub parts: Vec<Part>,
    pub blocks: Vec<Block>,
    /// Gram.
    pub mass: f32,
    pub grip: f32,
    /// How much it holds back when it rolls or spins, as a part of its radius: a soft thing lies on a flat spot, not on a point.
    /// Without this it turns out of the claw.
    pub rolls: f32,
}
impl Toy {
    /// Without flat sides.
    pub fn round(parts: Vec<Part>, mass: f32, grip: f32, rolls: f32) -> Toy {
        Toy { parts, blocks: vec![], mass, grip, rolls }
    }
}

/// Grip of a material. Two things together: the root of the one times the other. Assumed: nobody publishes numbers of a claw.
/// Plush is 0.55 too.
pub const FELT: f32 = 0.55;
pub const STEEL: f32 = 0.35;
pub const GLASS: f32 = 0.2;
pub const G: f32 = 981.0;

// ------------------------------------------------------------------ the box

pub const HALF_W: f32 = 28.0;
pub const HALF_D: f32 = 21.0;
/// The hole is at the front on the left: from the walls up to here.
pub const HOLE_X: f32 = -8.0;
pub const HOLE_Z: f32 = 3.0;
/// The glass around the hole.
pub const RIM: f32 = 12.0;
pub const RIM_THICK: f32 = 1.0;
/// Down here it is yours.
pub const WON: f32 = -8.0;
pub const GONE: f32 = -30.0;
/// The rail that the claw hangs on.
pub const RAIL: f32 = 58.0;

pub struct Wall {
    pub from: V3,
    pub to: V3,
    pub grip: f32,
    pub floor: bool,
}
/// Blocks that never move. They stand in each other, so there is no slit between them.
pub fn walls() -> Vec<Wall> {
    let w = |x0, y0, z0, x1, y1, z1, grip| Wall { from: v3(x0, y0, z0), to: v3(x1, y1, z1), grip, floor: grip == FELT };
    let (hw, hd, far) = (HALF_W, HALF_D, 12.0);
    vec![
        // The floor, around the hole.
        w(-hw - far, -40.0, -hd - far, hw + far, 0.0, HOLE_Z, FELT),
        w(HOLE_X, -40.0, HOLE_Z - 5.0, hw + far, 0.0, hd + far, FELT),
        // Glass at three sides and the wall at the back, higher than the rail.
        w(-hw - far, -40.0, -hd - far, -hw, 90.0, hd + far, GLASS),
        w(hw, -40.0, -hd - far, hw + far, 90.0, hd + far, GLASS),
        w(-hw - far, -40.0, -hd - far, hw + far, 90.0, -hd, GLASS),
        w(-hw - far, -40.0, hd, hw + far, 90.0, hd + far, GLASS),
        // The glass around the hole.
        w(HOLE_X, -5.0, HOLE_Z - RIM_THICK, HOLE_X + RIM_THICK, RIM, hd + 5.0, GLASS),
        w(-hw - 5.0, -5.0, HOLE_Z - RIM_THICK, HOLE_X + RIM_THICK, RIM, HOLE_Z, GLASS),
    ]
}
/// Straight above the hole.
pub const HOME: V3 = v3((HOLE_X - HALF_W) * 0.5, RAIL, (HOLE_Z + HALF_D) * 0.5);
/// How far the claw can go: open, it just misses the glass.
pub const REACH_X: f32 = 18.0;
pub const REACH_BACK: f32 = -9.5;
pub const REACH_FRONT: f32 = 12.0;

// ------------------------------------------------------------------ the claw

pub const FINGERS: usize = 3;
/// From the middle of the claw to a hinge.
pub const HINGE: f32 = 2.8;
/// The rope is tied here, above the hinges.
pub const TOP: f32 = 3.6;
pub const HUB_MASS: f32 = 420.0;
pub const FINGER_MASS: f32 = 60.0;
/// How far open, in radians. 0 is closed: the tips almost touch.
pub const OPEN: f32 = 0.56;
pub const SHUT: f32 = 0.0;

pub fn hub() -> Vec<Part> {
    vec![ball(0.0, 0.6, 0.0, 2.2), rod([0.0, 0.6, 0.0], [0.0, 3.0, 0.0], 1.4)]
}
/// Straight outward, for finger `k`. The first one points away from the player.
pub fn outward(k: usize) -> V3 {
    let a = std::f32::consts::TAU * (k as f32 / FINGERS as f32) - std::f32::consts::FRAC_PI_2;
    v3(libm::cosf(a), 0.0, libm::sinf(a))
}
/// Turning about this opens it.
pub fn hinge_axis(k: usize) -> V3 {
    outward(k).cross(V3::UP)
}
/// Where the hinge of finger `k` is, from the middle of the claw.
pub fn hinge_at(k: usize) -> V3 {
    outward(k) * HINGE
}
/// A finger that hangs at its hinge, closed: out, down, and then in under the toy, with a small bar at the end.
pub fn finger(k: usize) -> Vec<Part> {
    let (o, t) = (outward(k), hinge_axis(k));
    let at = |out: f32, up: f32, side: f32| o * out + V3::UP * up + t * side;
    let bone = |a: V3, b: V3, r: f32| Part { a, b, r };
    let (knee, low, tip) = (at(4.2, -4.4, 0.0), at(3.7, -9.4, 0.0), at(-1.2, -13.2, 0.0));
    vec![
        bone(V3::ZERO, knee, 0.45),
        bone(knee, low, 0.45),
        bone(low, tip, 0.45),
        bone(at(-1.2, -13.2, -1.0), at(-1.2, -13.2, 1.0), 0.45),
    ]
}
