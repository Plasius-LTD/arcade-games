# ADR 0002: Test Prism Breaker rules before public game integration

Status: accepted for implementation. Date: 18 November 2026.
Task arcade-games #2; site Story #2423 / Feature #2391 / Epic #2382.

The 24 November tutorial increment adds six independently authored private
practice stages and stable instruction/objective keys. Existing strict rules and
scene projection remain their only game/graphics implementation. No additional
runtime, input framework, random generator or progression store is introduced.
Actual completion/restore tests cover three profiles and solo/co-op; interactive
lesson progression and human/device evaluation remain with the released host.
The lessons do not count toward thirty campaign challenges and are not shipped
through public entries before integration and qualification.

Rules development began while the three arcade packages awaited first
publication. Runtime and multiplayer 0.1.0 are now published with verified
main/cd.yml provenance. Private session integration uses those exact releases;
the arcade catalogue publication and public game qualification remain separate
obligations. A catalogue entry never establishes playability.

Keep the single-stage rules in `src/games/prism/rules.ts`, absent from all public
entry imports. `@plasius/gpu-physics@0.1.19` is a development dependency while
this code is excluded from shipped bundles. Move it to a runtime dependency
when a separately reviewed game integration exports the engine. The exact
153-path public inventory, metadata-only root and pending rights/content records
stay intact. Test both the source behavior and real bundle exclusion.

The host adapter will consume published runtime inputs, timing, checkpoints,
randomness and multiplayer authority. This core accepts only bounded game-owned
intentions and executes one 1/60-second rule step; it opens no browser, clock,
queue, network, storage, telemetry or audio service. State parsing uses the
released schema; all sphere/box queries and kinematic integration use the
published physics collision entry. Game-specific reflection, steering and
damage remain here.

Use stable object/slot order, relative sweeps for moving paddles and gates,
eight contacts per tick, once-per-target-per-tick damage and detached state.
Retain an explicit release after a drain and neutral omitted input. Scoring
comes only from target health transitions and is checked against restored
health. Terminal state freezes. Runtime pause, campaign transitions and result
verification are outside this core.

Structural authoring checks reject intersecting solids and gate envelopes;
they do not prove reachability, reaction fairness or level solvability. This
increment supplies no authored challenge inventory, graphics, endless generator,
online integration or human depth evidence. None of those gates is relaxed.
`arcade.games.prism-breaker.enabled` and the complete public-launch barrier
remain disabled; the unpublished core adds no capability or rollout override.

The next increment adds thirty individually specified candidate stages in the
same private module boundary. Box/room helpers construct geometry only; they do
not generate campaign layouts or duplicate runtime randomness. Strict stage
parsing returns detached content and fails on unknown identities. Public entries
still do not import the rules or authored geometry, with real-bundle tests for
both exclusions. A future content release needs reviewed immutable artifacts
and an inventory; these private candidates do not populate that inventory.

Test-only route screening uses the published swept-sphere query on a bounded
one-unit grid. It conservatively treats a gate's entire travel envelope as solid,
removes geometrically contacted targets and follows their relay links. Negative
sealed/self-locked fixtures prevent trivial success. This detects some authoring
errors but deliberately ignores actual paddle control, gravity, lives and gate
timing; it is neither a ball-trajectory completion witness nor human evidence.
Actual rules launch/restore tests separately cover all candidates in every
profile with one/two slots. Solvability and fairness remain explicit later gates.

Controlled completion witnesses now supplement the geometric check. A test-only
pilot supplies legal intentions from initial state, and the real rule step alone
updates gameplay. Every candidate/profile/roster must reach completion within
36,000 ticks, retain lives, derive the correct score and have both co-op paddles
contribute. Content, intention-stream and final-state hashes bind each witness;
a mid-play state serialization round trip must reproduce it. Terminal gameplay
must remain frozen. The pilot uses exact-state bounce prediction, so these are
automated trajectory witnesses only. No public assist, human fairness/depth
evidence, host checkpoint or authority proof is introduced.

The private presentation increment uses the published gpu-shared 1.11.2
`game-scene` contract and gpu-renderer 0.2.69. The game owns original mesh data
and strict rule-state projection; the shared adapter owns validation, transforms,
GPU work, resize and disposal. It introduces no competing animation loop, input,
camera gesture handler or resource manager. Both packages stay development-only
while the public entries exclude this code.

