"""Frame extractor: a JPEG of each picture a Video shows, once it is complete. Always run for real with ffmpeg."""

import math
import re
import shutil
import subprocess
import tempfile
from bisect import bisect_right
from dataclasses import dataclass
from itertools import pairwise
from operator import gt
from pathlib import Path

from watchless.video_source import Progress

SCENE_THRESHOLD = 0.3
MIN_GAP = 1.0
"""Seconds between two Frames at the least."""
WIDTH = 1280
"""The width of a 720p Video. Smaller Videos keep their own."""
MAX_BYTES = 22_000_000
"""All Frames of a Video together: they go to Claude in one request, which may be 32 MB as base64."""

# The Video is sampled twice a second as an edge map: a small grid that is bright where the picture has
# lines, text or texture, and black where it is empty. A cell above INK is inked.
SAMPLE_GAP = 0.5
GRID = (96, 54)
CELLS = GRID[0] * GRID[1]
INK = 6
INKED = bytes(b"01"[value > INK] for value in range(256))

BLANK = 0.002
"""A picture with no more than this share of the grid inked shows nothing."""
OVERLAY = 0.05
"""A logo that is always on screen takes up no more than this share of the grid."""
LOST = 0.3
"""When this share of a picture's ink is gone, it has made way for another one."""
FADED = bytes(max(0, int(0.6 * value) - 4) for value in range(256))
"""A cell has lost what it showed when it drops below this, given how bright it was."""
CHANGED = 0.006
"""When what this share of the whole grid showed is gone, a part of the screen shows something else, such
as the code in an editor or a dialog, even though the menus and bars around it stay."""
STILL = 0.15
"""Two samples that differ in less than this share of their ink show a picture at rest."""
COMPLETE = 0.98
"""A picture is complete at the first sample with this share of the most detail it reaches."""
MIN_SHOWN = 1.5
"""Seconds a picture must stay to count, unless its shot has nothing better."""
PROGRESS_GAP = 60.0
"""Seconds after which a picture that is still being drawn may also be shown on the way."""
LONG_GAP = 20.0
"""Seconds of Video in which one Frame is taken anyway if the picture looks different from every
other, as in a walk through a place filmed in one take."""
DIFFERENT = 0.1
"""A picture looks different when this share of what another one showed is gone, also when both are moving."""


@dataclass
class Frame:
    index: int
    """1-based, as in the Article's [[F<n>]] markers."""
    file: str
    time: float


@dataclass
class Sample:
    time: float
    ink: int
    """One bit per grid cell, set where it is inked."""
    detail: int
    """How strong the edges are in total: it grows as a picture is drawn and drops while it fades."""
    grid: bytes
    """How strong the edges are in each cell."""


@dataclass
class Moment:
    time: float
    shown: float
    """Seconds its picture stays on screen."""
    ink: int
    grid: bytes


def frame_cap(duration: float) -> int:
    """max(60, 1 per minute of video), never more than 150."""
    return min(150, max(60, math.ceil(duration / 60)))


