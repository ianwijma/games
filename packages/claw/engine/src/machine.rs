//! The machine itself: it pours the toys in, moves the claw, and sees what falls in the hole. No rules, no money: it only says
//! what happened.
use crate::math::*;
use crate::rig::*;
use crate::world::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Phase {
    /// Waits for the player.
    Steer = 0,
    Down = 1,
    Shut = 2,
    Up = 3,
    /// On its way to the hole.
    Home = 4,
    Open = 5,
}

/// How fast the claw goes and speeds up, in cm/s.
const GO: f32 = 24.0;
const GO_PULL: f32 = 90.0;
const LOWER: f32 = 28.0;
const LIFT: f32 = 20.0;
const ROPE_PULL: f32 = 140.0;
/// The rope, up and all the way down: then the tips just miss the floor.
pub const SHORT: f32 = 4.0;
pub const LONG: f32 = RAIL - TOP - 12.2;
/// The rope hangs this loose when the claw lies on something.
const SLACK: f32 = 0.6;
/// The tube around the cable, that slides out with it: it holds the claw below the rail, in gram/s2, up to so many centimetre.
/// Without it the claw slides off the pile and falls on its side.
const TUBE: f32 = 9.0e4;
const TUBE_GIVES: f32 = 6.0;
/// How hard a finger turns, in gram cm2/s2, times `grab`. At the tip that is 0.75 newton, the weight of 75 gram. The same at every
/// play: this claw never lets go on purpose.
pub const TORQUE: f32 = 1.0e6;
/// How hard the cable holds the claw up, and how fast it stops swinging.
const UPRIGHT: f32 = 2.5e6;
const CALMS: f32 = 1.0e5;
const SWING: f32 = 1200.0;

/// The open claw still gets a toy this far out of its way, and this near to the hole. The others are blown to the middle of where it
/// can go (`nudge`), so fast.
const NEAR: f32 = 2.5;
const RIM_NEAR: f32 = 8.0;
const MIDDLE: V3 = v3(7.0, 0.0, -2.0);
const BLOWS: f32 = 30.0;
const HOPS: f32 = 125.0;

/// Pictures between two toys that are poured in.
const POUR: u32 = 5;
/// Pictures that a place stays empty after its toy is gone: by then nothing remembers what it touched.
const EMPTY: u32 = 4;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Where {
    Box,
    /// In the hole, and still in sight.
    Won,
    Gone,
}
#[derive(Clone, Copy, Debug)]
pub struct Item {
    pub kind: u8,
    /// The number that the game gave it.
    pub tag: u16,
    pub at: Where,
    /// No other one ever had this number.
    pub serial: u32,
    /// Poured in, and nobody played since.
    pub fresh: bool,
    pub gone: u32,
}

pub struct Machine {
    pub world: World,
    pub toys: Vec<Toy>,
    pub items: Vec<Item>,
    pub phase: Phase,
    /// Pictures since this phase began.
    pub since: u32,
    pub time: u32,
    pub top: V3,
    pub speed: V3,
    pub rope: f32,
    pub pay: f32,
    /// The stick, from -1 to 1.
    pub stick: (f32, f32),
    /// How hard it grabs, and how fast it goes with the stick and to the hole. 1 is what the owner played and called good. The game
    /// sets them before the first play, and never in between: then it would cheat.
    pub grab: f32,
    pub pace: f32,
    /// The places of what fell in the hole in the last picture.
    pub fell: Vec<usize>,
    pour: Vec<(u8, u16)>,
    poured: u32,
    serial: u32,
    pub dice: Dice,
}

/// Where toys are poured in: not above the hole, and so far from the glass that the ears of a rabbit miss it.
const SLOTS: [(f32, f32); 5] = [(-14.5, -7.5), (14.5, 7.5), (0.0, -7.5), (14.5, -7.5), (2.5, 6.5)];

