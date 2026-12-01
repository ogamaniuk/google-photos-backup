#!/bin/bash
set -e
cd "$(dirname "$0")"
K=kit
if [ ! -f raw_clean.mp4 ] || [ strip.mkv -nt raw_clean.mp4 ]; then
  ffmpeg -v error -y -i raw.mp4 -i strip.mkv -filter_complex "[0:v]fps=30[a];[a][1:v]overlay=2108:128:shortest=1" -c:v libx264 -preset fast -crf 10 -pix_fmt yuv420p raw_clean.mp4
fi
ffmpeg -v error -y -i raw_clean.mp4 \
 -loop 1 -framerate 30 -i $K/bg.png -loop 1 -framerate 30 -i $K/mask.png -i $K/email.png \
 -loop 1 -framerate 30 -t 3 -i $K/intro.png -loop 1 -framerate 30 -t 4.5 -i $K/outro.png \
 -i $K/cap1.png -i $K/cap2.png -i $K/cap3.png -i $K/cap4.png \
 -filter_complex "
 [0:v]split=4[r1][r2][r3][r4];
 [1:v]split=4[b1][b2][b3][b4];
 [2:v]format=gray,split=4[m1][m2][m3][m4];
 [r1]trim=0:6,crop=2405:1239:0:127[c1];
 [c1]setpts=PTS-STARTPTS[s1];
 [r2]trim=15:27.5,crop=2405:1239:0:201[c2];
 [c2]setpts=(PTS-STARTPTS)/1.5[s2];
 [r3]trim=29:40,crop=2405:1239:0:201[c3];
 [c3]setpts=PTS-STARTPTS[s3];
 [r4]trim=44:51.5,crop=2405:1239:0:201[c4];
 [c4]setpts=PTS-STARTPTS[s4];
 $(for i in 1 2 3 4; do echo "[s$i]fps=30,scale=1700:876:flags=lanczos,format=rgba[v$i];[v$i][m$i]alphamerge[a$i];[b$i][a$i]overlay=110:170:shortest=1[o$i];[o$i][$((5+i))]overlay=0:0,format=yuv420p,settb=AVTB,setsar=1[g$i];"; done)
 [4:v]fps=30,format=yuv420p,settb=AVTB,setsar=1[gi];
 [5:v]fps=30,format=yuv420p,settb=AVTB,setsar=1[go];
 [gi][g1]xfade=transition=fade:duration=0.5:offset=2.5[x1];
 [x1][g2]xfade=transition=fade:duration=0.5:offset=8.0[x2];
 [x2][g3]xfade=transition=fade:duration=0.5:offset=15.833[x3];
 [x3][g4]xfade=transition=fade:duration=0.5:offset=26.333[x4];
 [x4][go]xfade=transition=fade:duration=0.5:offset=33.333,fade=t=in:st=0:d=0.4[out]" \
 -map "[out]" -c:v libx264 -preset slow -crf 17 -profile:v high -pix_fmt yuv420p -r 30 -movflags +faststart photos-backup-launch.mp4
ffprobe -v error -show_entries format=duration:stream=width,height,r_frame_rate -of compact photos-backup-launch.mp4
