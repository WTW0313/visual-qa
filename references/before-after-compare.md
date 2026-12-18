# Before / After Dual-Instance Comparison Guide (Mode C / Phase 5)

Verify visual and behavioral changes side-by-side without relying on visual memory.

---

## 1. Prepare Both Instances

- **`base` instance**: Run on `BASE_URL` (e.g., `http://localhost:3101`) from an isolated worktree (see [env-and-worktree.md](./env-and-worktree.md)) or an existing baseline URL.
- **`head` instance**: Run on `HEAD_URL` (e.g., `http://localhost:3102`) from the target PR/branch worktree or new URL.

---

## 2. Synchronized Dual-Tab Replay in One `TaskSpace`

1. Within a single `TaskSpace`, open `BASE_URL` in `p1` and call `await task.newPage()` to open `HEAD_URL` in `p2` (keep total open tabs ≤ 5).
2. Lock identical viewport size, theme, and locale on both tabs.
3. Replay the exact same interaction steps on `p1` and `p2`, saving paired screenshots:
   - `/tmp/vqa-runs/<run-id>/compare/step-NN-base.png`
   - `/tmp/vqa-runs/<run-id>/compare/step-NN-head.png`
4. Collect Console / Network telemetry separately for `base` and `head` to distinguish **newly introduced regressions** from **pre-existing `base` issues**.

---

## 3. Stitch Side-by-Side Comparison Images

When `ffmpeg` / `ffprobe` are installed, run [stitch-compare.sh](../scripts/stitch-compare.sh) to stitch paired screenshots side-by-side (automatically pads height differences so `hstack` never fails):

```bash
./scripts/stitch-compare.sh \
  /tmp/vqa-runs/<run-id>/compare/step-01-base.png \
  /tmp/vqa-runs/<run-id>/compare/step-01-head.png \
  /tmp/vqa-runs/<run-id>/compare/step-01-side-by-side.png
```

<details>
<summary>Equivalent raw ffmpeg command (when heights match)</summary>

```bash
ffmpeg -y -i /tmp/vqa-runs/<run-id>/compare/step-01-base.png \
  -i /tmp/vqa-runs/<run-id>/compare/step-01-head.png \
  -filter_complex "[0:v]pad=iw+8:ih:0:0:color=0x333333[left];[left][1:v]hstack=inputs=2" \
  /tmp/vqa-runs/<run-id>/compare/step-01-side-by-side.png
```

</details>

---

## 4. Visual Review & Handoff

- Inspect every `side-by-side.png` (or individual `base` / `head` frames if `ffmpeg` is unavailable) with an image-reading tool to confirm:
  1. Intended visual/functional changes took effect accurately.
  2. Unrelated regions show no unintended shift, wrapping, color change, or regression.
- Keep both tabs open for Warm Handoff: `await task.finish({ keep: ["p1", "p2"] });`.
