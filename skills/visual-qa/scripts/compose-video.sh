#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  compose-video.sh <frames-list.txt> <output.mp4> [--gif <output.gif>]

Arguments:
  <frames-list.txt>   ffmpeg concat demuxer file listing frames & durations
  <output.mp4>        Output MP4 path (H.264 / yuv420p / faststart)
  --gif <output.gif>  Optional lightweight GIF output (10fps, max width 1080px)
EOF
}

if [[ $# -lt 2 ]]; then
  usage >&2
  exit 1
fi

FRAMES_LIST="$1"
OUT_MP4="$2"
shift 2

OUT_GIF=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --gif)
      if [[ $# -lt 2 ]]; then
        echo "Error: --gif requires an output path" >&2
        exit 1
      fi
      OUT_GIF="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Error: ffmpeg not found in PATH" >&2
  exit 1
fi

if [[ ! -f "$FRAMES_LIST" ]]; then
  echo "Error: Frames list not found: $FRAMES_LIST" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT_MP4")"

# Lock canvas size to the first frame (even dimensions) when ffprobe is available
# so mid-recording viewport changes (e.g. responsive checks) never break ffmpeg concat.
VF_MP4="scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos,setsar=1,format=yuv420p"
if command -v ffprobe >/dev/null 2>&1; then
  FIRST_FRAME="$(sed -n "/^file '.*'$/ { s/^file '\(.*\)'$/\1/p; q; }" "$FRAMES_LIST")"
  if [[ -n "$FIRST_FRAME" && -f "$FIRST_FRAME" ]]; then
    DIMS="$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 "$FIRST_FRAME" || true)"
    if [[ "$DIMS" =~ ^([0-9]+)x([0-9]+)$ ]]; then
      TARGET_W=$(( (${BASH_REMATCH[1]} / 2) * 2 ))
      TARGET_H=$(( (${BASH_REMATCH[2]} / 2) * 2 ))
      if [[ "$TARGET_W" -gt 0 && "$TARGET_H" -gt 0 ]]; then
        VF_MP4="scale=${TARGET_W}:${TARGET_H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${TARGET_W}:${TARGET_H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p"
      fi
    fi
  fi
fi

ffmpeg -y -f concat -safe 0 -i "$FRAMES_LIST" \
  -vf "$VF_MP4" \
  -c:v libx264 -crf 16 -preset medium -r 30 -movflags +faststart \
  "$OUT_MP4"

echo "MP4 generated: $OUT_MP4"

if [[ -n "$OUT_GIF" ]]; then
  mkdir -p "$(dirname "$OUT_GIF")"
  ffmpeg -y -i "$OUT_MP4" \
    -vf "fps=15,scale='min(1440,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a" \
    "$OUT_GIF"
  echo "GIF generated: $OUT_GIF"
fi
