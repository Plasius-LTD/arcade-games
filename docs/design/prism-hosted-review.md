# Hosted first-game review

The owner requested a working iPad test link through approved workflows before
the finished name, rights and human-depth decisions can be completed. This is
an authenticated review of the existing solo candidate, not public qualification.
Keep the public npm catalogue and engine-exclusion checks unchanged.

## Owning-package artifact

Build the tested gallery/game fixture and its exact released Plasius dependencies
into a self-contained browser review artifact. Reuse the existing controller,
rules, scene, input, generated audio and checkpoint implementations. Do not copy
game code into the site or add another renderer/input framework. Use the existing
esbuild dependency; reject unresolved external imports and unexpected output.
The output contains HTML, JavaScript, applicable notices and an exact SHA-256
inventory bound to the full source commit, package version and stable game ID.
There are no source maps, credentials, remote asset URLs or third-party CDNs.
Bound file count and total bytes; canonical paths cannot escape the artifact.

The reviewed source still uses a provisional name. The hosted candidate uses a
neutral review label until a final title is approved. Local checkpoints must be
partitioned by the host-provided opaque account scope. Missing or malformed hosted
scope must fail closed, not fall back to the local development slot. The scope is
not an authentication token, and no checkpoint is uploaded or used for ranking.

The readable-board correction uses rules/content identity 2.0.0 and recovery
database `plasius-prism-board-review-v2` with scope `board-review-<account scope>`.
Development uses `plasius-prism-board-development-v2` / `private-prism-board-v2`.
Earlier chamber saves remain untouched in their previous databases/scopes.

## Approved delivery

Extend only the existing main `.github/workflows/cd.yml` pack path. A separate
review-artifact job uses the `production` environment and requires the existing
exact-main identity, successful main CI and complete validation/pack job first.
It has read-only repository permissions, creates no publishing credential and
does not publish to npm. Retain an immutable Actions artifact with its source,
workflow/run identity and content inventory. A failed or absent review build
cannot produce a review deliverable. No workflow or check is relaxed.

The site consumes only a selected successful CD artifact, verifies the run,
source and every file digest before building its ordinary production image, and
serves the installed bytes through an authenticated review endpoint. The site's
own main/cd.yml/production deployment remains required. A locally generated file,
workspace link or arbitrary source URL cannot substitute for that release.

## Host and qualification boundary

The site retains session-cookie authentication, current `arcade.view`,
`arcade.play` and `arcade.pilot` capabilities, and applicable stored platform/game
controls. Public-launch admission is a separate path and stays disabled. Asset
responses are private/no-store, inaccessible to other accounts without their own
current review permission, and the active game is removed on account/access
withdrawal. Internal review permits gathering the outstanding human/device/name
evidence; it does not fabricate it or turn a planned public entry into a game.

The owner reviews this exact rendered candidate on iPad. Rights/name approval,
ten-hour predominantly-touch evidence, independent depth/accessibility/performance
review, online/account integration and the full public batch gate remain required
before public launch. The site owns the operator controls and current reviewer
access; artifact metadata cannot authorize itself.

## Requirements before implementation

- A real browser build resolves the existing Plasius imports, retains the actual
  gallery/controls and has no runtime dependency on the development server.
- Canonical source identity, strict file inventory, deterministic hashes, size
  bounds and rejection of missing/extra/unsafe output are tested.
- Hosted checkpoint scope is required and isolated; local development behavior
  and all existing control/audio/recovery regression cases remain covered.
- The workflow's exact main/CI/production dependency and read-only permissions
  are verified; public npm output and its existing qualification gaps remain.
- Types, lint, full tests, changed-source coverage and package checks pass.
  Native HTTPS review and physical iPad evidence are recorded separately.
