---
'@scarlett-player/audio-ui': patch
---

Fix a track without a cover keeping the previous track's artwork. Artwork now comes only from `poster` state: if your own code emits `playlist:change`, set `poster` to the track's artwork (or `''`) instead of relying on the event payload.
