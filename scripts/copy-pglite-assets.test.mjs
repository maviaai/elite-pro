import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { copyPgliteData } from "./copy-pglite-assets.mjs";

test("copies pglite.data beside every bundled _libs directory", () => {
  const root = mkdtempSync(join(tmpdir(), "pglite-copy-"));
  const source = join(root, "pglite.data");
  writeFileSync(source, "engine-bytes");
  const libs = join(root, "functions/__server.func/_libs");
  mkdirSync(libs, { recursive: true });
  const written = copyPgliteData(join(root, "functions"), source);
  assert.deepEqual(written, [join(libs, "pglite.data")]);
  assert.equal(readFileSync(join(libs, "pglite.data"), "utf8"), "engine-bytes");
});

test("does nothing when the build output is absent", () => {
  assert.deepEqual(copyPgliteData(join(tmpdir(), "missing-output-xyz"), "/no/such/file"), []);
});
