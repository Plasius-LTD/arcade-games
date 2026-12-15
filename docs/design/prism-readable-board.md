# Readable 3D paddle-and-brick play

9 December 2026. Existing Task arcade-games#2, Story site#2423, Feature site#2391, Epic site#2382. This supersedes the frontal chamber/two-axis design for the owner's playable review. The owner found the shipped depth-catching game unplayable while approving its touch controls.

## Experience

Show the whole board from a fixed elevated camera. The paddle moves left/right along its near edge, and the ball travels across one readable plane towards original brick formations. Return angle depends on the contact position on the paddle. Depth belongs to solid bevelled pieces, rail geometry, lighting, ball shadow/trail and impact feedback; players must not judge an obscured ball's distance towards the camera. Keep native press/drag/swipe, contextual tap, optional calibrated tilt and independent keyboard support. Keep gallery → full-view play, minimal stage/score/lives HUD and Pause.

Author thirty distinct planar campaign formations and six progressive lessons, with three existing profiles and bounded seeded endless variations. Introduce gaps, armoured bricks, banks, relay gates and moving gates gradually. Keep the near half clear for reaction time. Make ball, paddle, remaining targets and different target states distinguishable by shape/marking as well as colour. The game must visibly respond to hits and stage clears.

## Reuse and compatibility

The board is 14 by 18 logical units, with a 0.22-radius ball and paddle at Z=-7.
The complete rail perimeter fits viewport ratios 0.4–3. Camera and instances use
a 0.25 native scale. Direct touch maps to the projected horizontal paddle range;
keyboard and calibrated tilt retain continuous steering. The compact field and
larger ball correct the first browser candidate's narrow, distant presentation.

Continue using published @plasius/game-runtime for ticks/input/sensors/checkpoints, @plasius/gpu-physics/collision for sweeps, @plasius/gpu-shared/game-scene and gpu-renderer for the scene, game-audio-web for cues and schema for validation. No dependency additions, alternate renderer, clock, storage adapter or physics implementation. Add a strict optional board layout to the existing private rules; constrain ball/paddles/forces/moving gates to its play plane. Keep legacy private rules and their regression witnesses intact. Board sessions have distinct rules/content identity and separate local recovery scope; do not silently reinterpret or overwrite earlier preview saves.

## Requirements before implementation

- Regression: a board stage must reject depth displacement/velocity, vertical paddle movement, non-planar forces or gate travel; ordinary controls cannot leave the plane. Swept returns, banks, drains and score/health invariants still use the existing physics.
- Thirty unique detached campaign stages, six independent progressive lessons and all finite endless recipes validate without overlaps. No unbreakable enclosure traps a required target. Exact-state test pilots cover profiles and representative mechanics. They predict returns and seek remaining target centres without editing gameplay state; they are reachability checks, not ordinary-player or human-duration evidence.
- Full board and ball remain visible in portrait/landscape/phone viewports, with solid readable paddle/bricks and colour-independent health/relay cues. Test projection bounds and inspect the real GPU result, including active play rather than only successful load.
- Session progression, retry, seeded replay, pause, contextual tap, tilt cancellation, sound and manual save/restore remain covered; old saves are preserved under their previous identity.
- Changed source appears in combined LCOV at >=80%; full tests/types/lint/build/privacy/pack checks remain intact. Update README, Unreleased, ADR and review documentation.

## Delivery and limits

The existing game flag arcade.games.prism-breaker.enabled and host owner capabilities continue to gate this review; owner permissions have no automatic expiry. Produce the replacement artifact only through main/cd.yml/production after normal protected CI, then pin exact source/run/artifact/digests in the site's existing approved CD route. Keep public launch closed. This replaces a rejected play concept and does not establish final naming/rights, physical iPad acceptance or ten-hour depth. Require the owner's actual play feedback on the redesigned review.

## Native development observations

The exact-state assisted completion matrix passed all 204 trajectories: thirty campaign
boards in three profiles, six lessons in three profiles and all 96 bounded endless
layouts in the standard profile. It uses the existing deterministic test pilot,
with no state edits or production assistance. Session tests separately cover
actual runtime trajectory parity, complete campaign/tutorial transitions, endless
tier scoring, checkpoint restore and incompatible legacy saves. A relay/armour
regression requires both the diamond and every remaining-hit mark to be present.

The actual WebGPU fixture rendered at 1280×720, iPad viewport sizes 1024×1366 and
1366×1024, and phone size 390×844. Ordinary launch destroyed a brick and scored
100; an unreturned ball consumed a life and returned to ready. A held pointer
placed the paddle beneath its X coordinate. The whole board remained visible;
portrait canvas/document dimensions matched without overflow. No inspected
browser errors or warnings were reported. These are desktop checks, not physical
iPad or long-session qualification. Captures are local validation artifacts.

Restart the local server after edits if transformed modules remain stale: this
check caught an old rules module paired with the new scene. A stale preview does
not validate current source.