impl Machine {
    /// An empty box. `kinds`: what a toy can be.
    pub fn new(steps: Steps, kinds: Vec<Toy>, seed: u32) -> Machine {
        let mut world = World::new(steps, walls());
        world.claw(HOME, SHORT);
        Machine {
            world,
            toys: kinds,
            items: vec![],
            phase: Phase::Steer,
            since: 0,
            time: 0,
            top: HOME,
            speed: V3::ZERO,
            rope: SHORT,
            pay: 0.0,
            stick: (0.0, 0.0),
            grab: 1.0,
            pace: 1.0,
            fell: vec![],
            pour: vec![],
            poured: 0,
            serial: 0,
            dice: Dice(seed.wrapping_mul(7919).wrapping_add(17)),
        }
    }
    /// These toys come from above, one after the other, in an order that follows from the seed.
    pub fn pour(&mut self, toys: &[(u8, u16)]) {
        let mut some: Vec<(u8, u16)> = toys.iter().copied().filter(|t| (t.0 as usize) < self.toys.len()).collect();
        for n in (1..some.len()).rev() {
            some.swap(n, (self.dice.roll() * (n + 1) as f32) as usize);
        }
        self.pour.extend(some);
    }
    /// Lays one down where it was, as a save says.
    pub fn lay(&mut self, kind: u8, tag: u16, at: V3, q: Quat) -> usize {
        let i = self.items.iter().position(|i| i.at == Where::Gone && self.time > i.gone + EMPTY).unwrap_or(self.items.len());
        self.world.toy(i, &self.toys[kind as usize], at, q);
        self.serial += 1;
        let item = Item { kind, tag, at: Where::Box, serial: self.serial, fresh: false, gone: 0 };
        if i == self.items.len() {
            self.items.push(item);
        } else {
            self.items[i] = item;
        }
        i
    }
    pub fn pouring(&self) -> bool {
        !self.pour.is_empty()
    }
    /// How many are in the box, or on their way.
    pub fn left(&self) -> usize {
        self.items.iter().filter(|i| i.at == Where::Box).count() + self.pour.len()
    }
    /// Those that are still on their way, for a save.
    pub fn coming(&self) -> &[(u8, u16)] {
        &self.pour
    }
    pub fn drop(&mut self) -> bool {
        let ok = self.phase == Phase::Steer && !self.pouring();
        if ok {
            self.go(Phase::Down);
            for i in &mut self.items {
                i.fresh = false;
            }
        }
        ok
    }
    /// Are there fewer than `least` toys within reach? Then it blows the others to the middle: balls roll into the corners, and there
    /// no claw ever gets them. Not while the claw is at work. A hop lower than the glass around the hole, so nothing is won by it.
    pub fn nudge(&mut self, least: usize) {
        if self.phase != Phase::Steer || self.pouring() {
            return;
        }
        let all: Vec<(usize, V3)> = (0..self.items.len()).filter(|&i| self.items[i].at == Where::Box).map(|i| (i, self.world.pose(i).0)).collect();
        let out = |p: V3| {
            let far = p.x.abs() > REACH_X + NEAR || p.z < REACH_BACK - NEAR || p.z > REACH_FRONT + NEAR;
            // Beside the hole a finger comes down on the glass around it.
            far || (p.x < HOLE_X + RIM_NEAR && p.z > HOLE_Z - RIM_NEAR)
        };
        if all.iter().filter(|(_, p)| !out(*p)).count() >= least {
            return;
        }
        for (i, p) in all.into_iter().filter(|(_, p)| out(*p)) {
            let to = MIDDLE - p;
            self.world.kick(i, v3(to.x, 0.0, to.z).unit() * BLOWS + V3::UP * HOPS, V3::ZERO);
        }
    }
    fn go(&mut self, p: Phase) {
        self.phase = p;
        self.since = 0;
    }
    fn toward(now: f32, want: f32, step: f32) -> f32 {
        now + (want - now).clamp(-step, step)
    }

    /// One picture of 1/60 s.
    pub fn frame(&mut self) {
        self.time += 1;
        self.since += 1;
        self.pour_one();
        self.move_rail();
        self.move_claw();
        self.world.frame();
        self.top += self.speed * (1.0 / 60.0);
        self.hole();
    }

    fn pour_one(&mut self) {
        if self.time % POUR != 0 {
            return;
        }
        let Some((kind, tag)) = self.pour.pop() else { return };
        let (x, z) = SLOTS[self.poured as usize % SLOTS.len()];
        self.poured += 1;
        let at = v3(x + self.dice.between(-1.0, 1.0), RAIL + 12.0, z + self.dice.between(-1.0, 1.0));
        let q = self.dice.turn();
        let i = self.lay(kind, tag, at, q);
        self.items[i].fresh = true;
        self.world.kick(i, v3(0.0, -60.0, 0.0), v3(self.dice.between(-2.0, 2.0), 0.0, self.dice.between(-2.0, 2.0)));
    }

    /// Where the top of the rope goes: with the stick, or to the hole.
    fn move_rail(&mut self) {
        let dt = 1.0 / 60.0;
        let (go, pull) = (GO * self.pace, GO_PULL * self.pace);
        let mut want = V3::ZERO;
        match self.phase {
            Phase::Steer => {
                let l = (self.stick.0 * self.stick.0 + self.stick.1 * self.stick.1).sqrt().max(1.0);
                want = v3(self.stick.0 / l * go, 0.0, self.stick.1 / l * go);
            }
            Phase::Home => {
                let d = HOME - self.top;
                let far = d.len();
                // Slower at the end, so it stops above the hole.
                want = d.unit() * go.min((2.0 * pull * 0.6 * far).sqrt()).min(far / dt);
            }
            _ => {}
        }
        let mut speed = v3(
            Self::toward(self.speed.x, want.x, pull * dt),
            0.0,
            Self::toward(self.speed.z, want.z, pull * dt),
        );
        // It stops before the glass.
        for (at, v, lo, hi) in [(self.top.x, &mut speed.x, -REACH_X, REACH_X), (self.top.z, &mut speed.z, REACH_BACK, REACH_FRONT)] {
            let room = if *v > 0.0 { hi - at } else { at - lo }.max(0.0);
            let most = (2.0 * pull * room).sqrt().min(room / dt);
            *v = v.clamp(-most, most);
        }
        self.speed = speed;
    }

