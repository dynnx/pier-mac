// Streams one JSON line per reading on stderr, the only stream osascript does not buffer.
ObjC.import("unistd");

function run() {
  const music = Application("Music");
  let wait = 0.5;
  // Once Harbor is gone this helper is handed to launchd, so it must not outlive the app.
  while ($.getppid() !== 1) {
    let reading;
    if (!music.running()) {
      reading = { state: "closed" };
    } else {
      try {
        const state = music.playerState();
        if (state === "stopped") {
          reading = { state };
        } else {
          const track = music.currentTrack;
          reading = {
            state,
            id: track.persistentID(),
            position: music.playerPosition() || 0,
            duration: track.duration() || 0,
          };
        }
      } catch (error) {
        reading = { state: "busy", code: error.errorNumber || 0 };
      }
    }
    console.log(JSON.stringify(reading));
    if (reading.state === "closed") return;
    const left = (reading.duration || 0) - (reading.position || 0);
    wait = reading.state === "playing" && left < 6 ? 0.2 : 0.5;
    delay(wait);
  }
}
