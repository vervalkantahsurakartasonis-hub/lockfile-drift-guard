import { test } from "node:test";
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const guard = join(here, "..", "tools", "lockfile-drift-guard.mjs");
function run(dir) {
  try {
    const out = execFileSync("node", [guard, dir], { encoding: "utf8" });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: `${e.stdout || ""}${e.stderr || ""}` };
  }
}

test("good npm manifest+lock passes", () => {
  assert.equal(run(join(here, "fixtures/good-npm")).code, 0);
});
test("drift: dep in package.json missing from lock fails with file:line", () => {
  const r = run(join(here, "fixtures/drift-npm"));
  assert.equal(r.code, 1);
  assert.match(r.out, /package\.json:\d+: dependency "is-odd"/);
  assert.match(r.out, /fix: npm install --package-lock-only/);
});
test("good pnpm passes", () => assert.equal(run(join(here, "fixtures/good-pnpm")).code, 0));
test("good yarn passes", () => assert.equal(run(join(here, "fixtures/good-yarn")).code, 0));
test("empty repo passes (safe to copy anywhere)", () => {
  assert.equal(run(mkdtempSync(join(tmpdir(), "ldg-"))).code, 0);
});
test("demo app in this repo is in sync", () => {
  assert.equal(run(join(here, "..", "examples/demo-app")).code, 0);
});
