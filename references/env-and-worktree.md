# Environment Detection & Isolated Worktree Guide (Phase 1.2)

Always verify changes inside the **real running application** (real routes, layout, auth, and user flows). **Never** fabricate a throwaway page, temporary route, or mocked single-component harness just to avoid booting the app or configuring a backend.

---

## 1. Full-App & Backend Resolution Order

Resolve the runnable environment strictly in this order:

1. **Reuse an already running full application**:
   - Check for a user-supplied live URL, an already running local dev server, or a PR preview deployment URL.
   - Open it in `ego-browser` first to confirm reachability; skip starting a server if live and serving the target revision.
2. **Boot the full local stack when the project supports it**:
   - Check repository docs (`AGENTS.md`, `README.md`, `docker-compose*`, root `package.json`) to see whether the repo can start a complete working app locally (frontend + local backend or built-in dev API).
   - If the PR modifies both frontend and backend (or requires a new backend API), prefer booting the full local stack (or ask the user where the matching PR backend is hosted).
3. **Frontend-only changes without a local backend → proxy to a test/staging backend**:
   - First check whether the primary workspace already has a safe `.env.local` or dev-proxy configuration (`dev:proxy`, Vite/Next rewrites, API prefix env vars) pointing to a dev/staging backend.
   - Verify `.env.local` contains **no sensitive production write credentials** before copying or symlinking it into an isolated worktree.
   - **If no backend URL is configured or reachable, pause and ask the user whether they can provide a test/staging backend URL** (plus any required proxy/env setup) so you can run the full frontend app against it.
4. **Explicit-only isolated component fallback**:
   - Only fall back to Storybook or an isolated component preview if the user **explicitly approves** it (e.g., no test backend is available and the user opts into isolated UI preview). Clearly note this scope limitation in the QA report.

---

## 2. Generic Frontend Startup Detection

Never hardcode repository-specific commands. Probe the target frontend directory (repo root or monorepo paths such as `web/`, `frontend/`, `apps/*`) in this order:

1. **Follow repo documentation first**: If `AGENTS.md` or `README.md` specifies exact startup commands, proxy scripts, or resource limits (e.g., `NODE_OPTIONS`), follow those conventions.
2. **Inspect `package.json` and lockfiles**:
   - **Package manager**: `pnpm-lock.yaml` → `pnpm`, `bun.lock*` → `bun`, `yarn.lock` → `yarn`, `package-lock.json` → `npm`.
   - **Dev & proxy scripts**: Prefer standard dev server scripts (`dev`, `start:dev`, `dev:web`). If a local proxy script (`dev:proxy`, `proxy`) also exists and `.env.local` / user config points to a remote test backend, start the proxy alongside the frontend dev server so auth cookies and API calls work through the same origin.

---

## 3. Isolated `git worktree` (Mode B & Mode C)

Never run `git stash` or force-checkout branches in the user's primary working tree. Create isolated checkouts under `/tmp/vqa-worktrees/`:

```bash
# Create an isolated worktree for a GitHub PR without touching the main workspace
git fetch origin pull/<PR_NUM>/head:vqa-pr-<PR_NUM>
git worktree add /tmp/vqa-worktrees/pr-<PR_NUM> vqa-pr-<PR_NUM>
```

For Mode C (`base` vs. `head`), create a second isolated worktree for `base` as well (e.g., `/tmp/vqa-worktrees/base-<PR_NUM>`).

### Env Files & Dependency Reuse

- **Local env files**: Reuse the primary workspace's `.env.local` (after verifying it has no sensitive production write credentials) or configure it with the test backend URL supplied by the user.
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
