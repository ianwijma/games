//! Four numbers at once, on a PC (SSE2, for the checks) and in the browser (WebAssembly simd128).

#![allow(clippy::missing_safety_doc)]

#[cfg(target_arch = "x86_64")]
use core::arch::x86_64::*;

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
use core::arch::wasm32::*;

use std::ops::{Add, Mul, Sub};

#[cfg(target_arch = "x86_64")]
type Raw = __m128;
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
type Raw = v128;

#[derive(Clone, Copy)]
#[repr(transparent)]
pub struct F4(Raw);

macro_rules! two {
    ($sse:ident, $wasm:ident, $a:expr, $b:expr) => {{
        #[cfg(target_arch = "x86_64")]
        unsafe {
            F4($sse($a.0, $b.0))
        }
        #[cfg(target_arch = "wasm32")]
        {
            F4($wasm($a.0, $b.0))
        }
    }};
}

impl F4 {
    #[inline(always)]
    pub fn all(x: f32) -> F4 {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            F4(_mm_set1_ps(x))
        }
        #[cfg(target_arch = "wasm32")]
        F4(f32x4_splat(x))
    }
    #[inline(always)]
    pub fn of(x: [f32; 4]) -> F4 {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            F4(_mm_loadu_ps(x.as_ptr()))
        }
        #[cfg(target_arch = "wasm32")]
        F4(f32x4(x[0], x[1], x[2], x[3]))
    }
    #[inline(always)]
    pub fn get(self) -> [f32; 4] {
        let mut o = [0.0f32; 4];
        unsafe { self.store(o.as_mut_ptr()) };
        o
    }
    #[inline(always)]
    pub unsafe fn load(p: *const f32) -> F4 {
        #[cfg(target_arch = "x86_64")]
        {
            F4(_mm_loadu_ps(p))
        }
        #[cfg(target_arch = "wasm32")]
        {
            F4(v128_load(p as *const v128))
        }
    }
    #[inline(always)]
    pub unsafe fn store(self, p: *mut f32) {
        #[cfg(target_arch = "x86_64")]
        _mm_storeu_ps(p, self.0);
        #[cfg(target_arch = "wasm32")]
        v128_store(p as *mut v128, self.0);
    }
    #[inline(always)]
    pub fn min(self, o: F4) -> F4 {
        two!(_mm_min_ps, f32x4_pmin, self, o)
    }
    #[inline(always)]
    pub fn max(self, o: F4) -> F4 {
        two!(_mm_max_ps, f32x4_pmax, self, o)
    }
    #[inline(always)]
    pub fn over(self, o: F4) -> F4 {
        two!(_mm_div_ps, f32x4_div, self, o)
    }
    #[inline(always)]
    pub fn sqrt(self) -> F4 {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            F4(_mm_sqrt_ps(self.0))
        }
        #[cfg(target_arch = "wasm32")]
        F4(f32x4_sqrt(self.0))
    }
    /// Per lane: where `self` is above zero take `a`, else `b`.
    #[inline(always)]
    pub fn if_pos(self, a: F4, b: F4) -> F4 {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            let m = _mm_cmpgt_ps(self.0, _mm_setzero_ps());
            F4(_mm_or_ps(_mm_and_ps(m, a.0), _mm_andnot_ps(m, b.0)))
        }
        #[cfg(target_arch = "wasm32")]
        F4(v128_bitselect(a.0, b.0, f32x4_gt(self.0, f32x4_splat(0.0))))
    }
}

impl Add for F4 {
    type Output = F4;
    #[inline(always)]
    fn add(self, o: F4) -> F4 {
        two!(_mm_add_ps, f32x4_add, self, o)
    }
}
impl Sub for F4 {
    type Output = F4;
    #[inline(always)]
    fn sub(self, o: F4) -> F4 {
        two!(_mm_sub_ps, f32x4_sub, self, o)
    }
}
impl Mul for F4 {
    type Output = F4;
    #[inline(always)]
    fn mul(self, o: F4) -> F4 {
        two!(_mm_mul_ps, f32x4_mul, self, o)
    }
}

/// Turns four rows into four columns.
#[inline(always)]
pub fn turn(a: F4, b: F4, c: F4, d: F4) -> (F4, F4, F4, F4) {
    #[cfg(target_arch = "x86_64")]
    unsafe {
        let (t0, t1) = (_mm_unpacklo_ps(a.0, b.0), _mm_unpackhi_ps(a.0, b.0));
        let (t2, t3) = (_mm_unpacklo_ps(c.0, d.0), _mm_unpackhi_ps(c.0, d.0));
        (F4(_mm_movelh_ps(t0, t2)), F4(_mm_movehl_ps(t2, t0)), F4(_mm_movelh_ps(t1, t3)), F4(_mm_movehl_ps(t3, t1)))
    }
    #[cfg(target_arch = "wasm32")]
    {
        let (t0, t1) = (i32x4_shuffle::<0, 4, 1, 5>(a.0, b.0), i32x4_shuffle::<2, 6, 3, 7>(a.0, b.0));
        let (t2, t3) = (i32x4_shuffle::<0, 4, 1, 5>(c.0, d.0), i32x4_shuffle::<2, 6, 3, 7>(c.0, d.0));
        (
            F4(i64x2_shuffle::<0, 2>(t0, t2)),
            F4(i64x2_shuffle::<1, 3>(t0, t2)),
            F4(i64x2_shuffle::<0, 2>(t1, t3)),
            F4(i64x2_shuffle::<1, 3>(t1, t3)),
        )
    }
}

/// Four directions at once.
#[derive(Clone, Copy)]
pub struct W3 {
    pub x: F4,
    pub y: F4,
    pub z: F4,
}

impl W3 {
    #[inline(always)]
    pub fn of(v: [crate::math::V3; 4]) -> W3 {
        W3 {
            x: F4::of([v[0].x, v[1].x, v[2].x, v[3].x]),
            y: F4::of([v[0].y, v[1].y, v[2].y, v[3].y]),
            z: F4::of([v[0].z, v[1].z, v[2].z, v[3].z]),
        }
    }
    #[inline(always)]
    pub fn dot(self, o: W3) -> F4 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }
    #[inline(always)]
    pub fn cross(self, o: W3) -> W3 {
        W3 { x: self.y * o.z - self.z * o.y, y: self.z * o.x - self.x * o.z, z: self.x * o.y - self.y * o.x }
    }
    #[inline(always)]
    pub fn times(self, k: F4) -> W3 {
        W3 { x: self.x * k, y: self.y * k, z: self.z * k }
    }
    #[inline(always)]
    pub fn plus(self, o: W3, k: F4) -> W3 {
        W3 { x: self.x + o.x * k, y: self.y + o.y * k, z: self.z + o.z * k }
    }
    #[inline(always)]
    pub fn minus(self, o: W3, k: F4) -> W3 {
        W3 { x: self.x - o.x * k, y: self.y - o.y * k, z: self.z - o.z * k }
    }
}
impl Sub for W3 {
    type Output = W3;
    #[inline(always)]
    fn sub(self, o: W3) -> W3 {
        W3 { x: self.x - o.x, y: self.y - o.y, z: self.z - o.z }
    }
}
