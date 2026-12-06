# 04: Real transcription

**What to build:** The transcribe Stage uses `mlx-whisper` with `whisper-large-v3-turbo` to produce a timestamped Transcript with live progress, and recognises when a Video has no speech.

**Blocked by:** 01 (Walking skeleton: paste a URL, get an Article)

**Status:** ready-for-agent

- [x] The real Transcriber produces timestamped segments plus a language guess, with `condition_on_previous_text=False`
- [x] Transcription progress is reported as a percentage in the Job's events
- [x] A Video with no speech is reported as no speech, not as an empty Transcript error
- [x] The language guess is kept only as a transcription hint
- [x] The fake Transcriber supports a canned Transcript and the no-speech case
