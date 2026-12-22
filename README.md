# @plasius/arcade-games

Lazy catalogue and original spatial game content contracts for the Plasius arcade.

The window and doorway candidate adds more space around the wall. Glass passes
the ball, an unlatched door swings open into a rear shot, and a latched door
breaks on its second strike. Rules 2.1.0 and content 2.2.0 preserve earlier saves
in separate recovery storage.

The next development candidate follows [masonry demolition](docs/design/prism-masonry-demolition.md): an upright terracotta wall with close mortar joints, staggered courses, shallow brick faces, damage fractures, short hit recoil, mortar dust and bounded tumbling fragments. It preserves paddle/ball targeting and recovery, with reduced-motion and replay safeguards. Wall content 2.1.0 has separate recovery storage to preserve earlier previews. This is work in progress; structural building collapse, deeper demolition mechanics, finished game feel and production delivery are still pending.

The rejected private review uses the [readable board design](docs/design/prism-readable-board.md):
an elevated whole-board view, horizontal paddle, planar ball, solid original
bricks, shadow/trail and bounded hit feedback. Thirty campaign formations, six
lessons and bounded endless layouts replace the rejected depth-catching chamber.
Direct touch follows the visible paddle projection in portrait and landscape;
contextual taps and optional calibrated horizontal tilt use game-runtime 0.3.0.
Board sessions use rules/content identity 2.0.0 and separate manual local recovery
storage, preserving earlier preview saves. See [ADR 0009](docs/adrs/adr-0009-readable-board-gameplay.md).
Delivery remains the authenticated main/CD/production review artifact; public
npm entries contain metadata only. Physical iPad, human depth and finished
name/rights qualification remain open.

The legacy chamber implementation and regression evidence below are retained for
compatibility. They do not describe the current playable review or qualify it.

Prism's private source now includes six original tutorial lessons, separate from
its thirty authored campaign stages. Tests complete every lesson in all three
profiles and solo/co-op using real bounded rule inputs, with exact save/restore
equality and native scene projection. This is automated content evidence; the
interactive tutorial host, touch prompts, translations and human/device review
remain required. Tutorial code is excluded from all public package entries.
No game is playable or qualified by the published catalogue alone. The 24-title programme can launch in
explicit qualified batches. Every selected game requires its complete implementation,
rights clearance and human/device/online evidence before public admission.

