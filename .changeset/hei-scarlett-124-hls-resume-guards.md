---
"@scarlett-player/hls": patch
---

A playback resume refused after a reload now rechecks load and element ownership around its synchronous state writes, so a listener that starts a replacement load or destroys the plugin mid-refusal is no longer overwritten by stale state or left with a pause-release timer armed for the abandoned resume.