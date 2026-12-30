//! The physics of the chip pusher. `web.rs` is what the page sees, `bin/check` holds it against the
//! real world.

pub mod machine;
pub mod math;
pub mod parts;
pub mod save;
pub mod simd;
pub mod sizes;
pub mod touch;
#[cfg(target_arch = "wasm32")]
mod web;
pub mod world;
