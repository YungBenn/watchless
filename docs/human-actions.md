# Human actions

- [ ] Connect Watchless to the Anthropic API (blocks: 13-real-tool-verification)
  1. Run `ant auth login`, or create a key at https://console.anthropic.com/settings/keys and export it as `ANTHROPIC_API_KEY` in your shell profile
  2. Run `make run` and open http://localhost:8765
  Verify: `curl -s localhost:8765/api/health` reports credentials present, and one real short Video produces a full Article

- [ ] Run the real-tool check (blocks: 13-real-tool-verification)
  1. Finish the Anthropic step above
  2. Run `make install`, then `make run` and open http://localhost:8765
  3. Paste a short real YouTube Video with speech (a few minutes). Check: the Article is in the spoken language, `[m:ss]` links open YouTube at that moment, Frames appear inline
  4. Paste a music-only Video. Check: a Visuals-only Article with the "No speech in this video" banner (the no-speech threshold is unverified on real music)
  5. Tell the agent what you saw; problems become new tickets
  Verify: both entries show as complete in the Library sidebar and their `library/<video-id>/article.md` files exist
