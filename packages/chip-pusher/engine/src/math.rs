//! Vectors, rotations and dice. Only what the engine needs.
//!
//! Sine and cosine come from `libm`, not from the system: the same drops then give the same table on
//! every device, down to the last bit.

use std::ops::{Add, AddAssign, Mul, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
#[repr(C)]
pub struct V3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

pub const fn v3(x: f32, y: f32, z: f32) -> V3 {
    V3 { x, y, z }
}

impl V3 {
    pub const ZERO: V3 = v3(0.0, 0.0, 0.0);
    #[inline(always)]
    pub fn dot(self, o: V3) -> f32 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }
    #[inline(always)]
    pub fn cross(self, o: V3) -> V3 {
        v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x)
    }
    #[inline(always)]
    pub fn len2(self) -> f32 {
        self.dot(self)
    }
    #[inline(always)]
    pub fn len(self) -> f32 {
        self.len2().sqrt()
    }
    #[inline(always)]
    pub fn norm_or(self, fallback: V3) -> V3 {
        let l = self.len();
        if l > 1e-9 {
            self * (1.0 / l)
        } else {
            fallback
        }
    }
    /// Any unit vector at a right angle to this unit vector.
    #[inline(always)]
    pub fn any_perp(self) -> V3 {
        if self.x.abs() < 0.7 {
            v3(0.0, self.z, -self.y).norm_or(v3(1.0, 0.0, 0.0))
        } else {
            v3(-self.z, 0.0, self.x).norm_or(v3(0.0, 1.0, 0.0))
        }
    }
    pub fn is_finite(self) -> bool {
        self.x.is_finite() && self.y.is_finite() && self.z.is_finite()
    }
}

impl Add for V3 {
    type Output = V3;
    #[inline(always)]
    fn add(self, o: V3) -> V3 {
        v3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}
impl Sub for V3 {
    type Output = V3;
    #[inline(always)]
    fn sub(self, o: V3) -> V3 {
        v3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}
impl Mul<f32> for V3 {
    type Output = V3;
    #[inline(always)]
    fn mul(self, s: f32) -> V3 {
        v3(self.x * s, self.y * s, self.z * s)
    }
}
impl Neg for V3 {
    type Output = V3;
    #[inline(always)]
    fn neg(self) -> V3 {
        v3(-self.x, -self.y, -self.z)
    }
}
impl AddAssign for V3 {
    #[inline(always)]
    fn add_assign(&mut self, o: V3) {
        *self = *self + o;
    }
}
impl SubAssign for V3 {
    #[inline(always)]
    fn sub_assign(&mut self, o: V3) {
        *self = *self - o;
    }
}

/// Rotation, x y z w.
#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(C)]
pub struct Quat {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub w: f32,
}

impl Quat {
    pub const ID: Quat = Quat { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };
    pub fn axis_angle(axis: V3, angle: f32) -> Quat {
        let (s, c) = (libm::sinf(angle * 0.5), libm::cosf(angle * 0.5));
        let a = axis.norm_or(v3(0.0, 1.0, 0.0));
        Quat { x: a.x * s, y: a.y * s, z: a.z * s, w: c }
    }
    #[inline(always)]
    #[allow(clippy::should_implement_trait)]
    pub fn mul(self, o: Quat) -> Quat {
        Quat {
            x: self.w * o.x + self.x * o.w + self.y * o.z - self.z * o.y,
            y: self.w * o.y - self.x * o.z + self.y * o.w + self.z * o.x,
            z: self.w * o.z + self.x * o.y - self.y * o.x + self.z * o.w,
            w: self.w * o.w - self.x * o.x - self.y * o.y - self.z * o.z,
        }
    }
    #[inline(always)]
    pub fn spin(self, dt_w: V3) -> Quat {
        let h = dt_w * 0.5;
        let d = Quat { x: h.x, y: h.y, z: h.z, w: 0.0 }.mul(self);
        let q = Quat { x: self.x + d.x, y: self.y + d.y, z: self.z + d.z, w: self.w + d.w };
        let l = 1.0 / (q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w).sqrt();
        Quat { x: q.x * l, y: q.y * l, z: q.z * l, w: q.w * l }
    }
    /// The three axes of the turned body.
    #[inline(always)]
    pub fn axes(self) -> (V3, V3, V3) {
        let Quat { x, y, z, w } = self;
        (
            v3(1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y)),
            v3(2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x)),
            v3(2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y)),
        )
    }
}

/// Small repeatable dice (xorshift). The state is never zero, or every throw would be zero.
#[derive(Clone)]
pub struct Rng(pub u32);
impl Rng {
    /// Dice for any number: two numbers next to each other give tables that look nothing alike.
    pub fn seeded(seed: u32) -> Rng {
        let mut x = seed.wrapping_add(0x9E37_79B9);
        x = (x ^ (x >> 16)).wrapping_mul(0x85EB_CA6B);
        x = (x ^ (x >> 13)).wrapping_mul(0xC2B2_AE35);
        Rng((x ^ (x >> 16)).max(1))
    }
    #[allow(clippy::should_implement_trait)]
    pub fn next(&mut self) -> f32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        (x >> 8) as f32 / 16_777_216.0
    }
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.next()
    }
}
