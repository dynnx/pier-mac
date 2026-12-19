//! Version 1.3.2 and older install as "Harbor Plus.app". The updater puts the new app in the old
//! one's place, so an updated app is Pier inside "Harbor Plus.app". The first start after that
//! update names the bundle "Pier.app" and opens it again from there. Whatever goes wrong, the app
//! just starts where it is.
//!
//! The one thing lost is a link or file the app was opened with through Finder: macOS hands that
//! to this process after it has gone. The start after an update comes from the updater, without one.

use std::ffi::{CString, OsString};
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

const PLUS: &str = "io.github.dynnx.harborplus";
const OLD: &str = "Harbor Plus.app";
const NEW: &str = "Pier.app";

/// The bundle to rename and its new place, or None to start as usual.
fn plan(identifier: &str, executable: &Path) -> Option<(PathBuf, PathBuf)> {
    if identifier != PLUS {
        return None;
    }
    let macos = executable.parent()?;
    let contents = macos.parent()?;
    let old = contents.parent()?;
    if macos.file_name()? != "MacOS"
        || contents.file_name()? != "Contents"
        || old.file_name()? != OLD
    {
        return None;
    }
    let folder = old.parent()?;
    let new = folder.join(NEW);
    // A link counts as something too. Only a clear "nothing there" goes on.
    let free = matches!(new.symlink_metadata(), Err(e) if e.kind() == std::io::ErrorKind::NotFound);
    (free && writable(folder)).then(|| (old.to_path_buf(), new))
}

fn writable(folder: &Path) -> bool {
    CString::new(folder.as_os_str().as_bytes())
        .is_ok_and(|path| unsafe { libc::access(path.as_ptr(), libc::W_OK) } == 0)
}

/// A rename that fails when there is something at `to`, even if it appeared a moment ago.
fn rename(from: &Path, to: &Path) -> std::io::Result<()> {
    let from = CString::new(from.as_os_str().as_bytes())?;
    let to = CString::new(to.as_os_str().as_bytes())?;
    match unsafe { libc::renamex_np(from.as_ptr(), to.as_ptr(), libc::RENAME_EXCL) } {
        0 => Ok(()),
        _ => Err(std::io::Error::last_os_error()),
    }
}

