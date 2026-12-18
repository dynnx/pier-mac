/**
 * Harbor Plus, this fork's own Mac build, updates from its own GitHub instead of upstream Harbor.
 * scripts/mac-build.sh sets these at build time; every other build leaves them unset.
 */
const env = import.meta.env as Record<string, string | undefined> | undefined;

export const IS_HARBOR_PLUS = env?.VITE_HARBOR_PLUS === "1";

/** The full Harbor Plus version, `-beta.N` included (`version` in tauri.mac-plus.conf.json). */
export const PLUS_VERSION = (IS_HARBOR_PLUS && env?.VITE_HARBOR_PLUS_VERSION) || "";
