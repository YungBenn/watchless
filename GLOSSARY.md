# Watchless

Turns a YouTube video into a detailed written Article by listening to its audio and looking at its frames, so the video never has to be watched.

## Language

### Source

**Video**:
A single YouTube video, identified by its YouTube video id regardless of which URL form pointed to it.
_Avoid_: Link, URL, clip

**Transcript**:
The timestamped text of everything spoken in a Video, produced by Watchless itself from the audio. YouTube's own captions are never used.
_Avoid_: Captions, subtitles

**Frame**:
A still image of one picture a Video shows, such as a slide or a drawing, taken once that picture is complete and kept with its timestamp. An empty picture gives no Frame.
_Avoid_: Screenshot, screen capture, snapshot

### Output

**Article**:
he detailed written account of one Video, built from its Transcript and Frames. A Video has at most one Article; regenerating replaces it.
_Avoid_: Summary, report, notes

**Partial Article**:
An Article whose writing stopped before the end. It stays readable and is marked as cut off.
_Avoid_: Draft, broken article

**Visuals-only Article**:
An Article written from Frames alone because the Video has no speech.
_Avoid_: Silent article, frames-only summary

**Article language**:
The language the Article is written in: the language most of the Video is spoken in.
_Avoid_: Detected language

### Processing

**Job**:
One run of processing for one Video, from submission until it finishes, fails or is cancelled. Only one Job is active at a time; a Job lost to a server stop leaves its Library entry as it was.
_Avoid_: Task, run, request

**Stage**:
One step of a Job: download, transcribe, frames, write.
_Avoid_: Step, phase

**Resume**:
Starting a Job for an incomplete Library entry at its first unfinished Stage.
_Avoid_: Retry, continue

**Regenerate**:
A Job that rewrites a Video's whole Article from its stored Transcript and Frames, running only the write Stage.
_Avoid_: Retry, rewrite, redo

### Storage

**Library**:
The collection of every Video Watchless has processed or started processing.
_Avoid_: History, archive

**Library entry**:
Everything stored for one Video in the Library. It is **incomplete** when its Article was never written, because a Job was cancelled or failed after some Stages finished, **partial** when it holds a Partial Article, and **complete** otherwise.
_Avoid_: Item, record
