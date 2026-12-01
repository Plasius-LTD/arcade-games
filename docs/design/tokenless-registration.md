# Arcade registration without a publishing secret

## Authority and scope

Package Task #59 implements site Story #2571 under Feature #1597 and Epic #1596.
Initial-registration delivery remains Task #47 / Story #2547. The inherited flag
is `platform.public-artifact-integrity.enabled`; integrity checks are mandatory.
Game rollout, gameplay qualification and site delivery retain their existing owners.

The owner expressly permits one initial stage of the real verified package using
the existing interactive npm owner session and 2FA. This exception permits neither
a granular publishing token nor a stored GitHub npm secret, local direct publish,
fabricated placeholder archive, local stage approval or another release workflow.

## Candidate and build

The qualified source base is `b94b52613f02c4a7af682163d47664643096ed21`, with all
seven jobs successful in main CI 46640409231. This change adds only the reviewed
Schema tokenless release contract, its tests and documentation. It must not change
game/runtime code, package exports, dependencies, build commands or coverage limits.
The final merged SHA is recorded after protected merge; do not describe the base
SHA or a local build as the final pipeline artifact.

1. Review source changes and all required checks, merge through normal protection,
   and verify successful main CI for the resulting immutable SHA.
2. Dispatch existing main `cd.yml` with `phase=pack`, `bump=none`, full
   `expected_commit_sha=<verified-main>` and `release_tag=v0.1.0`. The existing
   read-only validation job (without production privileges) rechecks main, source CI
   and identity, performs the
   package's complete validation/build, and uploads the sealed tarball and SBOM.
   Preparation, publish and release jobs must be skipped. A successful pack run
   is not a successful npm publication.
3. Record run ID, attempt, main SHA, workflow path, read-only job permissions, successful job,
   package artifact ID/name/digest and SBOM artifact ID/digest. Download only those
   exact immutable artifacts from that run. Verify SHA-256 against artifact
   metadata and the sealed bundle log; compute SHA-512 for later comparison.
4. Review the archive's exact raw member inventory: reject paths outside package/,
   traversal, duplicates, symlinks or extra artifacts. Manifest must identify only
   `@plasius/arcade-games@0.1.0`, the correct repository, files and all 25 exports.
   Compare packaged source-owned files with the exact checkout and fresh
   distribution bytes; review any documented metadata changes. Verify all ESM/CJS
   entries in a clean anonymous consumer and audit runtime dependencies. Record
   the result before any registry write. A separate local archive is comparison
   evidence only and must not replace the downloaded pipeline artifact.

## Registration and public release

5. Freshly verify anonymous registry absence (only HTTP 404 means absent). If a
   package, pending stage or unexpected version already exists, stop and reconcile
   it rather than overwriting or guessing. Recheck the exact run/attempt/SHA and current main immediately before the
   stage; a moved main requires a newly reviewed artifact. Confirm the owner session identity
   without printing credentials. Use the reviewed archive's absolute path with
   `npm stage publish <archive> --ignore-scripts --access public --tag registration`.
   Keep owner login/2FA browser steps in the existing Arcade chat. Do not run plain
   `npm publish` locally. Record the returned stage ID and verify package, version,
   stage tag and archive integrity using stage metadata/download. The downloaded
   stage must match the reviewed workflow tarball byte-for-byte.
6. npm itself creates a public `0.0.0-stage` marker for a new package. It is not
   usable Arcade and must not enter any consumer lockfile or be presented as a
   release. The real 0.1.0 stays staged and unavailable. Verify anonymous registry metadata
   exposes only the provider marker and an anonymous 0.1.0 fetch fails before
   starting OIDC preparation. Do not approve this stage.
7. Configure and freshly list the exact Trusted Publisher:
   `Plasius-LTD/arcade-games`, `cd.yml`, `production`, direct publishing allowed.
   Complete the provider's owner 2FA. No persistent credential is created or stored.
8. A staged semver is reserved. Adopt the reviewed Schema #95 reservation-aware
   preparation and publish-validation guard first. Record the exact approved 0.1.0
   stage/source/run/attempt/artifact/hash in `.github/npm-version-reservations.json`.
   The record grants no staging authority. Reserved versions cannot take the
   incomplete-release retry path or use `bump=none`; direct publish validation also
   rejects them. Use ordinary main `cd.yml`, `phase=prepare`,
   `bump=patch` to allocate unused 0.1.1. The pipeline generates version/changelog
   metadata. Verify its PR and main CI before the normal OIDC publish job runs.
   Do not attempt to publish 0.1.0 or promote it with OIDC. Reconcile any unexpected
   version/tag collision instead of manually rewriting a versioned changelog.
9. Verify successful main CD/production, public 0.1.1 bytes, SHA-512, source/run
   provenance, registry signatures, all 25 clean consumer entries and latest tag.
   Check that no consumer resolves npm's marker or the staged version. Package
   publication does not qualify any game or enable /arcade.

## Cleanup and failure recovery

10. After verified public publication, reject only the recorded obsolete 0.1.0
    stage with interactive owner 2FA. Fresh stage listing must show it absent;
    verify public 0.1.1 and its latest tag remain unchanged. Record the provider's
    `0.0.0-stage` marker and registration-tag disposition as actually observed.
    Do not unpublish any version or claim provider-marker deletion without a
    separate verified supported cleanup action. The marker is not consumed.
11. Recheck organisation, repository and environment metadata for absence of npm
    publishing secrets. Remove only this task's temporary CI runner admissions;
    restore and compare complete main protection. Refresh required Azure backend
    sensitive-environment secret-reference verification without reading values.

If a stage request has an ambiguous response, list/view before retrying. If public
CD fails, retain the exact stage/source evidence and fix the pipeline through
review; do not approve the stage locally. If registration is abandoned, reject the
recorded stage using owner 2FA and report the remaining provider marker. Never
restore a publishing secret as rollback.

## Validation and status

Tests must reject every retired credential enrollment/dispatch, prove pack cannot
reach publication, preserve exact-source checks and execute the normal OIDC shell
with sealed bytes, scripts disabled, provenance and fetch/publish failure cases.
All existing gameplay, privacy, package, CI-shard and coverage gates remain.
The changed release helper remains in combined LCOV; thresholds stay at 80%+.

This document defines the reviewed procedure, not completed registration. Record
actual IDs/hashes/check results in Tasks #59/#47 as they become available. No stage
or public release is claimed by this implementation.

Provider references: [staging and its registration marker](https://docs.npmjs.com/staged-publishing/),
[version reservation and stage command permissions](https://docs.npmjs.com/cli/v12/commands/npm-stage/),
[Trusted Publishing](https://docs.npmjs.com/trusted-publishers/).