Work: [Task #1](https://github.com/Plasius-LTD/arcade-games/issues/1),
[Feature #2389](https://github.com/Plasius-LTD/plasius-ltd-site/issues/2389),
[Epic #2382](https://github.com/Plasius-LTD/plasius-ltd-site/issues/2382).
See [design](docs/design/catalogue-and-content.md).
The [Prism Breaker implementation plan](docs/design/prism-breaker.md) defines
the first game's rules, 30 challenge briefs and requirement-derived checks under
[Task #2](https://github.com/Plasius-LTD/arcade-games/issues/2). Its internal
single-stage rules are tested in `src/games/prism/rules.ts`: two-axis solo/co-op
paddles, spatial swept collisions, armour/relays, moving gates, local gravity,
three difficulty profiles and detached replay state. They are excluded from
public entries and bundles pending runtime integration and rights/content
qualification. See [ADR 0002](docs/adrs/adr-0002-private-prism-rules.md).

`src/games/prism/challenges.ts` now contains thirty individually authored candidate
layouts, including sealed relay rooms, distinct gate cycles, armour and local
fields. Private readers return strictly validated detached geometry. Tests check
unique geometry independent of names, conservative sphere clearance and actual
rules launch/restore for all profiles in solo/co-op. A test-only pilot also supplies
180 controlled completion witnesses through ordinary inputs, with content/input/
final-state digests and identical outcomes after a mid-play JSON state round trip.
Each profile/roster runs as a separate instrumented test with a two-minute limit
and a 36,000-tick simulation bound, retaining the full 180-scenario matrix.
Three campaign files and twelve endless family/tier files let the existing test
workers schedule all 756 completion/restore cases independently. An inventory
regression guards exactly-once membership; coverage and timeout gates are unchanged.
Both paddles contribute in co-op. These are automated headless trajectories, not
human fairness, touch usability or play-depth evidence. The private tutorial,
endless rooms and scene projector are described below; public host integration
and qualification remain required. Candidate geometry is excluded
from public entries and packed artifacts.

`src/games/prism/presentation.ts` privately projects admitted rule state into the
published `@plasius/gpu-shared/game-scene` contract. It authors original meshes
for the chamber, targets, ball, open paddles, relay diamonds, armour markers and
gravity frames/arrows. `readMeshes()` returns fresh buffers; `project(state,
aspectRatio)` fits the camera to a 0.4–3 viewport ratio (default 16/9). It reuses
collision dimensions and gate positions and owns no clock, input or renderer.
Released gpu-shared 1.11.2 and gpu-renderer 0.2.69 remain development dependencies
until public host integration. See the [native smoke procedure and limits](docs/design/prism-scene-validation.md).
Browser snapshots are not touch/phone, accessibility or ten-hour qualification.

The private `src/games/prism/results.ts` adapter derives terminal campaign/endless
team points from the released runtime's strict session snapshot and a synchronous
host view of the committed room. It binds room/epoch, versions, profile and roster,
separates campaign starting challenges from endless ranking metrics, and forfeits
departed members without points. Tutorials and inter-board summaries cannot
finalize. The released multiplayer authority retains live eligibility, fencing
and one immutable result candidate; the site still owns atomic room/result/outbox
commitment. A controlled final-board co-op trajectory verifies the real runtime
and authority path, including duplicate-candidate stability. This is private
integration evidence, not a published engine, cloud result service or game
qualification. No player-supplied score or account identity enters an outcome.

The private `src/games/prism/endless.ts` composes bounded original bank, shutter,
relay-vault and current rooms. Three capped tiers, two formations and X/Y
reflections yield 96 finite geometry combinations. Strict recipes reconstruct
the same detached room without drawing again. Selection consumes caller-owned
randomness, avoids the last four recipe keys, and uses a known admitted fallback
after four draws. It adds no PRNG, clock or checkpoint store. Real-rule tests
exercise every combination in all profiles and solo/co-op, including mid-play
restore; these are automated regression checks, not human depth or fairness
evidence. The private session adapter below now binds recipes to runtime seed
checkpoints. Account progression and qualification remain required before public
game integration. Public entries exclude this code.

`src/games/prism/session.ts` privately implements the published game-runtime
0.2.0 `GameRules` contract for tutorial, campaign and endless play. The shared
runtime remains the only owner of timing, queued intentions, seeded randomness,
pause and checkpoints. State binds the selected mode/profile/slots, current
board, bank trace, transition edges and bounded latest feedback. Campaign can
start at a chosen challenge; it credits only boards cleared in that session.
Continue (button bit 2) and Retry (bit 4) require a fresh press from the first
sorted slot. Launch uses bit 1; a new board requires release before another
serve. Retries preserve the endless recipe without consuming entropy; scores
derive from authored content and current target health rather than a supplied
accumulator. Terminal summaries remain until an explicit action.

Tests exercise actual board completion through the released runtime, atomic
checkpoint restore, complete sequence boundaries, held-button protection,
bounded recent rooms, final limits and real multiplayer 0.1.0 slot admission.
The two packages are exact development dependencies while this module is absent
from all public bundles. Parsing validates structure, not earned history or
account ownership. The production host, cloud progress/online transport and
human/device/rights qualification remain
required; these tests are not public-play or ten-hour evidence.

The [private browser playtest](docs/design/prism-browser-playtest.md) composes
that session with released runtime 0.3.0 browser controls and animation, and the
existing native scene adapter. `src/games/prism/controls.ts` maps normalized
touch targets, focused directions or calibrated tilt to the actual profile-sized
paddle, retaining its current position after cancellation. A playfield tap serves,
continues or retries according to the current phase. It owns no listener, clock,
sensor implementation or input queue.
The existing main `cd.yml` **pack** phase also builds a separate authenticated
review artifact after exact-main CI and complete validation, using the
`production` environment. `npm run build:review` compiles this same fixture into
`output/review/`: HTML, CSS, JavaScript, notices and a source/run-bound SHA-256
inventory. The command requires `GITHUB_SHA`, `GITHUB_RUN_ID` and
`GITHUB_RUN_ATTEMPT`; locally generated output is not a release deliverable.
The site must verify the successful approved CD artifact before deployment and
enforce current authenticated review access on every asset. It substitutes an
opaque 64-character lowercase hex account scope for `__ARCADE_REVIEW_SCOPE__`;
missing review context stops initialization. The review title is provisional,
saves are local and account-separated, and public qualification remains open.
See [the hosted review design](docs/design/prism-hosted-review.md) and
[ADR 0008](docs/adrs/adr-0008-hosted-review-artifact.md).

For local development, serve `tests/fixtures/prism-play.html` with the installed Vite development server:
`node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4175`.
Open `/tests/fixtures/prism-play.html` to the private gallery. Play starts the
standard campaign; Learn to play and Endless choose the other sessions. The game
fills the viewport with a compact chamber/score/lives display and Pause. Only the
current serve/next/retry action appears. Pause contains instructions, difficulty,
session settings, sound and manual saves. Resume restores playfield focus; Back
to games retains the saved checkpoint. Browser fullscreen and orientation locking
are not required. Canvas size follows the viewport within the released GPU limits,
preserving game state through portrait/landscape changes and browser zoom.
Explicit pause or exit cancels pending scene starts; a new chamber starts only
while the player's continuation intent is still current and the page is visible.
Sound starts off. Open Pause and choose Sound to enable the released
generated cue player; it uses four voices at volume 0.2, with no downloaded audio.
Runtime steps deliver cues independently of rendered frames. Pause, scene/session
changes and failure stop voices; page teardown disposes the player. Resume retries
activation from the user gesture. Failed activation or playback keeps visual
play available, and one stalled activation cannot create overlapping requests.
Choose Save checkpoint before closing to retain this run on the same browser.
Restore checkpoint restores its mode, difficulty and exact runtime state paused;
Resume is always explicit. Saving deliberately replaces the previous compatible
checkpoint; starting a new session alone does not overwrite it. Released runtime
recovery handles the dedicated development IndexedDB slot and atomic revisions.
Conflicting, invalid or newer saved data remains intact, and unavailable storage
keeps unsaved play available. This is manual local recovery, with no automatic
or page-close save guarantee and no cloud request.
Press or swipe to position the paddle directly; there is no on-screen arrow pad.
Tap the chamber for its current action, or use its labelled action button.
Optional Motion controls live inside Pause: Enable tilt, hold the device
comfortably, Centre device, then Resume. Permission alone does not centre it.
Touch always takes priority; focused keyboard direction remains independent.
Pause, exit, restoration and page interruption stop sensing. Screen rotation or
an invalid reading pauses calibrated play for re-centring or a switch to touch.
Unsupported/denied motion permission preserves touch play. Sensor readings and
permission preferences never enter saved checkpoints. Physical-device
qualification remains open.
The fixture has no account saves or online authority and is excluded from all
public entries. Its native browser checks are development evidence only.

The private `src/games/prism/mastery.ts` projects seven challenge objectives from
host-trusted completions: each profile's campaign, clean clears, shared co-op
clears, all challenge/profile pairs and five distinct controlled-bank clears.
Private progress format 1.1.0 adds the required bank-clear fact. Strict canonical facts are bounded to
180 records; repeated or worse outcomes cannot repeat an unlock or reduce earned
progress. The module has no storage or timer. The future host must authenticate
outcomes and apply the projection to current account state transactionally.
Account award integration and human qualification remain pending. Public entries exclude this private module.

The private `src/games/prism/streak.ts` adds a five-distinct-challenge clean-clear
objective. Repeated challenges or changed profile/player count restart the active
streak; drained clears, losses and abandoned attempts reset it. Earned best stays
bounded and monotonic. Host-issued contiguous attempt ordinals bind strict rule
outcomes, with exact-repeat/restore idempotency and rejected old, skipped or
conflicting receipts. It adds no clock or account store. The future host must
apply every ended/abandoned attempt to authoritative current progress atomically.
This implementation also remains excluded from public entries and qualification.

The existing rule advance also returns at most ten ordered collision/launch/loss
facts through `stepWithEvents`; ordinary state and trajectories are unchanged.
`src/games/prism/banks.ts` derives a bound bank trace: paddle-front return, X/Y
wall reflection, then first target damage. Other contacts and transitions reset
that shot. The future host must checkpoint and authenticate state and trace
together; structural validation cannot prove a client history.

`src/games/prism/feedback.ts` projects those facts to one prioritized cue ID from
released `@plasius/game-audio-web@0.1.14` and at most six aggregated translation-key
messages. Completion, life loss and relay openings can be announced politely;
frequent contacts remain visual details. Every sound has a visual equivalent.
The module creates no audio context, listener, clock or queue. The private fixture
now connects activation/mute/pause/disposal through the published player. Production
host translation, remote flags and device/audio/a11y qualification remain required.
The exact audio dependency is development-only while game
implementation remains excluded from public entries.

## Catalogue and entry loading

```ts
import { catalogue, loadGameEntry } from "@plasius/arcade-games";

// The host applies backend capabilities and stored rollout decisions first.
const result = await loadGameEntry(catalogue[0].id, {
  signal: abortController.signal,
  timeoutMs: 5000,
});
if (result.status === "loaded") {
  const { manifest, content, qualification } = result.entry;
  // Render the site's translations and explicit implementation/evidence state.
}
```

The root contains lightweight navigation descriptors and statically registered
dynamic imports. Each game has an independent `@plasius/arcade-games/games/<slug>`
entry with `manifest`, `content` and `qualification` exports. All initial entries
have `implementation.status: "planned"`, pending original rights, and null content
and qualification. They contain no playable engine. The corresponding game Tasks
add real rules, authored content and rendering after owning-package releases.

`loadGameEntry` accepts known stable slugs only. Its default deadline is 5 seconds
(allowed 10–30,000 ms); at most four actual imports may remain pending. Abort and
timeout stop delivery, remove timers/listeners and ignore late results. Module
evaluation already in progress cannot be cancelled, so its capacity stays reserved
until it settles. No retry, hidden queue, networking, credential use or simulation
starts here. `createEntryLoader` accepts a complete trusted registry of import
functions for testing/integration; never construct paths from caller input.

Results are detached from module state. Fixed failure statuses are `unknown-game`,
`invalid-options`, `aborted`, `timeout`, `capacity`, `load-failed` and `invalid-entry`.
Import errors never expose provider messages or paths. Both root module formats
retain dynamic game imports; direct ESM/CJS subpath consumers are also supported.

## Content and evidence

`parseManifest` validates explicit type/version, known identity, exact flag and
translation keys, touch/keyboard/mouse instructions, WebGPU/spatial-3D hardware,
solo/online player bounds and original rights references within 16 KiB. Working
titles require clearance; "original" is an intended edition, not remake rights.
The site owns translated title/description/objectives/instructions and UI labels.

`parseContentInventory` binds game/rules/content versions and validates tutorial,
up to 300 distinct authored challenge artifacts, three distinct difficulty
profiles, mastery goals and endless-validation references within 256 KiB.
Challenge IDs/artifact IDs/digests and difficulty profiles must be distinct.
Puzzle generators need a solver or solution witness; action generation needs
bounded difficulty, reachable objectives, safe starts and reaction-time checks.
Absent content stays absent. Individual game tests must establish these properties
in the actual rules and content; a valid metadata reference cannot do so.

`parseQualification` validates bounded, version/artifact-bound review references
for human play, devices, WCAG 2.2 AA, authority/modes and approved delivery. It
contains no reviewer identity or private legal evidence. `inspectGameEvidence`
returns `structuralGaps`, including missing implementation/rights/content,
fewer than 30 authored challenges, missing tutorial/difficulty/mastery/endless
records, less than 600 meaningful active minutes, predominantly-touch evaluation,
desktop parity, independent depth review or incomplete device/online/delivery
records. It rejects incompatible versions and reports artifact mismatch.

**An empty structural gap list is not qualification or permission to launch.**
The host must authenticate current reviewed evidence, verify referenced digests,
enforce immutable content/rules versions, account/guardian policy and all release
gates. Idle time, repeated deaths, cosmetic changes and seed counts do not establish
depth. Public packaging rejects implemented content without approved public
redistribution evidence. Private/licensed assets cannot be added by broadening
the package allowlist. See [rights register](docs/rights/original-catalogue.md).

## Release batches

`parseReleaseBatch` validates a detached `arcadeReleaseBatch` version `1.0.0`
record within 16 KiB. Its `id` identifies the selection; `members` contains 1–24
unique known game IDs, exact rules/content versions and implementation artifact
IDs/digests. Empty, duplicate, unknown, future and malformed selections fail.

`inspectReleaseBatch(batch, entries)` inspects exactly those selected entries.
It returns `batchId`, batch-level `structuralGaps` and per-game gap lists in member
order. Any incomplete game adds `incomplete-batch` at batch level; invalid,
unexpected and duplicate entries also produce batch gaps. Missing entries and
changed version/artifact bindings cannot reuse complete evidence. It never imports
games, chooses a passing subset, enables controls or returns authorization.

The host must authenticate the approved batch and current evidence, verify exact
artifacts and apply stored master/platform/game flags and backend capabilities.
Unselected titles remain unavailable. Every selected title retains all existing
qualification requirements; a completed batch need not wait for the other titles.
See [batch design](docs/design/release-batches.md) and
[ADR 0003](docs/adrs/adr-0003-qualified-release-batches.md). Current catalogue
entries remain planned and unqualified. Site consumption waits for approved CD.

Use the schema template's Node/npm setup. Tests are derived from the Project
acceptance criteria before implementation. Every source must appear in combined
LCOV with at least 80% coverage; types, lint, build, audit, public tarball checks
and isolated dual-module consumers are required. Publish only through protected
main `.github/workflows/cd.yml` and GitHub `production`, after the reviewed
first-registration route and operator authorization. Never publish locally.

CI executes the full Vitest inventory in four native instrumented shards on the
existing quarantined runners, with at most two shard jobs scheduled concurrently.
The required `build-test` job accepts all four successful same-source, same-run,
same-attempt reports, verifies their SHA-256 receipts, and uses Vitest's native
merge. It compares every passed case with fresh discovery, preserving repeated
parameterized titles, then runs the privacy and first-publication suites and
appends their coverage. Missing, duplicate, stale, failed or skipped evidence
fails the required gate. Whole-package coverage retains all four 80% thresholds;
only partial shard reports defer those whole-package thresholds. Existing test
bounds and each job's 30-minute limit remain unchanged. `npm run test:coverage`
still runs the full suite locally. See
[ADR 0006](docs/adrs/adr-0006-bounded-complete-ci-coverage.md) for the artifact and
retry contract; rerun all jobs together because evidence from different attempts
cannot be combined.

Commands: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test:coverage`,
`npm run build`, `npm run pack:check`, `npm run audit:npm`. The independent-entry
build is sequential to bound build resources and emit self-contained declarations.
The first-party build script calls esbuild for JavaScript and
`dts-bundle-generator` with the installed TypeScript compiler for declarations.
It uses explicit public entry paths, preserves legal comments and source maps,
and keeps runtime dependencies and lazy game imports external. See the
[build-tool decision](docs/adrs/adr-0005-build-tool-dependency-removal.md).
The installed-code regression checks the full installation for embedded
Picomatch as well as rejecting the former `tsup` dependency. The lock consumes
released gpu-shader 0.1.13, whose qualification-only browser automation is an
optional peer; normal installs no longer include Playwright's bundled matcher.
The required React peer for pinned gpu-physics is included in the lock so a clean
normal npm install succeeds. No optional or peer dependency is omitted. Upstream
`picomatch` imports now resolve to verified public `@plasius/glob@1.1.3` with its
exact Minimatch 11.0.10 engine. The name is a compatibility alias; package identity,
integrity and implementation remain Plasius. Full installed-code checks exclude
no matcher directory. The adapter intentionally rejects `makeRe()`; custom Vite
asset filters must use reviewed RegExp values rather than glob strings.
Complete discovery, coverage, package consumers and ordinary CI/CD remain required.
Installed-engine regressions preserve independent case and hidden-file decisions
after special option keys, alongside ordinary include/ignore controls.
ESLint's development-only process launcher is locked to cross-spawn 7.1.2,
within its existing compatible range, to include the Windows batch-argument fix
and compatibility corrections. Installed-parser regression fixtures and a real
literal-argument child-process control guard the update; native Windows execution
is not claimed. See [build dependency hygiene](docs/design/build-dependency-hygiene.md).
The exact public tarball has 153 paths: root plus 24 ESM/CJS/map/declaration entries,
README, LICENSE and package metadata. Runtime validation uses published
`@plasius/schema@1.5.0`; package and provider mechanics remain in their owning
Plasius packages. No unreleased runtime workspace dependency is installed.
Private rule tests use the published `@plasius/gpu-physics@0.1.19/collision`
subpath; physics is a development dependency until an engine is publicly exported.
No generic runtime, input queue or collision implementation is duplicated.

See [ADR 0001](docs/adrs/adr-0001-lazy-catalogue-and-evidence.md),
[TDR 0001](docs/tdrs/tdr-0001-content-and-loading-bounds.md),
[translation ownership](docs/operations/translation-ownership.md),
[contributing](CONTRIBUTING.md) and [security](SECURITY.md).

The host evaluates `arcade.catalogue.enabled`, game/platform controls and
capabilities. All remain disabled; rollback stops new admission and preserves
progress. No environment override or catalogue readiness shortcut exists.

Apache-2.0. Public legal templates are in `legal/`; private contributor records
and private rights evidence must remain outside this repository/package.

## Release notes

Add meaningful changes under `Unreleased`; the approved release pipeline alone
promotes versioned sections. Preparation and the merged-main check reuse
Schema's dependency-free `scripts/release-changelog.mjs`, reject placeholder or
empty release notes, and preserve published history on retries. See the
[release-note design](docs/design/release-notes.md) for the template revision
and validation contract. The first-registration and permanent OIDC handover
remain governed by the [publication route](docs/design/first-publication.md).

## Package registration and trusted publishing

Every public release uses main `cd.yml`, the `production` environment and npm
Trusted Publishing. Credential registration and its enrollment descriptor are
retired. The Schema-aligned `pack` phase performs the same exact-source validation
and build without publishing, producing the immutable archive for review.

The owner approved a narrow one-time registration by staging that real pipeline
archive with the existing interactive npm login. npm's generated registration
marker is not usable Arcade. The reserved staged version is never promoted
locally; a different version is prepared and published through normal OIDC CD,
then the obsolete stage is rejected after public verification. See the
[registration procedure](docs/design/tokenless-registration.md). Registration and
public-release verification remain pending; no game or site rollout is enabled.

The initial real 0.1.0 registration archive is reserved in npm and must never be
used as a public release. The shared Schema reservation guard records its exact
workflow artifact and prevents retry/direct-publication reuse. Normal patch
preparation allocates the unused public version; later retries remain idempotent.
See the [version-reservation design](docs/design/npm-version-reservations.md).
The provider marker is not usable Arcade, and public games remain independently
qualified. No stage is approved or promoted by this workflow.

Build-label variants use the same reserved-version identity as npm, so they cannot bypass the registration reservation.
