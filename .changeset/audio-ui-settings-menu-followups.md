---
"@scarlett-player/audio-ui": patch
"@scarlett-player/ui": patch
---

Defer `@scarlett-player/audio-ui` artist updates on `playlist:change` until the matching track source loads and preserve the committed artist across layout switches, preventing queue-only removals from overwriting the playing track's metadata; add initial-render empty track ID caption menu test coverage and style/doc cleanup in `@scarlett-player/ui`.
