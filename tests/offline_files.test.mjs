import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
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
      .map((f) => relative(fileURLToPath(root), `${f.parentPath}/${f.name}`).replaceAll("\\", "/")));
  assert.deepEqual(listed, actual.sort());
});

test("every style file is linked in the page", () => {
  const linked = [...readFileSync(new URL("index.html", root), "utf8").matchAll(/href="\.\/(styles\/[^"]+)"/g)].map((m) => m[1]).sort();
  const listed = [...worker.matchAll(/"\.\/(styles\/[^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(linked, listed);
});

test("both version numbers match", () => assert.ok(worker.includes(`VERSION = "${VERSION}"`)));
test("both languages have the same texts", () => assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort()));
