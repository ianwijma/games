//! Vectors, turns and small matrices. Only + - * / and the square root, which are the same on every device: so a throw ends the
//! same everywhere, to the last bit. Began as a copy of the one of `packages/claw`: that one never changes.
use std::ops::{Add, AddAssign, Mul, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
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
    pub const UP: V3 = v3(0.0, 1.0, 0.0);
    /// The same in every direction.
    pub const fn all(s: f32) -> V3 {
        v3(s, s, s)
    }
    pub fn dot(self, o: V3) -> f32 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }
    pub fn cross(self, o: V3) -> V3 {
        v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x)
    }
    pub fn len2(self) -> f32 {
        self.dot(self)
    }
    pub fn len(self) -> f32 {
        self.len2().sqrt()
    }
    /// Zero stays zero.
    pub fn unit(self) -> V3 {
        let l = self.len();
        if l > 1e-9 {
            self * (1.0 / l)
        } else {
            V3::ZERO
        }
    }
    /// Any direction square to this unit vector.
    pub fn aside(self) -> V3 {
        let a = if self.x.abs() < 0.6 { v3(1.0, 0.0, 0.0) } else { v3(0.0, 0.0, 1.0) };
        (a - self * a.dot(self)).unit()
    }
}
impl Add for V3 {
    type Output = V3;
    fn add(self, o: V3) -> V3 {
        v3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}
impl Sub for V3 {
    type Output = V3;
    fn sub(self, o: V3) -> V3 {
        v3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}
impl Neg for V3 {
    type Output = V3;
    fn neg(self) -> V3 {
        v3(-self.x, -self.y, -self.z)
    }
}
impl Mul<f32> for V3 {
    type Output = V3;
    fn mul(self, k: f32) -> V3 {
        v3(self.x * k, self.y * k, self.z * k)
    }
}
impl AddAssign for V3 {
    fn add_assign(&mut self, o: V3) {
        *self = *self + o;
    }
}
impl SubAssign for V3 {
    fn sub_assign(&mut self, o: V3) {
        *self = *self - o;
    }
}

/// A turn.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Quat {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub w: f32,
}
impl Quat {
    pub const ONE: Quat = Quat { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };
    pub fn v(self) -> V3 {
        v3(self.x, self.y, self.z)
    }
    pub fn times(self, o: Quat) -> Quat {
        let (a, b) = (self.v(), o.v());
        let v = b * self.w + a * o.w + a.cross(b);
        Quat { x: v.x, y: v.y, z: v.z, w: self.w * o.w - a.dot(b) }
    }
    pub fn unit(self) -> Quat {
        let k = 1.0 / (self.x * self.x + self.y * self.y + self.z * self.z + self.w * self.w).sqrt();
        Quat { x: self.x * k, y: self.y * k, z: self.z * k, w: self.w * k }
    }
    pub fn turn(self, p: V3) -> V3 {
        let u = self.v();
        let t = u.cross(p) * 2.0;
        p + t * self.w + u.cross(t)
    }
    /// Turned on by a small rotation vector.
    pub fn spun(self, r: V3) -> Quat {
        let d = Quat { x: r.x * 0.5, y: r.y * 0.5, z: r.z * 0.5, w: 0.0 }.times(self);
        Quat { x: self.x + d.x, y: self.y + d.y, z: self.z + d.z, w: self.w + d.w }.unit()
    }
    pub fn mat(self) -> M3 {
        M3([self.turn(v3(1.0, 0.0, 0.0)), self.turn(v3(0.0, 1.0, 0.0)), self.turn(v3(0.0, 0.0, 1.0))])
    }
}

/// Three columns.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct M3(pub [V3; 3]);
impl M3 {
    pub const ZERO: M3 = M3([V3::ZERO; 3]);
    pub fn diag(d: V3) -> M3 {
        M3([v3(d.x, 0.0, 0.0), v3(0.0, d.y, 0.0), v3(0.0, 0.0, d.z)])
    }
    pub fn at(self, p: V3) -> V3 {
        self.0[0] * p.x + self.0[1] * p.y + self.0[2] * p.z
    }
    pub fn plus(self, o: M3) -> M3 {
        M3([self.0[0] + o.0[0], self.0[1] + o.0[1], self.0[2] + o.0[2]])
    }
    pub fn flip(self) -> M3 {
        let [a, b, c] = self.0;
        M3([v3(a.x, b.x, c.x), v3(a.y, b.y, c.y), v3(a.z, b.z, c.z)])
    }
    pub fn times(self, o: M3) -> M3 {
        M3([self.at(o.0[0]), self.at(o.0[1]), self.at(o.0[2])])
    }
    pub fn inv(self) -> M3 {
        let [a, b, c] = self.0;
        let r = [b.cross(c), c.cross(a), a.cross(b)];
        let d = a.dot(r[0]);
        if d.abs() < 1e-30 {
            return M3::ZERO;
        }
        let k = 1.0 / d;
        M3([r[0] * k, r[1] * k, r[2] * k]).flip()
    }
    /// `turn * self * turn^-1`: a thing's own matrix, in the world.
    pub fn turned(self, turn: M3) -> M3 {
        turn.times(self).times(turn.flip())
    }
    /// How a push at `r` answers: the part that turning adds, `-[r] I [r]`.
    pub fn arm(self, r: V3) -> M3 {
        let col = |e: V3| self.at(r.cross(e)).cross(r);
        M3([col(v3(1.0, 0.0, 0.0)), col(v3(0.0, 1.0, 0.0)), col(v3(0.0, 0.0, 1.0))])
    }
}
