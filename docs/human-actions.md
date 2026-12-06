# Human actions

- [ ] Connect Watchless to the Anthropic API (blocks: 13-real-tool-verification)
  1. Run `ant auth login`, or create a key at https://console.anthropic.com/settings/keys and export it as `ANTHROPIC_API_KEY` in your shell profile
  2. Run `make run` and open http://localhost:8765
  Verify: `curl -s localhost:8765/api/health` reports credentials present, and one real short Video produces a full Article
