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
