//! The set of chip sizes that comes with the engine: five, from 20 to 39 mm. A game can take others
//! (`Kit::chips`), but only for this set there is a played table (`save.rs`), and the checks play with it.

use crate::machine::Chip;

/// Half as wide as the chips of size 1 to 4. Size 0 is the usual one of 24 mm.
pub const SIZES: [f32; 4] = [1.0, 1.4, 1.65, 1.95];
/// So many rows of pins fit on the board: the ways between them are wide enough for 39 mm.
pub const ROWS: usize = 4;
/// What lies on the played table: how often every size, from 0 on.
pub const OFTEN: [usize; 5] = [6, 6, 3, 2, 1];

/// Chips in this mix, one after the other. Which one it is, is also its tag.
pub fn mixed(often: &[usize], n: usize) -> Vec<Chip> {
    let bag: Vec<u8> = often.iter().enumerate().flat_map(|(size, times)| std::iter::repeat_n(size as u8, *times)).collect();
    // A step that shares nothing with how many there are in the bag, so all of them get their turn.
    let step = (bag.len() / 2 + 1..).find(|s| (2..=*s).all(|d| s % d > 0 || bag.len() % d > 0)).unwrap_or(1);
    (0..n).map(|k| bag[k * step % bag.len()]).map(|size| Chip { tag: size as u16, size }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_mix_has_every_size_as_often_as_asked() {
        for often in [&OFTEN[..], &[3], &[40, 25, 25, 8, 1], &[0, 2, 5]] {
            let all = mixed(often, often.iter().sum());
            for (size, times) in often.iter().enumerate() {
                assert_eq!(all.iter().filter(|c| c.size as usize == size).count(), *times, "{often:?}");
            }
        }
    }
}
