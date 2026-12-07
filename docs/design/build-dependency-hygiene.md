# Build dependency hygiene

Tracked under arcade-games #2, site Feature #2391 and Epic #2382. Preserve the
approved CD path and all game/public-admission gates.

The fresh full audit reports GHSA-ghv9-86vm-4v8m / CVE-2026-137199 for the single
development-only cross-spawn 7.0.6 copy pulled by ESLint 10.15.0 (`^7.0.6`). The
[maintainer advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) affects
Windows batch invocation with untrusted arguments; this repository's Linux CI
and macOS validation are not evidence of Windows exploitation or safety.
The package has no runtime dependency path to cross-spawn. Keep the full audit
and do not accept the finding or change its severity.

Refresh only that lock entry to public 7.1.2, which satisfies the existing parent
range and includes the 7.1.0 security fix and subsequent Windows compatibility
corrections. Do not take the unrelated 8.x major, add a direct dependency or
change unrelated locked packages. Verify registry integrity and every installed
copy. No repository publication cooldown is configured for this dependency.

Requirements before implementation: a regression fails on affected lock/install
copies; exercise the installed library's actual argument escaping and Windows
parser under an explicit platform/resolution fixture for quote breakout,
environment expansion, delayed expansion, trailing dot/space batch detection and
unrepresentable line breaks. Do not execute crafted shell commands. Also run an
ordinary real Node child process with literal arguments. These checks validate
the resolved fix and compatibility but do not replace native Windows execution,
which is unavailable in this environment. Retain the existing full native shard
merge, types/lint/build/pack/public bytes and full dependency audit before source
and main CI. Publish only through the retained owner's approved CD route.

## Compatible matcher maintenance — 7 December 2026

The frozen native-controls candidate #69 contains minimatch 11.0.9 and the
original Plasius adapter 1.0.2. The current upstream maintenance advisory
[GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)
requires engine 11.0.10. Glob Task #25 has now published and verified
`@plasius/glob@1.1.3` through main/cd.yml/production (CD 47519223426), with
that exact engine. Adopt only this verified archive and exact engine override.
Do not change the frozen #69 source, game rules, runtime 0.3.0, workflow,
public package exports or qualification gates.

Before adoption, require failing installed-engine regressions for independent
case-sensitive and hidden-file matches after a special option key, plus valid
explicit case/dot controls. Refresh the existing exact alias identity and
integrity regression without dropping its full installed-code scan. Verify
every old gameplay test is still discovered, the entire suite/combined coverage,
types/lint/build/pack, full audit and unchanged 150 public distribution files.
The five current process-launcher checks remain: its existing 7.1.2 lock is
already above the newer 7.1.1 correction and needs no unrelated version change.

Local validation preserves all 1,282 prior test discoveries and adds three
installed-matcher controls. All 1,285 Vitest, 24 privacy, 57 release-boundary and
36 version-reservation cases pass. The identity check and two engine cases fail
against the old dependencies before adoption. Normal clean install, full audit
(zero findings), types/lint/build and exact 153-path package verification pass;
all 150 public distribution files still equal published 0.1.2. Combined coverage
retains the unchanged thresholds; fresh protected source/main CI and normal
OIDC publication remain required. This evidence does not qualify the private
game for public or physical-device use.
