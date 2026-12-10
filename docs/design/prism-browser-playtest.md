# Private Prism browser playtest

## Current gameplay correction

The [readable-board design](prism-readable-board.md) and ADR 0009 supersede the
chamber gameplay described below. The same gallery/controller selects board
layout in every mode, horizontal touch/tilt and shared viewport projection.
Whole-board framing, new content and version-2 save isolation define the current
candidate. Historical chamber completion evidence is not board evidence.

## Product experience correction — 2 December 2026

The owner will review on an iPad, but first requires a game experience instead of
the current technical demonstration: a gallery, one-tap entry, and a screen-filling
game without persistent menus, dropdowns and explanatory paragraphs. Implement
this on a new branch after recovery source ebef923; do not modify frozen PR #67.

The private preview offers only the actual Prism candidate, with a prominent game
card and Play, Learn and Endless entry choices. No other title is presented as
playable. Play uses standard campaign defaults. The screen-filling playfield uses
the actual viewport aspect ratio and safe areas, with a compact score/lives HUD,
a 44px pause control and only the action relevant to the current game state.
Touch pressing/dragging directly positions the paddle; contextual taps serve or
advance when appropriate. Remove the keyboard-like arrow pad. Optional calibrated
tilt/rotation uses the owning runtime package after its approved release (runtime
#31). A single press supplies a drag-free target alternative; keyboard support
remains independent. Tilt is opt-in, has a comfortable-pose centre action, stops
on suspension and always yields to touch. A brief prompt belongs on the playfield;
technical diagnostics and setup prose do not.

Move instructions, difficulty, mode, optional sound and explicit local save/restore
behind the native pause dialog. Opening it pauses and clears input/sound. Native
dialog semantics own focus containment. Resume/Escape restores canvas focus;
returning to the gallery pauses without deleting the retained checkpoint. Selecting
a new mode is explicit and preserves manual save semantics. Screen filling works
without requiring browser fullscreen or orientation locking; never disable zoom.

One tap on an entry starts the selected session after scene preparation; do not
require separate New session, Resume and Launch setup clicks. Launch remains the
intentional serve action. Explicit pause, withdrawal, failure or page teardown
must cancel pending start intent, so asynchronous GPU completion cannot resume a
paused/hidden game. Preserve all sound/recovery/scene regressions, including late
callbacks and exact restores. No game rule, title clearance, public export or
production flag is changed by this presentation work.

Carry current running-play intent into the first generated Endless chamber as
well as later chambers. The runtime loop only reports suspension while running;
the host also cancels its pending scene-start intent on blur/hidden while that
loop is already stopped. Remove these host listeners on teardown. Explicit pause
and exit clear controls and stop sound even if the animation loop was already
paused. These listeners own page navigation intent, not game timing or gestures.

Tests precede source: gallery/play transitions, only relevant in-game controls,
pause/resume/Escape/focus, safe return and re-entry, pending-start cancellation,
portrait/landscape aspect sizing, manual-save preservation and teardown. Native
browser checks must inspect the rendered gallery and unobstructed game at iPad
landscape/portrait and a narrow phone size. They are not physical iPad or human
depth evidence. Bring the improved build back for the owner's review first.

Task arcade-games #2, Story site #2423, Feature #2391. Inherit the disabled
`arcade.games.prism-breaker.enabled` control and the existing qualified-batch
admission policy. This development fixture grants no production admission.

## Native control integration

Runtime #31 is released and independently verified as 0.3.0 at
`6cd1dd7915652f43eef45de43924395d03fb8763`. Exact-main CI 46913337596 and
production CD 46921126845 passed. All 27 public files match a fresh exact-source
build and the immutable CD artifact; registry signatures/attestations, exact
main/workflow/commit/run provenance, dual module consumers and strict TypeScript
checks pass. The archive SHA-256 is
`4c258e469e95e99a3ab8ac4fe0da3559f834172fdfb53e764b1bb059c5eb87d6`.
The consumer now pins that published development dependency.

Enable its gestures on the
actual playfield and remove the arrow-pad markup/styles/listeners. Extend the
pure intention mapper with a validated optional gameplay context and sensor
sample. A tap maps to serve only in `ready`, next chamber only in `complete`, or
retry only in `lost`; `playing`, `preparing` and `finished` have no tap action.
Swipes and presses remain direct normalized paddle targets. Do not generate keys.
Unknown fields, phases, gesture values or nonfinite/out-of-range sensor axes
remain invalid. Preserve all existing three-field sample calls and semantic bits.

Direct touch overrides continuous tilt. Independently focused keyboard direction
also remains usable. Map tilt's continuous axes through actual tick time and the
current paddle position, so neutral tilt holds position and centring does not
teleport the paddle. Sensor rotation is available in the shared API for other
game-specific mappings; the first paddle mode uses its two tilt axes.

Place explicit Enable tilt, Centre device and Touch only actions in pause settings.
Permission alone is not readiness: wait for an actual reading and successful
comfortable-pose calibration. Denied, unsupported or cancelled permission keeps
touch usable. Pause, gallery exit, background, failure, restoration and disposal
disable tilt and reject late permission callbacks. Internal asynchronous chamber
preparation may retain calibrated tilt while an intentional auto-continue is
pending; a manual pause during preparation cancels that intent and disables it.
No raw sensor pose or permission preference enters checkpoints or diagnostics.
Loss of calibration during active play pauses for re-centring or touch, so a
screen rotation or invalid sensor reading cannot silently leave a moving game
without its selected steering input. Focus interruptions cancel pending starts
even while the animation loop is already stopped for scene preparation.

Require failing mapper/controller tests first: phase-specific taps, drag/swipe
targets, continuous tilt, touch/keyboard priority, neutral hold, malformed context,
actual fixed-tick advance, permission/centre/fallback, pause/restore/exit/teardown,
late permission completion and cancellation during chamber preparation. Keep all
existing gameplay/audio/checkpoint tests and full coverage. Native checks remain
separate from physical iPad qualification.

### Native integration verification — 2 December 2026

The prior controller and mapper failed the new requirements before implementation.
The final focused run passes 152 cases across the legacy mapper, native mapping
and actual fixture controller. The final full coverage run passes 1,282 Vitest
cases, 24 privacy cases, 57 registration cases and 36 reservation cases. Types,
lint, build and the exact public-package checks pass. The changed mapper is
present in combined LCOV with 25/25 lines, 7/7 functions and 61/61 branches.
Full dependency audit has zero findings. The candidate includes published main
0.1.2; integrating that release changed only package version metadata and its
pipeline-generated changelog section, preserving the tested game source.

Native browser checks use actual desktop pointer events at 1366×1024, 390×844
and 1024×1366: one gallery action enters play, tapping the playfield serves,
drag/swipe motion positions the paddle directly, Pause focuses Resume, and
returning restores the gallery Play action. Phone controls are at least 48 pixels
and there is no horizontal overflow. Paused tick/ball/paddle state survives
rotation. One-action Endless entry renders `pe-round-0-5` running without a
second Resume. Permission without a sensor reading does not falsely report
calibration; the visible fallback preserves touch, and switching Touch only
restores focus to Enable tilt. No browser warning/error was observed. These are
desktop pointer/viewport checks, not physical touch or motion-sensor qualification.

The browser check caught disabled-Resume focus ordering and focus loss after
motion permission/disable. Failing controller cases were added first; motion
completion now moves focus only if the player has not navigated elsewhere.
Page interruption during stopped-loop scene preparation and first Endless entry
also have failing-first regressions. Physical iPad quality/accessibility/performance,
human depth, rights/name review and the approved public host remain outstanding.

The published and independently verified game-runtime 0.2.0 now supplies the
browser controls and animation driver previously missing from Prism's private
session candidate. Keep those generic capabilities in the runtime package.
Use it as an exact development dependency with the existing released physics,
scene adapter and native renderer. Preserve the frozen session/results candidate
and first-publication main while preparing this independent increment.

Add a pure game-owned intention mapper between BrowserControlSample and the
existing Prism GameInput contract. Pointer coordinates are absolute normalized
paddle targets. Focused keyboard directions and semantic nudges move the target
one normalized unit per second at the existing fixed tick interval; targets stay
within the profile's actual paddle bounds. Neutral input retains the actual
paddle position, including after cancellation. Pointer input takes precedence
over simultaneous directions. Launch, Continue and Retry remain bits 1, 2 and 4.
Use runtime-provided tick/sequence/player identity and reject malformed samples,
unknown bits, nonfinite/out-of-range positions and foreign paddle identity.
Own no event listener, input queue, timer, random source or mutable game state.

Define requirement tests before this mapper: pointer/keyboard equivalence,
profile geometry, bounds, neutral and initial-endless inputs, button/sequence
preservation, detached data, malformed values and actual released-runtime
sampling/restore. Retain all prior session, authority, content and completion
witnesses. Every changed source remains in combined LCOV at >=80% in all metrics.

The development-only browser fixture offers complete solo tutorial, campaign
and seeded endless sessions with the three existing profiles. It composes the
real private session, mapper and scene projection with released runtime controls,
animation and GPU resources. Use a labelled focusable canvas, touch-first
instructions, >=44-pixel semantic controls, visible focus, direction alternatives
to dragging and explicit Launch/Continue/Retry/Pause/Resume actions. Keep page
zoom and unrelated keyboard controls intact.

The runtime alone advances fixed ticks and samples current intentions. Scene
submission/resize/coalescing/disposal belong to gpu-shared. Stop and clear controls
on suspension; require explicit resume. Cancel and generation-bind asynchronous
scene setup when a board, mode or profile changes or the page is torn down, so a
stale setup cannot restart play or retain GPU resources. Preserve actual session
state through ordinary resize. Display score/lives/board from validated state;
do not invent earned progress, account saves, network authority or telemetry.

Run native browser play/control/pause/transition/resize/disposal checks separately
from unit verification, and preserve the exact public package boundary. The new
fixture and mapper stay excluded from published metadata entries. README,
Unreleased and ADR 0002 describe this increment. Public host integration,
co-op transport, audio/preferences, rights review, physical-device accessibility
and performance, and ten meaningful human hours remain separate release gates.

## Development verification — 1 December 2026

The mapper requirements failed before implementation and then passed 22 cases
against released runtime 0.2.0. A native browser playthrough found that cancelling
the old scene during a board change could synchronously report failure before
the new generation was installed. The fixture-controller regression reproduced
the disabled Resume button. Invalidate old callbacks before cancellation; all
four lifecycle tests now pass, covering that transition, reordered asynchronous
session setup, teardown and current renderer failure without automatic retry.

The native desktop check served and damaged targets, used semantic movement,
focused keys and a pointer drag, and retained the paddle after pointer release.
It cleared tutorial pt-01 for 200 points, advanced to pt-02, resumed and moved
there after the fix. Expert endless mode generated and rendered pe-round-0-5;
accessible campaign mode rendered pb-01 with five lives. No inspected browser
error or warning was reported. A paused 390×844 viewport retained tick 481 and
the exact paddle position, had no horizontal overflow and kept every button and
selector at least 44 pixels tall. The viewport override was reset afterwards.

These are short development checks on one desktop browser, including a narrow
viewport. They do not establish physical touch-device support, sustained GPU
performance, an accessibility audit, online integration or ten-hour human depth.
The camera/ball/target readability still needs assessment in the production host.

## Generated sound increment

Continue Task #2 using the already published game-runtime 0.2.0 synchronous
`audio(previous, current)` port and game-audio-web 0.1.14 generated cue player.
The session already derives one bounded, highest-priority cue from each real
rule step. Forward it from the runtime audio port, not from rendered frames;
catch-up ticks must not lose their cues or replay a restored feedback snapshot.
Do not introduce an event queue, synthesizer, audio context or asset downloader.

The private development fixture starts muted, with a semantic 44-pixel Sound
button and explicit visible state. Activate the released player only from actual
browser user activation, with at most four voices and volume 0.2. Keep one player
for the page, preserving the user's sound preference across session changes.
Stop voices on suspension, scene changes, new sessions and presentation failure;
dispose the player on page teardown. An interrupted/unsupported audio context
falls back to muted visual play. A late activation must not undo a newer mute or
update a disposed page. Audio availability must not pause or fault the game.
Allow one activation request at a time, with a two-second UI deadline. A stalled
request leaves visual play available and cannot be multiplied by repeated taps;
its late completion cannot restore sound after the deadline or a newer mute.

Test the actual fixture controller before wiring: initially silent; explicit
activation; current-step cue routing; no render/restore replay; mute and delayed
activation races; unavailable/rejected audio fallback; stop/dispose boundaries;
unchanged scene cancellation tests. Exercise the real released runtime/audio
ports with an injected audio context as a separate contract check. Native browser
checks establish control/activation state, not physical-speaker quality or human
accessibility/depth qualification. This fixture remains private and local; its
explicit development enablement must not become a production flag override.

## Local checkpoint recovery increment

Continue Task #2 on a separate branch after the frozen sound candidate. Reuse
released game-runtime 0.2.0 `createSaveSession` and `createBrowserRecoveryStore`;
the fixture must not implement IndexedDB transactions, journalling or migrations.
Use a dedicated development database and fixed non-account scope. Explicitly
offline cloud ports perform no network calls. This is one local checkpoint slot,
not account progress, achievements, a cloud save or qualification evidence.

Load once with the package's two-second operation deadlines. Offer semantic
44-pixel Save checkpoint and Restore checkpoint controls with visible outcomes.
Do not save automatically: saving explicitly replaces the previous compatible
checkpoint, as described beside the controls. A new session keeps the saved
checkpoint until the player deliberately saves again. Only an acknowledged
`stored` result may display success. Keep controls unavailable during a write;
the game can continue without waiting. Do not claim a page-close write completed.

Restore the actual validated runtime checkpoint, including its mode, profile,
tick, random state, pending inputs and authored/endless progress. Construct and
validate the replacement before disposing the current run; invalid data must
not damage that run or overwrite the retained record. Restored play stays paused
and silent until an explicit Resume. Retain generation-bound scene setup.

Storage rejection, unavailable/blocked IndexedDB, incompatible/future data,
invalid game state and revision conflicts preserve the stored record and keep
unsaved visual play available. Do not retry automatically, reset/delete a database,
log checkpoint contents or expose provider errors. Dispose the save session and
database on page teardown; late completion cannot update a disposed page.

Requirements-first tests cover empty/existing loads, save acknowledgement,
replacement without automatic writes, paused restore across modes/profiles,
pending-write and teardown races, fixed failure outcomes and preserved records.
Exercise real released save/runtime contracts with an in-memory atomic storage
port, plus native IndexedDB save/reload/restore checks. Preserve previous scene,
sound and all gameplay tests, public exclusions, docs and package validation.

## Earlier private candidate validation

After integrating approved release safeguards from main, the full local run
passes 1,156 Vitest cases, 24 privacy, 57 registration and 36 reserved-version
cases. Types, lint, dual build, exact package inventory and the full dependency
audit pass with zero findings. All nine changed game sources appear in LCOV with
100% line coverage; the mapper also has 100% branch/function coverage. Combined
LCOV records contain 1,685/1,748 covered lines, 1,300/1,345 branches and 382/385
functions (the shared publication verifier has both V8 and native coverage).
All 150 public build files match the independently verified staged artifact
byte for byte. Remote CI, package release and public host qualification remain
separate obligations.

## Generated sound validation — 2 December 2026

The new controller assertions failed before playback wiring (18 failures; the
existing scene tests stayed green). All 24 controller cases now pass, including
the four scene regressions and a real released-runtime/generated-player contract
with an injected context. The real launch emits one cue during a three-step
catch-up frame even though its final feedback is silent. Restoring and rendering
saved launch feedback does not replay sound. Interruption/resume reuses one
context, and teardown closes it. This is contract evidence, not audible quality.

A separate native browser check started muted, enabled sound through the Sound
control, served a real tutorial ball and scored 100 points. Muting preserved
active play; Space on the focused Sound control enabled it again. Pause and a
new session preserved the selected preference. At 390×844 the page had no
horizontal overflow; the Sound control was 76.6×46 pixels and no control was
smaller than 44×44. The viewport override was reset and the test tab closed.
No inspected browser error or warning was reported. Speaker quality, physical
touch hardware, accessibility review and human-depth qualification remain open.

The full local run passes 1,176 Vitest cases, 24 privacy, 57 first-publication
and 36 reserved-version cases. Types, lint, build, package checks and the full
dependency audit pass, with zero findings. Combined LCOV remains 1,685/1,748
lines, 1,300/1,345 branches and 382/385 functions; no production source or
dependency changed. All 150 public distribution files are byte-identical to the
verified first-release base. Source CI and any subsequent main/CD remain separate
obligations; this increment does not establish public game qualification.

## Local recovery development verification — 2 December 2026

The 18 initial recovery requirements failed before wiring. The controller now
passes 45 total cases, retaining all sound/scene checks and adding actual released
save/runtime restore, concurrent-tab revision conflict and future/corrupt journal
preservation. A native check found the ready message incorrectly asked for Launch
after restoring an in-flight ball; a failing regression now verifies the corrected
Resume-only instruction. No game or generic storage source changed.

Native IndexedDB retained an expert campaign checkpoint across a page reload.
Restore returned to board pb-01 at tick 316 with the exact paddle and ball state,
selected the saved mode/profile and stayed paused and silent. Keyboard Space on
Save acknowledged the write. At 390x844 the new controls measured 149.49x46 and
170.15x46 CSS pixels without horizontal overflow. The viewport override was reset
and the tab closed. No inspected browser error or warning was reported. These
checks do not establish cloud/account saves, physical-device support, accessibility
qualification or ten-hour depth; full package/source pipeline validation remains
separate.

Full local validation passes 1,197 Vitest cases plus 24 privacy, 57 registration
and 36 reserved-version cases. Final focused controller checks also pass after
the instruction correction; a fresh native restore confirms the corrected text.
Types, lint, build, public inventory checks and the full audit pass with zero
findings. Combined LCOV remains 1,685/1,748 lines, 1,300/1,345 branches and
382/385 functions. All 150 public build files match the verified release base;
no production source, package dependency or export changed. Remote source CI and
applicable main/CD obligations remain outstanding.