    /// The rope and the fingers.
    fn move_claw(&mut self) {
        let dt = 1.0 / 60.0;
        let hub = self.world.claw_pose(0);
        let tied = hub.0 + hub.1.turn(V3::UP * TOP);
        let loose = self.rope - (self.top - tied).len();
        let mut turn = 3.0;
        let mut pay = 0.0;
        match self.phase {
            Phase::Steer | Phase::Home => {}
            Phase::Down => {
                pay = LOWER.min((2.0 * ROPE_PULL * (LONG - self.rope).max(0.0)).sqrt());
                if loose > SLACK || LONG - self.rope < 0.05 {
                    self.pay = 0.0;
                    pay = 0.0;
                    self.go(Phase::Shut);
                }
            }
            Phase::Shut => {
                if self.since > 75 {
                    self.go(Phase::Up);
                }
            }
            Phase::Up => {
                pay = -LIFT.min((2.0 * ROPE_PULL * (self.rope - SHORT).max(0.0)).sqrt());
                if self.rope - SHORT < 0.05 {
                    pay = 0.0;
                    self.go(Phase::Home);
                }
            }
            Phase::Open => {
                if self.since > 60 {
                    self.go(Phase::Steer);
                }
            }
        }
        if self.phase == Phase::Home && self.since > 30 && (HOME - self.top).len() < 0.1 && self.speed.len() < 1.0 {
            self.speed = V3::ZERO;
            self.go(Phase::Open);
        }
        let holds = match self.phase {
            Phase::Shut => self.since > 12,
            Phase::Up | Phase::Home => true,
            Phase::Open => self.since < 18,
            _ => false,
        };
        let torque = if holds {
            turn = -2.4;
            TORQUE * self.grab
        } else {
            TORQUE * 1.5
        };
        self.pay = Self::toward(self.pay, pay, ROPE_PULL * dt);
        if self.phase != Phase::Down && self.phase != Phase::Up {
            self.pay = 0.0;
        }
        self.rope = (self.rope + self.pay * dt).clamp(SHORT, LONG);

        // The cable: it holds the claw up a bit, does not like to be twisted, and stops swinging in the end.
        let (v, w) = self.world.claw_speed();
        let up = hub.1.turn(V3::UP);
        let yaw = 2.0 * libm::atan2f(hub.1.y, hub.1.w.abs()) * hub.1.w.signum();
        let swing = v - self.speed;
        // The tube only counts when it is out: up at the rail the claw swings freely.
        let out = ((self.rope - SHORT) / 10.0).clamp(0.0, 1.0);
        let mut aside = v3(self.top.x - tied.x, 0.0, self.top.z - tied.z);
        if aside.len() > TUBE_GIVES {
            aside = aside.unit() * TUBE_GIVES;
        }
        self.world.steer(&Steer {
            top: self.top,
            speed: self.speed,
            rope: self.rope,
            pay_out: self.pay,
            torque,
            turn,
            push: v3(-swing.x, 0.0, -swing.z) * SWING + aside * (TUBE * out),
            twist: up.cross(V3::UP) * UPRIGHT + V3::UP * (-yaw * UPRIGHT) - w * CALMS,
        });
    }

    /// What fell in the hole?
    fn hole(&mut self) {
        self.fell.clear();
        for i in 0..self.items.len() {
            let item = self.items[i];
            if item.at == Where::Gone {
                continue;
            }
            let y = self.world.pose(i).0.y;
            let gone = if y < WON && item.at == Where::Box {
                if item.fresh {
                    // It rolled in before anybody played: once more.
                    self.pour.push((item.kind, item.tag));
                } else {
                    self.items[i].at = Where::Won;
                    self.fell.push(i);
                }
                item.fresh
            } else {
                y < GONE
            };
            if gone {
                self.items[i].at = Where::Gone;
                self.items[i].gone = self.time;
                self.world.remove(i);
            }
        }
    }

    /// Runs until the pile lies there: for a machine that somebody finds full.
    pub fn settle(&mut self, extra: u32) {
        while self.pouring() {
            self.frame();
        }
        for _ in 0..extra {
            self.frame();
        }
    }
    /// The highest toy that the claw has with it: near the claw, and lower than its middle.
    pub fn held(&self) -> Option<usize> {
        let hub = self.world.claw_pose(0).0;
        (0..self.items.len())
            .filter(|&i| self.items[i].at == Where::Box)
            .filter(|&i| {
                let at = self.world.pose(i).0;
                let d = at - hub;
                d.y < 0.0 && d.y > -26.0 && d.x * d.x + d.z * d.z < 150.0 && at.y > 20.0
            })
            .max_by(|&a, &b| self.world.pose(a).0.y.total_cmp(&self.world.pose(b).0.y))
    }
    /// Equal numbers mean equal machines, to the last bit.
    pub fn hash(&self) -> u32 {
        (0..self.items.len()).fold(0u32, |h, i| {
            let p = self.world.pose(i).0;
            [p.x, p.y, p.z].iter().fold(h, |h, v| h.rotate_left(5) ^ v.to_bits())
        })
    }
}
