# ADR 0009: Readable board gameplay

Status: Accepted for the owner-directed private review correction.
Date: 9 December 2026.
Task arcade-games#2, Story site#2423, Feature site#2391, Epic site#2382.

## Context

The owner rejected the shipped chamber as unplayable: catching a ball in depth
lost the paddle-and-brick game's readable aiming and return loop. The native
touch controls were acceptable. Physical-device acceptance remains required.

## Decision

Use a compact 14-by-18 logical board, horizontal near-edge paddle and X/Z ball
plane. A fixed elevated camera fits the whole table. Original solid meshes,
lighting, shadow/trail, armour/relay marks and bounded impacts supply depth.
Camera and touch share one viewport definition, so unused canvas space does not
distort direct targeting. Native scale is 0.25 metres per logical unit; collision
coordinates and determinism are independent of visual scale.

Extend private rules with strict optional `layout: "board"`; retain legacy
rules/witnesses. Thirty new formations, six lessons and 96 bounded endless recipes
use planar geometry. Released Plasius packages retain sweeps, ticks/entropy,
gestures/sensors, audio, recovery and rendering. Add no framework or dependency.

Board rules/content identity is 2.0.0, with distinct IDs and separate hosted/local
recovery databases and scopes. Preserve earlier saves and reject incompatible
state. Public npm exports remain unchanged. Deliver only the exact successful
main/CD/production artifact through the site's existing approved CD route.

## Rollout and consequences

Host-evaluated `arcade.view`, `arcade.play`, `arcade.pilot` capabilities and
`arcade.games.prism-breaker.enabled` gate the review; no local production override.
Disable the game flag to withdraw it, or pin the prior verified artifact through
normal site CD for rollback. Owner permissions retain no automatic expiry;
public-launch controls remain disabled.

Ordinary-input completion, session accounting/replay, camera fitting and native
desktop checks are regression evidence. They do not establish physical touch or
sensors, ten human hours, independent depth, online/account services or rights.
