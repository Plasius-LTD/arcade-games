# Private Prism browser playtest

Task arcade-games #2, Story site #2423, Feature #2391. Inherit the disabled
`arcade.games.prism-breaker.enabled` control and the existing qualified-batch
admission policy. This development fixture grants no production admission.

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
