#!/usr/bin/env node
// Lockfile Drift Guard — zero-dependency Chainguard Check.
// Fails a PR when a JS manifest and its lockfile disagree:
//  1. package.json with dependencies but no lockfile beside it
//  2. a dependency in package.json that the lockfile does not contain
//     (the classic "agent edited package.json, forgot the lockfile" save)
//  3. a lockfile entry with no resolved URL / integrity hash
//  4. two different lockfiles in one directory (which manager wins?)
//  5. a lockfile with no package.json beside it
// Passes (exit 0) when there is no manifest at all, so it is safe to
// copy into any repository. No network access is used or needed.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = process.argv[2] ? resolve(process.argv[2]) : process.cwd();
const SKIP = new Set(["node_modules", ".git", ".chainguard", "fixtures"]);
const LOCKS = [
  { file: "package-lock.json", manager: "npm", fix: "npm install --package-lock-only" },
  { file: "pnpm-lock.yaml", manager: "pnpm", fix: "pnpm install --lockfile-only" },
  { file: "yarn.lock", manager: "yarn", fix: "yarn install --mode update-lockfile" },
  { file: "bun.lock", manager: "bun", fix: "bun install --lockfile-only" },
  { file: "bun.lockb", manager: "bun", fix: "bun install --lockfile-only" },
];
const problems = [];
let manifests = 0;

function lineOf(text, needle) {
  const i = text.indexOf(needle);
  return i < 0 ? 1 : text.slice(0, i).split("\n").length;
}
function rel(p) { return relative(root, p) || "."; }
function report(file, line, msg, fix) {
  problems.push({ file: rel(file), line, msg, fix });
}
function depsOf(pkg) {
  const out = {};
  for (const k of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])
    Object.assign(out, pkg[k] || {});
  return out;
}
const isLocal = (spec) => /^(file:|link:|workspace:|portal:)/.test(spec || "");

function checkNpm(dir, manifestPath, manifestText, deps) {
  const lockPath = join(dir, "package-lock.json");
  let lock;
  try { lock = JSON.parse(readFileSync(lockPath, "utf8")); }
  catch { report(lockPath, 1, "package-lock.json is not valid JSON", "npm install --package-lock-only"); return; }
  const pkgs = lock.packages || {};
  const rootEntry = pkgs[""] || {};
  const lockedRoot = { ...(rootEntry.dependencies || {}), ...(rootEntry.devDependencies || {}) };
  for (const [name, spec] of Object.entries(deps)) {
    if (isLocal(spec)) continue;
    if (!(name in lockedRoot) && !(`node_modules/${name}` in pkgs)) {
      report(manifestPath, lineOf(manifestText, `"${name}"`),
        `dependency "${name}" (${spec}) is in package.json but missing from package-lock.json — the lockfile was not updated`,
        "npm install --package-lock-only");
      continue;
    }
    const entry = pkgs[`node_modules/${name}`];
    if (entry && !entry.link && (!entry.resolved || !entry.integrity)) {
      report(lockPath, 1,
        `lockfile entry for "${name}" has no ${!entry.resolved ? "resolved URL" : "integrity hash"} — installs are not reproducible or verifiable`,
        "npm install --package-lock-only");
    }
  }
}

function checkTextLock(dir, manifestPath, manifestText, deps, lock) {
  const lockPath = join(dir, lock.file);
  const text = readFileSync(lockPath, "utf8");
  for (const [name, spec] of Object.entries(deps)) {
    if (isLocal(spec)) continue;
    // pnpm: "  name:\n    specifier:" / yarn: `name@` or `"name@`
    const present = lock.manager === "pnpm"
      ? new RegExp(`(^|\\n)\\s*'?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}'?:`).test(text)
      : text.includes(`${name}@`);
    if (!present) {
      report(manifestPath, lineOf(manifestText, `"${name}"`),
        `dependency "${name}" (${spec}) is in package.json but missing from ${lock.file} — the lockfile was not updated`,
        lock.fix);
    }
  }
  if (lock.manager !== "bun" && Object.keys(deps).length && !/integrity/.test(text)) {
    report(lockPath, 1, `${lock.file} contains no integrity hashes — installs are not verifiable`, lock.fix);
  }
}

function walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  const names = new Set(entries.map((e) => e.name));
  const locksHere = LOCKS.filter((l) => names.has(l.file));
  const hasManifest = names.has("package.json");

  if (locksHere.length > 1) {
    report(join(dir, locksHere[1].file), 1,
      `multiple lockfiles in one directory (${locksHere.map((l) => l.file).join(", ")}) — different installs will resolve different trees`,
      `keep one lockfile and delete the others`);
  }
  if (!hasManifest) {
    for (const l of locksHere)
      report(join(dir, l.file), 1, `${l.file} has no package.json beside it — orphaned lockfile`, "remove it or restore package.json");
  } else {
    manifests++;
    const manifestPath = join(dir, "package.json");
    const manifestText = readFileSync(manifestPath, "utf8");
    let pkg;
    try { pkg = JSON.parse(manifestText); }
    catch { report(manifestPath, 1, "package.json is not valid JSON", "fix the JSON syntax"); pkg = null; }
    if (pkg) {
      const deps = depsOf(pkg);
      if (Object.keys(deps).length && !locksHere.length) {
        report(manifestPath, 1,
          `package.json declares ${Object.keys(deps).length} dependencies but there is no lockfile beside it — every install resolves a different tree`,
          "npm install --package-lock-only (or your manager's equivalent) and commit the lockfile");
      } else if (locksHere.length) {
        const lock = locksHere[0];
        if (lock.manager === "npm") checkNpm(dir, manifestPath, manifestText, deps);
        else checkTextLock(dir, manifestPath, manifestText, deps, lock);
      }
    }
  }
  for (const e of entries) {
    if (e.isDirectory() && !SKIP.has(e.name)) walk(join(dir, e.name));
  }
}

if (!existsSync(root) || !statSync(root).isDirectory()) {
  console.error(`lockfile-drift-guard: not a directory: ${root}`);
  process.exit(2);
}
walk(root);

if (problems.length) {
  console.error(`✗ Lockfile Drift Guard: ${problems.length} problem(s)\n`);
  for (const p of problems) {
    console.error(`${p.file}:${p.line}: ${p.msg}`);
    console.error(`  fix: ${p.fix}\n`);
  }
  console.error("Manifest and lockfile must change together. Update the lockfile, commit both, and this check passes.");
  process.exit(1);
}
console.log(manifests
  ? `✓ Lockfile Drift Guard: ${manifests} manifest(s) in sync with their lockfiles.`
  : "✓ Lockfile Drift Guard: no package.json found, nothing to check.");
