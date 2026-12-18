# Environment Detection & Isolated Worktree Guide (Phase 1.2)

Prefer reusing an already running server. Only start a dev server automatically when the target version is not running or requires isolated verification (Mode B / Mode C).

---

## 1. Generic Frontend Startup Detection

Never hardcode repository-specific commands. Probe the target frontend directory (repo root or monorepo paths such as `web/`, `frontend/`, `apps/*`) in this order:

1. **Check for a user-supplied live URL** (e.g., `http://localhost:3000`):
   - Open it in `ego-browser` first to confirm reachability; skip starting a server if live.
2. **Inspect `package.json` and lockfiles**:
   - **Package manager**: `pnpm-lock.yaml` → `pnpm`, `bun.lock*` → `bun`, `yarn.lock` → `yarn`, `package-lock.json` → `npm`.
   - **Dev script**: Prefer standard dev server scripts (`dev`, `start:dev`, `dev:web`). If a local proxy script (`dev:proxy`, `proxy`) also exists and `.env.local` configures a proxy target, start the proxy alongside it as needed.
   - **Follow repo documentation**: If `AGENTS.md` or `README.md` specifies startup commands or resource limits (e.g., `NODE_OPTIONS`), follow those conventions first.

---

## 2. Isolated `git worktree` (Mode B & Mode C)

Never run `git stash` or force-checkout branches in the user's primary working tree. Create isolated checkouts under `/tmp/vqa-worktrees/`:

```bash
# Create an isolated worktree for a GitHub PR without touching the main workspace
git fetch origin pull/<PR_NUM>/head:vqa-pr-<PR_NUM>
git worktree add /tmp/vqa-worktrees/pr-<PR_NUM> vqa-pr-<PR_NUM>
```

For Mode C (`base` vs. `head`), create a second isolated worktree for `base` as well (e.g., `/tmp/vqa-worktrees/base-<PR_NUM>`).

### Env Files & Dependency Reuse

- **Local env files**: If the primary workspace has `.env.local` pointing to a dev/staging backend needed by the worktree, verify it contains **no sensitive production write credentials** before copying or symlinking it into the worktree's frontend directory.
- **Dependency installation**: Install dependencies only if `node_modules` is missing in the worktree. When the lockfile matches the main repo, prefer offline cache flags (e.g., `pnpm install --prefer-offline`) to speed up installation.

### Port Allocation & Readiness

- Pick a free port (e.g., `3101` / `3102` if `3000` is occupied) and launch the dev server as a background process.
- Poll the HTTP endpoint until ready before starting `ego-browser` checks.
- **Track cleanup metadata**: Record each spawned process `PID`, port, and worktree path for the final report and teardown:
  ```bash
  # Standard cleanup after user verification
  kill <PID>
  git worktree remove /tmp/vqa-worktrees/pr-<PR_NUM>
  ```
