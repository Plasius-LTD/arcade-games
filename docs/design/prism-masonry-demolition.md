# Masonry demolition

Owner direction: make paddle play feel like knocking bricks out of a wall or
taking down a house. Existing task arcade-games#2, Feature site#2391 and stored
game flag remain the delivery scope. The previous candidate was rejected.

The first implementation is a visible masonry demolition sequence: an upright
facade, individual terracotta blocks with mortar joints, cracks on surviving
damaged bricks, and knocked-out pieces that tumble and fall. Keep the classic
readable paddle/ball plane; depth communicates material and destruction rather
than asking the player to catch an obscured approaching ball. Camera and input
must agree. Use the published Plasius scene/runtime/physics/audio stack.

Presentation debris is bounded and cosmetic, never a second physics authority.
Repeat projection at one tick must be stable. Reset history on replay, restore
or reduced motion; restored destroyed bricks must not explode again. Reduced
motion keeps static cracks and holes but removes moving debris. Preserve ball
visibility and rule/checkpoint identity. Test damage, removal, falling/rotation,
expiry, repeated projections, reset and bounds before source changes.

This slice does not claim support-driven building collapse, a finished house,
ten-hour depth or production availability. Those need actual mechanics/content,
game-feel review and approved delivery. Do not pad duration with repeated layouts.
The prior completion pilot predicts exact returns and seeks target centres; its
results establish reachability only, not human playability or duration.

## Wall silhouette correction

The owner explicitly rejects the separated chunky target shapes. Join courses
with narrow mortar joints: 1.72-wide bricks on a 1.75 pitch, 1.02-high courses
on a 1.05 pitch. Alternate a half-brick horizontal offset between courses.
Use shallow 0.20 visible relief. Match course widths/heights to collisions;
retain the collision slab depth that encloses the planar ball. Preserve holes after removal and the existing fracture/debris cues.
Check every campaign/tutorial/endless formation remains within the arena without
overlap, and verify completion after the collision/content change. Identify the
new content separately so older local recovery cannot silently change layouts.

## Hit and clear polish

Give a struck surviving brick a short bounded inward recoil, with a small mortar
puff on each hit and falling fragments only on destruction. Effects use snapshot
ticks, freeze on pause and reset on restore/replay; reduced motion suppresses
recoil and puffs. Bound puffs to eight impacts and six grains per impact. Keep
paddle/ball positions and camera stable. The clear action says Next wall, and
ready guidance calls this masonry demolition. Retain existing brick/clear audio
from the released audio player. This is the owner-authorised next review build;
require package CI/CD, site CI/CD and live verification before the iPad handoff.

## Windows and doors

Give the masonry frame more screen margin without changing the paddle's collision
range. Match touch to the smaller projection. Teach material behaviour in the
campaign: glass clears on contact without imparting a bounce, unlatched doors
swing aside intact, and latched doors bounce and break after two strikes.
Latch behaviour is authored for a wall, so retries and restored play agree.
An unlocked doorway gives the ball a straight path to a recessed rear target.
Use framed panes and tall timber doorways, with an intact leaf left at the jamb
after opening. Glass uses its own fragment colour; opened doors create no debris.
Keep other wall layouts, checkpoints from older versions and reduced motion intact.
Test pass-through velocity, a subsequent hit behind the doorway, closed-door bounce,
replay, saved state, rendering and existing campaign reachability.
