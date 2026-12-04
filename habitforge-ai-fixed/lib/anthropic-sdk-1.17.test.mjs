import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

import Anthropic from "@anthropic-ai/sdk";

const require = createRequire(import.meta.url);
const sdkEntry = require.resolve("@anthropic-ai/sdk");
const sdkPackage = JSON.parse(
  readFileSync(path.join(path.dirname(sdkEntry), "package.json"), "utf8"),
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

test("the app uses @anthropic-ai/sdk 1.17+ and keeps the client API its call sites rely on", () => {
  assert.ok(
    atLeast(sdkPackage.version, "1.17.0"),
    `expected @anthropic-ai/sdk 1.17.0 or newer, found ${sdkPackage.version}`,
  );

  // lib/claude/client.ts constructs the default client with an apiKey, and
  // lib/ai/aiService.ts calls the Messages endpoint directly.
  const client = new Anthropic({ apiKey: "test-key" });
  assert.equal(typeof client.messages.create, "function");

  // 1.17.0 reports unresolved request credentials with CredentialsError
  // instead of a plain Error, so callers can distinguish it.
  assert.equal(typeof Anthropic.CredentialsError, "function");
  assert.ok(
    new Anthropic.CredentialsError("no credentials") instanceof
      Anthropic.AnthropicError,
  );
});
