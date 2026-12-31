# Lockfile Drift Guard

A [Chainguard Check](https://www.chainguard.dev/docs/chainguard/checks) that
fails a pull request when `package.json` and its lockfile disagree — the
classic save where a human (or a coding agent) adds a dependency to the
manifest and forgets to update the lockfile. CI then installs a different
tree than the one that was reviewed, or breaks outright on `npm ci`.

Built for [Checkmate](https://www.wemakedevs.org/hackathons/checkmate)
(WeMakeDevs × Chainguard), track: **Secure Your Project**.

## What it catches

| Problem | Example message |
| --- | --- |
| Dependency in `package.json` missing from the lockfile | `package.json:6: dependency "is-odd" (3.0.1) is in package.json but missing from package-lock.json` |
| Dependencies declared, no lockfile at all | `package.json declares 3 dependencies but there is no lockfile beside it` |
| Lockfile entry without `resolved` URL or `integrity` hash | `lockfile entry for "left-pad" has no integrity hash` |
| Two lockfiles in one directory (npm + pnpm + yarn…) | `multiple lockfiles in one directory` |
| Orphaned lockfile with no manifest | `yarn.lock has no package.json beside it` |

Every failure prints `file:line` plus the exact fix command for the package
manager in use (`npm install --package-lock-only`,
`pnpm install --lockfile-only`, …), so an agent reading the check output can
repair the PR without guessing.

Supports **npm** (`package-lock.json`, parsed properly), **pnpm**
(`pnpm-lock.yaml`), **yarn** (`yarn.lock`) and **bun** (`bun.lock`/`bun.lockb`).
Monorepos are scanned recursively (`node_modules` excluded). A repository
with no `package.json` passes, so the check is safe to copy anywhere.

**Zero dependencies, no network access.** The guard is one Node.js script
using only the standard library, and the check declares no egress.

## Use it in your repo

Copy two files:

```
.chainguard/ci.yaml                  # the Check definition
tools/lockfile-drift-guard.mjs       # the guard itself
```

That is all. On the next pull request, Chainguard Checks runs
`node tools/lockfile-drift-guard.mjs` in its sealed VM and reports
`presubmit / ci / lockfile-drift`.

Run it locally any time:

```sh
node tools/lockfile-drift-guard.mjs          # scan current repo
node tools/lockfile-drift-guard.mjs path/    # scan a subdirectory
npm test                                     # this repo's test suite
```

## The best save

`examples/demo-app/` is a tiny app whose manifest and lockfile agree.
The best-save pull request adds `"is-odd": "3.0.1"` to its `package.json`
**without** touching `package-lock.json` — exactly what an agent in a hurry
does. The check fails with the file, line and fix command. Updating the
lockfile and pushing again turns it green. Manifest and lockfile change
together, or the PR does not merge.

> Disclosure: the drift in the best-save PR was planted on purpose to
> demonstrate the check, as the hackathon rules allow.

## Demo

`DEMO.md` is a ≤3-minute recording script: open the drift PR → check fails
→ read the fix line → update the lockfile → push → check passes.

## Licence

MIT — see [LICENSE](LICENSE).
