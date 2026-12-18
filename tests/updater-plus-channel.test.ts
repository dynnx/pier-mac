import assert from "node:assert/strict";
import test from "node:test";
import {
  comparePlusVersionStrings,
  parsePlusTag,
  pickPlusRelease,
  plusAutoCheckDue,
  PLUS_CHECK_INTERVAL_MS,
  type PlusGithubRelease,
} from "../src/lib/updater/plus-channel.ts";
import { GITHUB_REPOSITORY, IS_HARBOR_PLUS } from "../src/lib/updater/release-links.ts";

test("versions order beta below its release and above the previous one", () => {
  const ordered = [
    "1.2.9",
    "1.3.0-beta.1",
    "1.3.0-beta.2",
    "1.3.0-beta.10",
    "1.3.0",
    "1.3.1-beta.1",
  ];
  for (let i = 0; i < ordered.length; i++) {
    for (let j = 0; j < ordered.length; j++) {
      assert.equal(
        comparePlusVersionStrings(ordered[i], ordered[j]),
        Math.sign(i - j),
        `${ordered[i]} vs ${ordered[j]}`,
      );
    }
  }
});

test("only vX.Y.Z and vX.Y.Z-beta.N tags count", () => {
  assert.deepEqual(parsePlusTag("v1.3.0-beta.2"), { major: 1, minor: 3, patch: 0, beta: 2 });
  assert.deepEqual(parsePlusTag("v1.3.0"), { major: 1, minor: 3, patch: 0, beta: null });
  for (const tag of [
    "1.3.0",
    "v1.3",
    "v1.3.0-rc.1",
    "v1.3.0-beta",
    "v1.3.0-stable",
    "vx",
    "v1.3.0/x",
  ]) {
    assert.equal(parsePlusTag(tag), null, tag);
  }
});

const releases: PlusGithubRelease[] = [
  { tag_name: "v1.4.0-beta.1", prerelease: true, draft: true, body: "draft" },
  { tag_name: "v1.3.1-beta.2", prerelease: true, body: "beta two", html_url: "https://x/b2" },
  { tag_name: "v1.3.1-beta.1", prerelease: true },
  { tag_name: "v1.3.0", prerelease: false, body: "public", html_url: "https://x/p" },
  { tag_name: "1.9.0", prerelease: false },
  { tag_name: "v1.8.0-rc.1", prerelease: true },
  { tag_name: "v1.2.0", prerelease: false },
];

test("public sees only public releases; drafts and odd tags are skipped", () => {
  assert.deepEqual(pickPlusRelease(releases, "public"), {
    tag: "v1.3.0",
    version: "1.3.0",
    beta: false,
    notes: "public",
    url: "https://x/p",
  });
});

test("beta gets the newest of beta and public", () => {
  assert.equal(pickPlusRelease(releases, "beta")?.tag, "v1.3.1-beta.2");
  const withNewerPublic = [...releases, { tag_name: "v1.3.1", prerelease: false }];
  assert.equal(pickPlusRelease(withNewerPublic, "beta")?.tag, "v1.3.1");
  assert.equal(pickPlusRelease(withNewerPublic, "beta")?.beta, false);
});

test("a pre-release with a plain tag stays out of public", () => {
  const list = [{ tag_name: "v2.0.0", prerelease: true }, { tag_name: "v1.0.0" }];
  assert.equal(pickPlusRelease(list, "public")?.tag, "v1.0.0");
  assert.equal(pickPlusRelease(list, "beta")?.tag, "v2.0.0");
  assert.equal(pickPlusRelease([], "beta"), null);
});

test("automatic checks wait 6 hours and never run during playback", () => {
  const now = 1_000_000_000_000;
  assert.equal(plusAutoCheckDue(null, now, false), true);
  assert.equal(plusAutoCheckDue(now - PLUS_CHECK_INTERVAL_MS + 1, now, false), false);
  assert.equal(plusAutoCheckDue(now - PLUS_CHECK_INTERVAL_MS, now, false), true);
  assert.equal(plusAutoCheckDue(now + 60_000, now, false), true, "a clock moved back still checks");
  assert.equal(plusAutoCheckDue(null, now, true), false);
});

test("non-Plus builds keep upstream's repository", () => {
  assert.equal(IS_HARBOR_PLUS, false);
  assert.equal(GITHUB_REPOSITORY, "HarborCommunity/Harbor");
});