def thin(moments: list[Moment], cap: int) -> list[Moment]:
    """At most cap moments, spread evenly: from each group of neighbours, the picture shown longest."""
    if len(moments) <= cap:
        return moments
    bounds = [i * len(moments) // cap for i in range(cap + 1)]
    return [max(moments[a:b], key=lambda m: m.shown) for a, b in pairwise(bounds)]


def alike(a: Sample | Moment, b: Sample | Moment, tolerance: float) -> bool:
    return (a.ink ^ b.ink).bit_count() <= tolerance * (a.ink | b.ink).bit_count()


def lost(a: Sample | Moment, b: Sample | Moment) -> int:
    """How many cells no longer show in b what they showed in a."""
    return sum(map(gt, a.grid.translate(FADED), b.grid))


def part_changed(shot: list[Sample]) -> float:
    """How many cells must be lost for a part of the picture to count as changed: more than keep changing
    anyway, so that a speaker who moves, in full or in a corner, is not a new picture each time."""
    moving = sorted(lost(a, b) for a, b in pairwise(shot))
    return max(CHANGED * CELLS, 2 * moving[len(moving) * 4 // 5] if moving else 0)


def same(a: Moment, b: Moment) -> bool:
    return alike(a, b, 0.05) and within(a, b, CHANGED * CELLS)


def within(a: Moment, b: Moment, cells: float) -> bool:
    return max(lost(a, b), lost(b, a)) < cells


def pictures(shot: list[Sample], changed: float) -> list[list[Sample]]:
    """The samples of each picture in a shot. Drawing more onto a picture keeps it the same one; wiping
    it, changing a part of it, or moving on without a hard cut, starts the next."""
    still = [
        s
        for i, s in enumerate(shot)
        if (i > 0 and alike(shot[i - 1], s, STILL)) or (i + 1 < len(shot) and alike(s, shot[i + 1], STILL))
    ]
    if not still:  # the camera never rests: the sharpest sample stands for the shot
        return [[max(shot, key=lambda s: s.detail)]]
    found: list[list[Sample]] = []
    fullest = still[0]
    for sample in still:
        if (
            found
            and (fullest.ink & ~sample.ink).bit_count() <= LOST * fullest.ink.bit_count()
            and lost(fullest, sample) < changed
        ):
            found[-1].append(sample)
            fullest = max(fullest, sample, key=lambda s: s.detail)
        else:
            found.append([sample])
            fullest = sample
    lasting = [p for p in found if p[-1].time - p[0].time >= MIN_SHOWN]
    return lasting or [max(found, key=lambda p: p[-1].time - p[0].time)]


def moments_of(picture: list[Sample], blank: float) -> list[Moment]:
    """When to take a picture: as soon as it is complete, and on the way there if that takes long."""
    most = max(s.detail for s in picture)
    complete = next(s for s in picture if s.detail >= COMPLETE * most)
    shown = picture[-1].time - picture[0].time
    chosen: list[Sample] = []
    due, drawn = picture[0].time + PROGRESS_GAP, blank
    for sample in picture:
        if sample.time > complete.time - PROGRESS_GAP:
            break
        if sample.time >= due and sample.ink.bit_count() >= 1.5 * drawn:
            chosen.append(sample)
            due, drawn = sample.time + PROGRESS_GAP, sample.ink.bit_count()
    return [Moment(s.time, shown, s.ink, s.grid) for s in [*chosen, complete]]


def choose(samples: list[Sample], cuts: list[float]) -> list[Moment]:
    """The moments worth a Frame, in time order: no empty pictures, and none twice."""
    if not samples:
        return []
    # What nearly every sample shows is a logo or a border, not what the Video is about.
    some = samples[:: len(samples) // 200 + 1]
    often = 0.9 * len(some)
    overlay = sum(1 << bit for bit in range(CELLS) if sum(s.ink >> bit & 1 for s in some) >= often)
    if overlay.bit_count() > OVERLAY * CELLS:
        overlay = 0
    # Compression smears its edges a little, so the cells around it count as part of it.
    overlay |= overlay << 1 | overlay >> 1 | overlay << GRID[0] | overlay >> GRID[0]

    shots: dict[int, list[Sample]] = {}
    for sample in samples:
        shots.setdefault(bisect_right(cuts, sample.time), []).append(sample)

    blank = BLANK * CELLS
    kept: list[Moment] = []
    for shot in shots.values():
        changed = part_changed(shot)
        moves = changed > CHANGED * CELLS
        for picture in pictures(shot, changed):
            for moment in moments_of(picture, blank):
                if (moment.ink & ~overlay).bit_count() <= blank or any(same(moment, k) for k in kept):
                    continue
                # Someone who moves and then sits as before is not a new picture either.
                if moves and any(k.time >= shot[0].time and within(moment, k, changed) for k in kept):
                    continue
                if kept and moment.time - kept[-1].time < MIN_GAP:
                    if moment.shown <= kept[-1].shown:
                        continue
                    kept.pop()
                kept.append(moment)
    if not kept:  # nothing but empty pictures: the Article still gets the fullest one
        fullest = max(samples, key=lambda s: s.detail)
        return [Moment(fullest.time, 0, fullest.ink, fullest.grid)]
    return fill_gaps(kept, [s for s in samples if (s.ink & ~overlay).bit_count() > blank])


def fill_gaps(kept: list[Moment], samples: list[Sample]) -> list[Moment]:
    """Adds the sharpest picture of every long stretch without a Frame, if it looks different."""
    filled = list(kept)
    stretches: dict[int, list[Sample]] = {}
    for sample in samples:
        stretches.setdefault(int(sample.time / LONG_GAP), []).append(sample)
    for stretch in stretches.values():
        free = [s for s in stretch if all(abs(s.time - f.time) >= LONG_GAP / 2 for f in filled)]
        if not free:
            continue
        best = max(free, key=lambda s: s.detail)
        if all(lost(f, best) >= DIFFERENT * f.ink.bit_count() for f in filled):
            filled.append(Moment(best.time, 0, best.ink, best.grid))
    return sorted(filled, key=lambda m: m.time)


def scan(video: Path, duration: float, progress: Progress) -> tuple[list[Sample], list[float]]:
    """Reads the whole Video once: its samples, and the times of its hard cuts."""
    graph = (
        "[0:v]split[a][b];"
        f"[a]select='gt(scene,{SCENE_THRESHOLD})*(isnan(prev_selected_t)+gte(t-prev_selected_t,{MIN_GAP}))',"
        "showinfo@cut,nullsink;"
        f"[b]select='isnan(prev_selected_t)+gte(t-prev_selected_t,{SAMPLE_GAP}-0.001)',"
        f"scale=640:-2,format=gray,sobel,scale={GRID[0]}:{GRID[1]}:flags=area,showinfo@sample[grid]"
    )
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-y",
        "-hwaccel", "videotoolbox",
        "-i", str(video),
        "-filter_complex", graph,
        "-map", "[grid]", "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:1",
    ]  # fmt: skip
    grids: list[bytes] = []
    with tempfile.TemporaryFile() as log:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=log)
        assert proc.stdout
        try:
            while len(grid := proc.stdout.read(CELLS)) == CELLS:
                grids.append(grid)
                if duration > 0:
                    progress(min(1.0, len(grids) * SAMPLE_GAP / duration))
        except BaseException:  # progress raises when the Job is cancelled: ffmpeg stops with it
            proc.kill()
            proc.wait()
            raise
        if proc.wait() != 0:
            log.seek(0)
            raise RuntimeError(f"ffmpeg failed: {log.read()[-2000:].decode(errors='replace')}")
        log.seek(0)
        times: dict[bytes, list[float]] = {b"cut": [], b"sample": []}
        for name, time in re.findall(rb"\[showinfo@(cut|sample) .*pts_time:(\S+)", log.read()):
            times[name].append(float(time))
    samples = [
        Sample(time, int(grid.translate(INKED), 2), sum(grid), grid)
        for time, grid in zip(times[b"sample"], grids, strict=True)
    ]
    return samples, times[b"cut"]


def save_frame(video: Path, time: float, path: Path, max_bytes: float) -> None:
    """Saves the picture at a time as sharp as max_bytes allows."""
    for quality in (2, 4, 7, 12):
        write_jpeg(video, time, path, quality)
        if path.stat().st_size <= max_bytes:
            return


def write_jpeg(video: Path, time: float, path: Path, quality: int) -> None:
    done = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-y",
         "-hwaccel", "videotoolbox",
         "-ss", f"{max(0.0, time - 0.01):.3f}", "-i", str(video),
         "-frames:v", "1", "-vf", f"scale='min({WIDTH},iw)':-2", "-q:v", str(quality), str(path)],
        capture_output=True,
    )  # fmt: skip
    if done.returncode != 0 or not path.exists():
        raise RuntimeError(f"ffmpeg failed: {done.stderr[-2000:].decode(errors='replace')}")


def extract_frames(video: Path, out_dir: Path, duration: float, progress: Progress) -> list[Frame]:
    shutil.rmtree(out_dir, ignore_errors=True)  # a stopped earlier run may have left Frames
    out_dir.mkdir(parents=True)
    samples, cuts = scan(video, duration, lambda done: progress(0.8 * done))
    chosen = thin(choose(samples, cuts), frame_cap(duration))
    frames: list[Frame] = []
    for index, moment in enumerate(chosen, 1):
        frames.append(Frame(index, f"{index:04d}.jpg", round(moment.time, 3)))
        save_frame(video, moment.time, out_dir / frames[-1].file, MAX_BYTES / len(chosen))
        progress(0.8 + 0.2 * index / len(chosen))
    return frames
