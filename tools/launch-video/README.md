# Launch video and Product Hunt images

How `dist/photos-backup-launch.mp4` and `docs/store/producthunt/*.png` were made
from a screen recording of the dashboard (Edge window, 2432×1440).

1. `make_kit.py` (Windows, Pillow): background, rounded mask, captions, title
   and end cards, and `email.png`, the "you@gmail.com" patch. Writes `kit/`.
2. `track.py` (any machine with numpy, Pillow, ffmpeg): finds the Google
   account address in every frame (template match, also while the page
   scrolls) and paints the patch over it.
   `python3 track.py scan` prints the matches; `python3 track.py apply` writes
   `strip.mkv`, the patched column.
3. `edit.sh` (ffmpeg): lays `strip.mkv` over the recording (`raw_clean.mp4`),
   cuts four segments, frames them on the background with captions, adds the
   cards and fades. Output: `photos-backup-launch.mp4`, 1920×1080, 30 fps.
4. `gallery.py` (Pillow): the 1270×760 Product Hunt gallery images and the
   240×240 thumbnail, from frames of `raw_clean.mp4` and the store screenshots.

Expects `raw.mp4` (the recording), `full3.png` and `full10.png` (full frames
at 3 s and 10 s, used as templates) in the working folder. Segment times and
crop offsets in `edit.sh` are specific to that recording.
