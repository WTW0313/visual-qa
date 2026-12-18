#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  stitch-compare.sh <base.png> <head.png> <output.png> [--gap <pixels>]

Arguments:
  <base.png>       Left image (before / base)
  <head.png>       Right image (after / head)
  <output.png>     Output side-by-side comparison PNG
  --gap <pixels>   Divider width in pixels between images (default: 8)
EOF
}

if [[ $# -lt 3 ]]; then
  usage >&2
  exit 1
fi

BASE_IMG="$1"
HEAD_IMG="$2"
OUT_IMG="$3"
shift 3

GAP=8
while [[ $# -gt 0 ]]; do
  case "$1" in
    --gap)
      if [[ $# -lt 2 ]]; then
        echo "Error: --gap requires a pixel value" >&2
        exit 1
      fi
      GAP="$2"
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

if ! [[ "$GAP" =~ ^[0-9]+$ ]]; then
  echo "Error: --gap must be a non-negative integer, got: $GAP" >&2
  exit 1
fi

for bin in ffmpeg ffprobe; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "Error: $bin not found in PATH" >&2
    exit 1
  fi
done

for img in "$BASE_IMG" "$HEAD_IMG"; do
  if [[ ! -f "$img" ]]; then
    echo "Error: Image not found: $img" >&2
    exit 1
  fi
done

H_BASE="$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$BASE_IMG")"
H_HEAD="$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$HEAD_IMG")"
MAX_H="$H_BASE"
if [[ "$H_HEAD" -gt "$MAX_H" ]]; then
  MAX_H="$H_HEAD"
fi

mkdir -p "$(dirname "$OUT_IMG")"

ffmpeg -y -i "$BASE_IMG" -i "$HEAD_IMG" \
  -filter_complex "[0:v]pad=iw+${GAP}:${MAX_H}:0:0:color=0x333333[left];[1:v]pad=iw:${MAX_H}:0:0:color=0x333333[right];[left][right]hstack=inputs=2" \
  -frames:v 1 -update 1 \
  "$OUT_IMG"

echo "Side-by-side comparison generated: $OUT_IMG"
