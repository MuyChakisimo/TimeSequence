import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { VERSION } from "../js/version.js";
import es from "../js/core/strings/es.js";
import en from "../js/core/strings/en.js";

const root = new URL("../", import.meta.url);
const worker = readFileSync(new URL("service-worker.js", root), "utf8");

test("every app file is saved for offline use", () => {
  const listed = [...worker.matchAll(/^ {2}"\.\/((?:js|styles|icons)\/[^"]+)"/gm)].map((m) => m[1]).sort();
  const actual = ["js", "styles", "icons"].flatMap((dir) =>
    readdirSync(new URL(dir, root), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").replace(/^.*?TimeSequence\//, "")));
  assert.deepEqual(listed, actual.sort());
});

test("both version numbers match", () => assert.ok(worker.includes(`VERSION = "${VERSION}"`)));
test("both languages have the same texts", () => assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort()));
