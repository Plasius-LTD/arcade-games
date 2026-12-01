# ADR 0006: Bound CI jobs while retaining complete gameplay coverage

Status: Accepted for implementation; CI qualification pending.

## Context

Task #2's original game must retain 180 authored-campaign and 576 finite-endless
completion/restore witnesses. Partitioning them into bounded files preserved
their cases, digests, 120-second case limits and 36,000-tick simulation bounds.
Source CI then passed in 29 minutes 54 seconds, but the main run completed all
tests and timed out during cleanup at its unchanged 30-minute job limit. A single
large job has insufficient headroom for the continuing game implementation.

Published Plasius Schema and Physics own most of the measured validation and
collision work. Skipping their validation, reducing cases or raising timeouts
would not establish the required correctness. Vitest already supplies native
sharding, blob reports and coverage merging; no new execution engine is needed.

## Decision

Use four native instrumented Vitest shards in the existing `ci.yml`, on the same
quarantined runner group, with a maximum of two concurrent shard jobs and the
existing 30-minute limit. Native file partitioning determines membership. A
separate partial-report configuration inherits ordinary test and coverage options
but defers whole-package thresholds until the mandatory aggregate. No tests are
filtered, skipped, retried automatically or given weaker per-case limits.

Each successful shard seals its opaque native report with a strict
`@plasius/schema` receipt identifying the source SHA, run, attempt, shard index,
four-shard count and SHA-256 digest. Current-run Actions downloads enforce artifact
digests. The aggregate rejects unexpected, absent or duplicate directories,
symlinked/nonregular files, oversized reports, foreign identities and mismatched
digests before passing reports to Vitest's native merger. Reports live for one
day, contain test evidence only, and are not public package artifacts.

Keep `build-test` as the required aggregate check. Its unconditional prerequisite
guard rejects failure, cancellation, skipped or missing prerequisite results.
After merging with the ordinary configuration and unchanged 80% line, statement,
function and branch gates, it compares the complete passed-case multiset with
fresh Vitest discovery. Repeated parameterized titles retain multiplicity. Failed,
skipped, missing, extra or duplicated cases cannot produce success. The privacy
and first-publication suites still execute and append their separately gated
coverage. Existing build, types, lint, audit, package-integrity and Codecov checks
remain in force.

## Consequences and verification

The job boundary has room for ongoing game tests without changing required branch
checks, production admission, publishing credentials or runner capacity. Queueing
and aggregate wall time may grow; the purpose is a reliable bounded job, not a
promise of a faster overall queue. Native blobs are merged only by the same
locked Vitest version and exact source. A retry must rerun the entire workflow:
successful shards from an earlier attempt are deliberately not reusable.

Requirement-derived tests reject malformed/stale/missing evidence and incomplete
native inventories, exercise the actual prerequisite guard for every terminal
result combination, and preserve the prior coverage workflow contract. Validate
the complete four-shard merge locally, compare original test multiplicities and
public build bytes, then verify all source and main CI checks. No CD workflow or
public game qualification is changed. This work does not make a catalogue entry
playable or satisfy human, device, accessibility, rights or online qualification.
