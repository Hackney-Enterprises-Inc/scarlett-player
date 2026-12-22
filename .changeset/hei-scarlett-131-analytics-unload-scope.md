---
"@scarlett-player/analytics": patch
---

Batched analytics beacons already in flight now survive page unload exactly once on the final unload send. When the final unload payload itself is dropped, a headers-pending batch survives only while the page stays alive and is lost if the page terminates. Unbatched headers-pending beacons accepted before a final unload—including an earlier view's pending viewEnd and same-task held beacons—remain suppressed by design.
