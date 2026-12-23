---
"@scarlett-player/hls": patch
---

An HLS manifest parse superseded mid-flight — a listener of the source write starts a replacement load, or the media-type write changes the media during processing — now rechecks load and element ownership around its state writes and the media:loaded emit, so the abandoned load no longer writes stale state or emits events for the replacement's source. A load replaced by a listener of the qualities write also no longer emits its quality:levels.