Collision and presentation share frozen arena/ball/paddle dimensions and the
same gate-position function, preserving the recorded gameplay trajectories.
Projection admits state through the existing rules and returns detached scene
trees. Logical forward maps to native -Z with corrected triangle winding, keeping
input X rightward and lighting on visible faces. Camera fit accepts a bounded
viewport ratio. Mesh preparation and expansion must fit the published adapter's
limits even at maximum rule content. Real-adapter contract tests and a separate
native browser smoke complement the headless rules. This does not establish a
production host, full accessible presentation, physical-phone performance or
human qualification; those gates remain unchanged.

The private endless increment retains this boundary. Game-owned finite room
grammar and recipe validation live in `src/games/prism/endless.ts`; a caller
supplies random draws, and the future released runtime remains the sole owner
of seeded state and checkpoints. Recipe reconstruction performs no random draw.
Four bounded selection attempts followed by a known admitted nonrecent recipe
avoid unbounded regeneration. All finite geometry/profile/roster combinations
are exercised through the real rules, not a geometry-only solvability claim.
Public entries, rights records and qualification remain unchanged; automated
completion cannot establish human duration or fairness.

The private challenge mastery projection keeps achievement evaluation in the
game while account authority and atomic persistence stay in the host. It reuses
the canonical challenge and terminal-state parsers and stores only bounded,
monotonic per-challenge/profile/mode facts. A repeated terminal result or restored
copy cannot add another distinct clear or re-emit an already-complete goal when
applied to current progress. No elapsed time, database, ledger or shared
achievement framework is added. The existing player-system achievement read
model can display curated results later; it does not own these game rules.
Shape-valid input remains untrusted unless the host authenticates its origin and
commits against current account state. Public inclusion, account integration and human/device qualification remain pending.

The separate clean-streak projection follows the same boundary: five distinct
no-drain authored clears in one profile/player-count partition, with bounded
recent history and monotonic best. The host supplies contiguous attempt ordinals
and atomically applies all ended or abandoned attempts to current account state.
Exact last receipts are idempotent even when JSON property order changes; old,
gapped and conflicting receipts fail. A reset cannot revoke an earned best.
The projection adds no ledger, sequence allocator, storage or simulation clock,
and cannot authenticate a client-supplied history. Actual rule validation and
public-bundle exclusion are tested; playable host integration remains required.

The bounded eventful rule advance shares the ordinary simulation. A game-owned
bank trace consumes its ordered facts and binds stage/profile/roster/tick to the
core checkpoint. Only a controlled paddle return, side-wall bank and first target
damage earns credit; intervening contacts reset the shot. Private mastery format
1.1.0 adds a required bank-clear fact. The future host must authenticate history
and atomically persist trace, core state and current progress together.

Sound/semantic projection also consumes those same bounded facts. Reuse the
published game-audio-web 0.1.14 generated cue contract; do not add an audio engine.
The pure projection emits one cue and at most six aggregate translation messages,
without retaining object IDs, state or a queue. The host owns activation, mute,
pause/disposal, remote `game.audio.foundation.enabled` evaluation and semantic
presentation. Frequent contact messages are not live-region announcements.
The audio dependency remains development-only until reviewed public integration.

The private session adapter implements the released runtime `GameRules` contract
instead of adding a game clock, input queue, random generator or save format.
Schema composition reuses the core, trace and recipe shapes; existing parsers
still enforce cross-field content binding. A single derived board cache is
bounded and contains no session progress. Restoring state reconstructs content
without consuming entropy. Feedback is bounded to the latest step and is cleared
on silent terminal steps, avoiding repeated cues.

Game-owned mode progression uses a fresh leader-only Continue/Retry edge. Retry
is restricted to lost boards, preserves the room recipe and clears attempt facts.
Continuing an earned clear advances exactly one board; terminal campaign/tutorial
and the bounded final endless room freeze. New boards disarm held launch input
until release. Score is derived from the finite content sequence and parsed
target health; no client cumulative score is admitted. Recent endless keys must
match their round family/tier and the current recipe.

Runtime 0.1.0 owns pending input, pause and atomic checkpoint rollback. The real
multiplayer 0.1.0 authority fixture verifies authenticated slot binding and live
disable/fencing without introducing a parallel authority. Both packages remain
development-only until public integration. Strict shape validation does not
authenticate earned history; host account transactions, transport, presentation
and rights/device/human qualification remain required. Public exports, pending
rights/content records and disabled rollout controls are unchanged.