/// `-n`: this process still counts as the running app until it ends.
fn reopen(app: &Path, args: &[OsString]) -> bool {
    Command::new("/usr/bin/open")
        .arg("-n")
        .arg(app)
        .arg("--args")
        .args(args)
        .stdin(Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

/// True when the renamed app is open and this process should end.
fn move_and_open(old: &Path, new: &Path, open: impl FnOnce(&Path) -> bool) -> bool {
    if let Err(error) = rename(old, new) {
        eprintln!("[harbor::bundle-name] kept the old name: {error}");
        return false;
    }
    if open(new) {
        return true;
    }
    // Back to where this process was started from, or it would not find its own files.
    match rename(new, old) {
        Ok(()) => {
            eprintln!("[harbor::bundle-name] could not open the renamed app, kept the old name")
        }
        Err(error) => eprintln!("[harbor::bundle-name] could not open the renamed app: {error}"),
    }
    false
}

/// Call before anything else of the app starts. It cannot loop: a renamed app no longer matches.
pub fn run(identifier: &str) {
    let Some((old, new)) = std::env::current_exe()
        .ok()
        .and_then(|exe| plan(identifier, &exe))
    else {
        return;
    };
    let args: Vec<OsString> = std::env::args_os().skip(1).collect();
    if move_and_open(&old, &new, |app| reopen(app, &args)) {
        std::process::exit(0);
    }
    if !old.exists() {
        // It could not be moved back either, so go on from where the app is now.
        use std::os::unix::process::CommandExt;
        let name = std::env::current_exe()
            .ok()
            .and_then(|exe| exe.file_name().map(OsString::from));
        if let Some(name) = name {
            let error = Command::new(new.join("Contents/MacOS").join(name))
                .args(&args)
                .exec();
            eprintln!("[harbor::bundle-name] could not start from the new place: {error}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);
    impl Folder {
        fn new(name: &str) -> Self {
            let dir =
                std::env::temp_dir().join(format!("harbor-bundle-{}-{name}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
        fn app(&self, name: &str) -> PathBuf {
            let macos = self.0.join(name).join("Contents/MacOS");
            std::fs::create_dir_all(&macos).unwrap();
            std::fs::write(macos.join("harbor"), name).unwrap();
            macos.join("harbor")
        }
        fn names(&self) -> Vec<String> {
            let mut names: Vec<String> = std::fs::read_dir(&self.0)
                .unwrap()
                .map(|e| e.unwrap().file_name().into_string().unwrap())
                .collect();
            names.sort();
            names
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn an_updated_app_gets_the_new_name() {
        let dir = Folder::new("plain");
        let exe = dir.app(OLD);
        assert_eq!(plan(PLUS, &exe), Some((dir.0.join(OLD), dir.0.join(NEW))));
    }

    #[test]
    fn every_other_app_stays_as_it_is() {
        let dir = Folder::new("others");
        for name in [
            "Pier.app",
            "Harbor.app",
            "harbor plus.app",
            "Harbor Plus 2.app",
            "Harbor Plus",
        ] {
            let exe = dir.app(name);
            std::fs::rename(dir.0.join(name), dir.0.join("away")).unwrap();
            assert_eq!(plan(PLUS, &exe), None, "{name}");
            std::fs::remove_dir_all(dir.0.join("away")).unwrap();
        }
        let exe = dir.app(OLD);
        for id in ["app.harbor", "io.github.dynnx.harborplus.check", ""] {
            assert_eq!(plan(id, &exe), None, "{id}");
        }
        // Not laid out like an app, such as a loose binary in a build folder.
        assert_eq!(plan(PLUS, &dir.0.join(OLD).join("harbor")), None);
        assert_eq!(plan(PLUS, Path::new("harbor")), None);
    }

    #[test]
    fn a_pier_that_is_already_there_is_left_alone() {
        let dir = Folder::new("taken");
        let exe = dir.app(OLD);
        dir.app(NEW);
        assert_eq!(plan(PLUS, &exe), None);
        std::fs::remove_dir_all(dir.0.join(NEW)).unwrap();
        std::os::unix::fs::symlink("/nowhere", dir.0.join(NEW)).unwrap();
        assert_eq!(plan(PLUS, &exe), None);
    }

    #[test]
    fn a_folder_that_cannot_be_written_is_left_alone() {
        use std::os::unix::fs::PermissionsExt;
        let dir = Folder::new("locked");
        let exe = dir.app(OLD);
        std::fs::set_permissions(&dir.0, std::fs::Permissions::from_mode(0o555)).unwrap();
        let found = plan(PLUS, &exe);
        std::fs::set_permissions(&dir.0, std::fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(found, None);
    }

    #[test]
    fn the_move_happens_once_and_is_undone_when_opening_fails() {
        let dir = Folder::new("move");
        let exe = dir.app(OLD);
        let (old, new) = plan(PLUS, &exe).unwrap();
        assert!(!move_and_open(&old, &new, |app| {
            assert!(app.join("Contents/MacOS/harbor").is_file());
            false
        }));
        assert_eq!(dir.names(), [OLD]);
        assert!(move_and_open(&old, &new, |_| true));
        assert_eq!(dir.names(), [NEW]);
        assert_eq!(plan(PLUS, &new.join("Contents/MacOS/harbor")), None);
    }

    #[test]
    fn a_pier_that_appears_at_the_last_moment_is_not_replaced() {
        let dir = Folder::new("race");
        let exe = dir.app(OLD);
        let (old, new) = plan(PLUS, &exe).unwrap();
        std::fs::create_dir(&new).unwrap();
        assert!(!move_and_open(&old, &new, |_| panic!("must not open")));
        assert_eq!(dir.names(), [OLD, NEW]);
    }
}
