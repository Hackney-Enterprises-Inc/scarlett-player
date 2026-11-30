---
"@scarlett-player/embed": patch
---

- The missing-playlist warning says only the first item plays only when it does, not when a different `data-src` is set.
- `iframe.html` loads the share addon itself when `share-url` is set; if it cannot, the player is still created.
- With no `data-src`, or one matching the first playlist item, the playlist starts on that item, so Next goes to the second.
- The lock screen shows the configured title, artist, album and artwork, including for audio files such as `.mp3` that used to show the filename.
- Playlist item artwork (or its poster) now stays with the track after Next and Previous.
- The README now says the watermark addon works with the audio build too.
