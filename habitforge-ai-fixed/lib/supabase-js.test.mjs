import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appPackage = JSON.parse(
  readFileSync(path.join(appDir, "package.json"), "utf8"),
);
const lockfile = JSON.parse(
  readFileSync(path.join(appDir, "package-lock.json"), "utf8"),
);
const installedPackage = JSON.parse(
  readFileSync(require.resolve("@supabase/supabase-js/package.json"), "utf8"),
);

function versionParts(version) {
  const match = version.match(/(\d+)\.(\d+)\.(\d+)/);
  assert.ok(match, `expected a semantic version, found ${version}`);
  return match.slice(1).map((part) => Number.parseInt(part, 10));
}

function atLeast(version, minimum) {
  const [major, minor, patch] = versionParts(version);
  const [minMajor, minMinor, minPatch] = versionParts(minimum);
  return (
    major > minMajor ||
    (major === minMajor &&
      (minor > minMinor || (minor === minMinor && patch >= minPatch)))
  );
}

test("the app pins @supabase/supabase-js 2.119.2+ and keeps the auth API useAuth relies on", () => {
  const declared = appPackage.dependencies["@supabase/supabase-js"];
  const locked = lockfile.packages["node_modules/@supabase/supabase-js"]?.version;

  assert.ok(declared, "package.json should depend on @supabase/supabase-js");
  assert.ok(locked, "package-lock.json should lock @supabase/supabase-js");
  assert.equal(
    installedPackage.version,
    locked,
    "the installed package should match the lockfile",
  );

  // 2.119.2 is the latest stable 2.x release; a prerelease (for example a
  // 3.0.0-next build) would silently change the auth APIs below.
  for (const version of [declared, locked, installedPackage.version]) {
    assert.ok(
      !version.includes("-"),
      `expected a stable @supabase/supabase-js release, found ${version}`,
    );
  }

  assert.ok(
    atLeast(declared, "2.119.2"),
    `expected package.json to allow @supabase/supabase-js 2.119.2+, found ${declared}`,
  );
  assert.ok(
    atLeast(locked, "2.119.2"),
    `expected the lockfile to pin @supabase/supabase-js 2.119.2+, found ${locked}`,
  );

  // Synthetic credentials only: creating the client must not perform I/O.
  const client = createClient(
    "https://example.supabase.co",
    "anon-key",
  );

  // hooks/useAuth.ts imports the User type, calls auth.getUser() and
  // subscribes with auth.onAuthStateChange(), then unsubscribes on unmount.
  assert.equal(typeof client.auth.getUser, "function");
  assert.equal(typeof client.auth.onAuthStateChange, "function");

  const { data } = client.auth.onAuthStateChange(() => {});
  assert.equal(typeof data.subscription.unsubscribe, "function");
  data.subscription.unsubscribe();
});