The private terminal-result adapter reuses the session inspector and released
multiplayer result contract. Campaign/endless final clears and exhausted lives
produce shared points; tutorials and inter-board summaries do not finalize.
Campaign-start and endless metrics remain distinct. The adapter binds exact
game/version/profile/roster/solo-or-co-op configuration to a host-owned synchronous
committed-room view and its initial room/epoch. Unsupported gameplay assistance
fails closed. Current departed members forfeit without score; no subject,
connection identity or alias enters the game outcome.

Released authority independently checks its live room and eligibility, prepares
one immutable result candidate and stops the runtime. A stale host view that
misclassifies a departed member is rejected there. The game adapter owns no
authority, room cache, clock, transport, rank permission or result store. Host
atomic room/result/outbox commitment and all public qualification remain pending.

The private continuous browser fixture consumes verified public game-runtime
0.2.0 controls, input sampling and the single animation driver. A pure game-owned
mapper applies profile geometry and neutral-input semantics; it adds no browser
listeners, queue, timer or mutable target. Actual fixed ticks determine movement
and runtime identity determines admission. The fixture composes the existing
session and presentation with native gpu-shared resources, cancels stale board
setup, and requires explicit local resume after suspension. Its fixed-aspect
canvas resizes through the scene adapter without changing game state.
The fixture has no account/online authority or cloud progress. It remains
development-only and excluded from the exact public inventory; physical-device,
accessibility, rights and human-depth qualification are still required.

The fixture's optional sound composes the existing runtime per-step audio port
with the released generated cue player. Sound starts muted and activates only
from a browser user gesture; four voices and volume 0.2 bound its output. Render
coalescing and checkpoint display cannot replay cues. A generation guard and
two-second UI deadline prevent stale activation from overriding mute or teardown;
only one activation request may be outstanding. Lifecycle boundaries stop voices,
page teardown disposes resources, and audio failures preserve visual play. Resume
reactivates from its user gesture after interruption. No new audio engine, queue,
asset downloader or dependency is introduced. Development enablement must not be
copied into production, where remote audio admission and qualification still apply.

Manual local recovery uses the released runtime's save session and browser
recovery store in a dedicated development database/non-account scope. The game
owns only explicit Save/Restore controls and replacement of its validated runtime;
the shared package retains atomic revisions, bounded operations and journal
preservation. No cloud request, custom database format or migration is added.
Construct and restore a replacement before disposing the current run, then keep
it paused. Incompatible data, concurrent-tab conflicts and storage failure cannot
overwrite the retained checkpoint or prevent unsaved play. Teardown disposes
both recovery resources and ignores late results. Account-bound production
recovery remains the site's separately authenticated integration.

The owner's presentation correction replaces the private setup workspace with
a gallery leading directly to viewport-filling play. The page owns navigation,
the minimal HUD and a native pause dialog; the released runtime still owns all
game timing and browser input. Contextual serve/continue/retry actions remain
available, with instructions, settings, sound and manual recovery behind pause.
The existing scene adapter follows the real viewport aspect with dimensions
bounded by its public limits. Browser fullscreen/orientation lock is unnecessary;
zoom, safe areas and focus are preserved. Only an outstanding deliberate play or
continuation action may resume after asynchronous scene preparation. Pause,
exit, failure and teardown cancel it. The gallery contains only this private
candidate, and neither this presentation nor the upcoming native-control
integration establishes public admission or replaces physical-device review.

The native-control increment consumes the verified public game-runtime 0.3.0
browser entry. Generic gesture recognition, orientation permissions, calibration,
screen-coordinate projection and sensor cleanup remain in that owning package.
Prism validates the resulting intentions and current phase, maps taps to its
existing serve/next/retry actions, and applies tilt through the actual fixed tick
and current paddle. Direct touch has priority, keyboard direction remains
independent, and rotation is validated but unused by this paddle mode. No key
events are synthesized and no raw pose enters saves, diagnostics or network data.
Opt-in motion controls live in pause; permission alone is not readiness. Explicit
suspension cancels sensing and late permission callbacks. Automatic chamber
preparation may retain calibrated control, while calibration loss during play
pauses fairly for re-centring or touch. Unavailable motion never blocks touch.
