---
"@scarlett-player/analytics": patch
---

Batched analytics beacons already in flight now survive page unload exactly once (including when the final unload beacon is dropped), while unbatched headers-pending beacons accepted before a final unload—including an earlier view's pending viewEnd and same-task held beacons—remain suppressed by design.
