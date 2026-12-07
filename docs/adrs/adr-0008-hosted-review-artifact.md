# ADR 0008: Deliver a separate authenticated review artifact

Status: Accepted for implementation under #70; production delivery pending.

## Context

The owner needs an HTTPS iPad test before the finished presentation can receive
human and rights qualification. The npm catalogue deliberately excludes the
unqualified game engine. Copying that engine into the site would create a second
implementation; treating the candidate as publicly qualified would invent evidence.

## Decision

Build the existing tested browser fixture and released Plasius dependencies with
the installed esbuild. Emit four bounded assets plus a SHA-256 inventory bound to
source, package and workflow run. Keep notices for every bundled package. Extract
CSS and JavaScript so the host can apply a restrictive content security policy.
The host substitutes one validated opaque account scope in the HTML; missing or
invalid review context stops initialization and cannot use development saves.

Use only main `.github/workflows/cd.yml`, its existing `pack` phase and a
`production` review-artifact job dependent on exact-main CI and full validation.
Repository permissions are read-only. No npm credential or publication is added.
The site verifies the successful CD run and immutable artifact before including
it in its own ordinary production image. Authentication and current review
capabilities/flags are evaluated by the host for every asset request.

## Consequences and controls

This is an authenticated solo review, with a neutral provisional label, local
account-scoped recovery, no rankings and no online/account-save claims. Public
exports and their rights/qualification gate stay unchanged. The catalogue Feature
flag is `arcade.catalogue.enabled`, with the existing game flag and host controls
described in [the design](../design/prism-hosted-review.md). Disabling a required
control withdraws review access; the host removes active play on revocation.

Source tests, actual bundling, file bounds/hashes, context rejection, workflow
dependencies and full existing regression/coverage gates precede delivery. A
working hosted review does not count as ten-hour, device, name or rights evidence.
