//! Music reports nothing on its own, so its readings are turned into the moments the player cares
//! about here, apart from any process or clock so the rules can be tested.
use serde::Deserialize;

/// Readings arrive at most half a second apart, and five times a second near the end.
const END_WINDOW: f64 = 2.5;
/// How long a song may take to come down from Apple before Harbor gives up on it.
const START_LIMIT: f64 = 20.0;
/// Right after a command Music can still report the moment before it.
const SETTLE: f64 = 0.8;

#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
pub struct Reading {
    pub state: String,
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub position: f64,
    #[serde(default)]
    pub duration: f64,
    #[serde(default)]
    pub code: i64,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Step {
    /// Nothing worth telling the interface.
    Wait,
    Started,
    Progress,
    /// The song played out. `silence` is set when Music already moved on and must be stopped.
    Ended {
        silence: bool,
    },
    /// Someone chose something else in Music, or closed it.
    Left,
    Refused,
    NeverStarted,
}

#[derive(Debug, Clone, Default)]
pub struct Follower {
    id: String,
    started_at: f64,
    settle_until: f64,
    furthest: f64,
    last_seen: f64,
    pub loaded: bool,
    pub paused: bool,
    pub position: f64,
    pub duration: f64,
    pub listened: f64,
}

impl Follower {
    pub fn new(id: &str, now: f64) -> Self {
        Self {
            id: id.to_string(),
            started_at: now,
            last_seen: now,
            ..Self::default()
        }
    }

    pub fn moved_to(&mut self, position: f64, now: f64) {
        self.position = position;
        self.furthest = position;
        self.settle_until = now + SETTLE;
    }

    pub fn set_paused(&mut self, paused: bool, now: f64) {
        self.paused = paused;
        self.settle_until = now + SETTLE;
    }

    fn near_end(&self) -> bool {
        self.duration > 0.0 && self.furthest + END_WINDOW >= self.duration
    }

    fn waiting(&self, now: f64) -> Step {
        if now - self.started_at > START_LIMIT {
            Step::NeverStarted
        } else {
            Step::Wait
        }
    }

    pub fn step(&mut self, reading: &Reading, now: f64) -> Step {
        let elapsed = (now - self.last_seen).clamp(0.0, 1.5);
        self.last_seen = now;
        if matches!(reading.code, -1743 | -1744) {
            return Step::Refused;
        }
        if now < self.settle_until || reading.state == "busy" {
            return if self.loaded {
                Step::Wait
            } else {
                self.waiting(now)
            };
        }
        let playing = matches!(
            reading.state.as_str(),
            "playing" | "fast forwarding" | "rewinding"
        );
        if !self.loaded {
            if reading.state == "closed" {
                return Step::NeverStarted;
            }
            if reading.id != self.id || !playing {
                return self.waiting(now);
            }
            self.loaded = true;
            self.read(reading, false);
            return Step::Started;
        }
        if reading.state == "closed" {
            return if self.near_end() {
                Step::Ended { silence: false }
            } else {
                Step::Left
            };
        }
        if reading.state == "stopped" || reading.id != self.id {
            return if self.near_end() {
                Step::Ended { silence: playing }
            } else {
                Step::Left
            };
        }
        // Music set to repeat starts the same song over instead of stopping.
        if self.near_end() && reading.position + END_WINDOW < self.furthest.min(END_WINDOW * 2.0) {
            return Step::Ended { silence: playing };
        }
        if playing {
            self.listened += elapsed;
        }
        self.read(reading, !playing);
        Step::Progress
    }

