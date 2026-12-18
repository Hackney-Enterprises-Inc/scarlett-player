---
"@scarlett-player/analytics": patch
---

An unbatched `sendUnload()` now discards queued overflow beacons and cancels the drain timer before sending the final `viewEnd`, so a cancelled page unload or a BFCache-restored page can no longer flush older beacons after the view has ended.