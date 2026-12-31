# Demo video script (≤3 minutes)

Screen-record a terminal + the GitHub PR. No slides needed.

**0:00–0:25 — The problem.**
"Agents and humans both do this: add a dependency to `package.json`, forget
the lockfile. CI installs a different tree than the one reviewed."
Show `examples/demo-app/package.json` and its lockfile agreeing.

**0:25–0:55 — The move.**
Open the best-save PR diff: one line added, `"is-odd": "3.0.1"`, lockfile
untouched. "This is the planted drift — disclosed in the README."

**0:55–1:35 — Checkmate.**
Scroll to checks: **Chainguard Checks (presubmit)** is red.
Open `presubmit / ci / lockfile-drift` and read the output aloud:
file, line, the missing dependency, and the exact fix command.
"An agent can repair this without guessing."

**1:35–2:15 — The fix.**
In a terminal: `npm install --package-lock-only` inside
`examples/demo-app/`, commit the updated `package-lock.json`, push.
Show the diff now contains manifest **and** lockfile.

**2:15–2:50 — Pass.**
Checks rerun and go green. "Manifest and lockfile change together, or the
PR does not merge. Two files to copy into any repo, zero dependencies, no
network. That's Lockfile Drift Guard."