    fn read(&mut self, reading: &Reading, paused: bool) {
        self.paused = paused;
        self.position = reading.position;
        self.furthest = self.furthest.max(reading.position);
        if reading.duration > 0.0 {
            self.duration = reading.duration;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reading(state: &str, id: &str, position: f64) -> Reading {
        Reading {
            state: state.to_string(),
            id: id.to_string(),
            position,
            duration: 100.0,
            code: 0,
        }
    }

    fn started() -> Follower {
        let mut follower = Follower::new("A1", 0.0);
        assert_eq!(
            follower.step(&reading("playing", "A1", 0.2), 1.0),
            Step::Started
        );
        follower
    }

    #[test]
    fn the_previous_song_is_not_mistaken_for_the_new_one() {
        let mut follower = Follower::new("A1", 0.0);
        assert_eq!(
            follower.step(&reading("paused", "B2", 50.0), 0.5),
            Step::Wait
        );
        assert_eq!(
            follower.step(&reading("playing", "B2", 50.0), 1.0),
            Step::Wait
        );
        assert_eq!(
            follower.step(&reading("playing", "A1", 0.1), 1.5),
            Step::Started
        );
    }

    #[test]
    fn a_song_that_never_starts_is_given_up_on() {
        let mut follower = Follower::new("A1", 0.0);
        assert_eq!(
            follower.step(&reading("stopped", "", 0.0), 19.0),
            Step::Wait
        );
        assert_eq!(
            follower.step(&reading("stopped", "", 0.0), 21.0),
            Step::NeverStarted
        );
    }

    #[test]
    fn stopping_at_the_end_ends_the_song_and_stopping_early_does_not() {
        let mut follower = started();
        assert_eq!(follower.step(&reading("stopped", "", 0.0), 2.0), Step::Left);
        let mut follower = started();
        assert_eq!(
            follower.step(&reading("playing", "A1", 99.0), 2.0),
            Step::Progress
        );
        assert_eq!(
            follower.step(&reading("stopped", "", 0.0), 2.2),
            Step::Ended { silence: false }
        );
    }

    #[test]
    fn music_moving_on_by_itself_is_an_end_that_must_be_silenced() {
        let mut follower = started();
        follower.step(&reading("playing", "A1", 98.8), 2.0);
        assert_eq!(
            follower.step(&reading("playing", "B2", 0.1), 2.2),
            Step::Ended { silence: true }
        );
    }

    #[test]
    fn repeat_one_still_ends_the_song() {
        let mut follower = started();
        follower.step(&reading("playing", "A1", 99.4), 2.0);
        assert_eq!(
            follower.step(&reading("playing", "A1", 0.2), 2.2),
            Step::Ended { silence: true }
        );
    }

    #[test]
    fn choosing_another_song_in_music_is_left_alone() {
        let mut follower = started();
        follower.step(&reading("playing", "A1", 40.0), 2.0);
        assert_eq!(
            follower.step(&reading("playing", "B2", 0.1), 2.5),
            Step::Left
        );
    }

    #[test]
    fn jumping_back_from_the_end_is_not_the_end() {
        let mut follower = started();
        follower.step(&reading("playing", "A1", 99.0), 2.0);
        follower.moved_to(1.0, 2.1);
        assert_eq!(
            follower.step(&reading("playing", "A1", 99.2), 2.2),
            Step::Wait
        );
        assert_eq!(
            follower.step(&reading("playing", "A1", 1.9), 3.1),
            Step::Progress
        );
        assert_eq!(follower.position, 1.9);
    }

    #[test]
    fn pausing_in_music_is_followed_and_only_playing_counts_as_listening() {
        let mut follower = started();
        follower.step(&reading("playing", "A1", 1.0), 2.0);
        assert_eq!(
            follower.step(&reading("paused", "A1", 1.2), 2.5),
            Step::Progress
        );
        assert!(follower.paused);
        follower.step(&reading("paused", "A1", 1.2), 60.0);
        assert!((follower.listened - 1.0).abs() < 0.001);
    }

    #[test]
    fn a_refused_permission_is_reported_at_once() {
        let mut follower = Follower::new("A1", 0.0);
        let refused = Reading {
            state: "busy".into(),
            code: -1743,
            ..Reading::default()
        };
        assert_eq!(follower.step(&refused, 0.1), Step::Refused);
    }
}
