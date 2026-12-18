//! Harbor Plus updates come from its own GitHub (dynnx/HarborMac), not upstream Harbor.
//!
//! The web side picks the release for the chosen channel (Public or Beta) from the GitHub releases
//! list and passes its tag here. This checks that release's `latest.json` with the updater
//! plugin, so the download is verified against the Harbor Plus key in tauri.mac-plus.conf.json.
//! The result has the same shape as the plugin's own `check`, so the web side can wrap it in the
//! plugin's `Update` class and reuse its download and install calls.

use serde::Serialize;
use tauri::{Manager, Runtime, Webview};
use tauri_plugin_updater::UpdaterExt;

const PLUS_ID: &str = "io.github.dynnx.harborplus";
const REPO_DOWNLOADS: &str = "https://github.com/dynnx/HarborMac/releases/download";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlusUpdate {
    rid: tauri::ResourceId,
    current_version: String,
    version: String,
    date: Option<String>,
    body: Option<String>,
    raw_json: serde_json::Value,
}

/// `vX.Y.Z` or `vX.Y.Z-beta.N`, nothing else, so the tag can go straight into a URL.
pub(crate) fn valid_tag(tag: &str) -> bool {
    let Some(rest) = tag.strip_prefix('v') else {
        return false;
    };
    let (core, pre) = match rest.split_once('-') {
        Some((core, pre)) => (core, Some(pre)),
        None => (rest, None),
    };
    let number = |s: &str| !s.is_empty() && s.len() <= 9 && s.bytes().all(|b| b.is_ascii_digit());
    let parts: Vec<&str> = core.split('.').collect();
    if parts.len() != 3 || !parts.iter().all(|p| number(p)) {
        return false;
    }
    match pre {
        None => true,
        Some(pre) => pre.strip_prefix("beta.").is_some_and(number),
    }
}

#[tauri::command]
pub async fn plus_update_check<R: Runtime>(
    webview: Webview<R>,
    tag: String,
    timeout_ms: Option<u64>,
) -> Result<Option<PlusUpdate>, String> {
    let id = webview.app_handle().config().identifier.clone();
    if id != PLUS_ID && !id.starts_with(&format!("{PLUS_ID}.")) {
        return Err("Harbor Plus updates are only for Harbor Plus.".into());
    }
    if !valid_tag(&tag) {
        return Err(format!("Not a Harbor Plus release tag: {tag}"));
    }
    let url = url::Url::parse(&format!("{REPO_DOWNLOADS}/{tag}/latest.json"))
        .map_err(|e| e.to_string())?;
    let mut builder = webview
        .updater_builder()
        .endpoints(vec![url])
        .map_err(|e| e.to_string())?;
    if let Some(ms) = timeout_ms {
        builder = builder.timeout(std::time::Duration::from_millis(ms));
    }
    let updater = builder.build().map_err(|e| e.to_string())?;
    let update = match updater.check().await {
        Ok(update) => update,
        // The release has no latest.json (still uploading, or not an app release).
        Err(tauri_plugin_updater::Error::ReleaseNotFound) => None,
        Err(e) => return Err(e.to_string()),
    };
    let Some(update) = update else {
        return Ok(None);
    };
    Ok(Some(PlusUpdate {
        current_version: update.current_version.clone(),
        version: update.version.clone(),
        date: None,
        body: update.body.clone(),
        raw_json: update.raw_json.clone(),
        rid: webview.resources_table().add(update),
    }))
}

#[cfg(test)]
mod tests {
    use super::valid_tag;

    #[test]
    fn tags() {
        for ok in ["v1.2.0", "v1.3.0-beta.1", "v10.20.30-beta.12"] {
            assert!(valid_tag(ok), "{ok}");
        }
        for bad in [
            "1.2.0", "v1.2", "v1.2.0-rc.1", "v1.2.0-beta", "v1.2.0-beta.x", "v1.2.0/../x",
            "v1.2.0-beta.1/x", "v1.2.0 ", "",
        ] {
            assert!(!valid_tag(bad), "{bad}");
        }
    }
}
