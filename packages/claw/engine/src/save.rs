//! A machine as bytes: which toys lie in it and how. Not the claw: that hangs above the hole again, and what it held falls.
//!
//! The first byte is the version. Then for each toy its kind (1), its tag (2), and when it is on its way 0 (1), or 1 and its
//! place and turn (7 times 4). Little endian.
use crate::machine::*;
use crate::math::*;
use crate::rig::Toy;
use crate::world::Steps;

/// Another number, and older saves are not read.
pub const VERSION: u8 = 1;
/// More than this is not a machine that somebody played.
const MOST: usize = 500;

impl Machine {
    pub fn save(&self) -> Vec<u8> {
        let mut out = vec![VERSION];
        for (i, item) in self.items.iter().enumerate() {
            if item.at != Where::Box {
                continue;
            }
            out.push(item.kind);
            out.extend(item.tag.to_le_bytes());
            out.push(1);
            let (p, q) = self.world.pose(i);
            for v in [p.x, p.y, p.z, q.x, q.y, q.z, q.w] {
                out.extend(v.to_le_bytes());
            }
        }
        for (kind, tag) in self.coming() {
            out.push(*kind);
            out.extend(tag.to_le_bytes());
            out.push(0);
        }
        out
    }

    /// Null when these bytes are not one of this version, or name a kind of toy that is not there.
    pub fn load(steps: Steps, kinds: Vec<Toy>, seed: u32, bytes: &[u8]) -> Option<Machine> {
        let (&version, mut rest) = bytes.split_first()?;
        if version != VERSION {
            return None;
        }
        let mut m = Machine::new(steps, kinds, seed);
        let mut coming = vec![];
        let mut count = 0;
        while !rest.is_empty() {
            let (head, more) = rest.split_at_checked(4)?;
            let (kind, tag) = (head[0], u16::from_le_bytes([head[1], head[2]]));
            count += 1;
            if kind as usize >= m.toys.len() || head[3] > 1 || count > MOST {
                return None;
            }
            rest = more;
            if head[3] == 0 {
                coming.push((kind, tag));
                continue;
            }
            let (body, more) = rest.split_at_checked(28)?;
            rest = more;
            let v: Vec<f32> = body.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
            let q = Quat { x: v[3], y: v[4], z: v[5], w: v[6] };
            let long = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w;
            let near = v[..3].iter().all(|v| v.abs() < 100.0);
            // Not a number is never between two others.
            if !near || !(0.9..1.1).contains(&long) {
                return None;
            }
            m.lay(kind, tag, v3(v[0], v[1], v[2]), q.unit());
        }
        m.pour(&coming);
        Some(m)
    }
}
