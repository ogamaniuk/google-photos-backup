# Launch video and Product Hunt images

How `dist/photos-backup-launch.mp4` and `docs/store/producthunt/*.png` were made
from a screen recording of the dashboard (Edge window, 2432×1440).

1. `track.py` (any machine with numpy, Pillow, ffmpeg): finds the Google
   account address in every frame (template match, also while the page
   scrolls) and paints a "you@gmail.com" patch over it.
   `python3 track.py scan` prints the matches; `python3 track.py apply` writes
   `strip.mkv`, the patched column, which is laid over the recording as
   `raw_clean.mp4`.
2. `annot.py` (Windows, Pillow): the callouts. Yellow stickers, red boxes and
   arrows, placed in the recording's own pixel coordinates. Writes one
   transparent 1920×1080 PNG per callout plus `vid/overlays.json` (start and
   end times), and the annotated 1270×760 gallery images from frames of
   `raw_clean.mp4` and the store screenshots.
3. `edit.sh` (ffmpeg, generated from `overlays.json`): cuts four segments of
   `raw_clean.mp4`, crops to the page, joins them with short fades, holds the
   last frame, and fades each callout in and out on top.

Expects `raw.mp4` (the recording), `full3.png` and `full10.png` (full frames
at 3 s and 10 s, used as templates) in the working folder. Segment times and
crop offsets in `edit.sh` are specific to that recording.
