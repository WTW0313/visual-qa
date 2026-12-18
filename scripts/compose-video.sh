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

ffmpeg -y -f concat -safe 0 -i "$FRAMES_LIST" \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p" \
  -c:v libx264 -r 30 -movflags +faststart \
  "$OUT_MP4"

echo "MP4 generated: $OUT_MP4"

if [[ -n "$OUT_GIF" ]]; then
  mkdir -p "$(dirname "$OUT_GIF")"
  ffmpeg -y -i "$OUT_MP4" \
    -vf "fps=10,scale=1080:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" \
    "$OUT_GIF"
  echo "GIF generated: $OUT_GIF"
fi
