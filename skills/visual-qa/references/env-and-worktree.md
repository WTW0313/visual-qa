# Environment Setup and Isolated Worktrees

## External PR safety check

Before installing dependencies or starting an external or untrusted PR locally, inspect `gh pr diff <pr> --name-only`. If any of the following change, list the paths, explain the execution risks, and wait for explicit approval before proceeding with local execution.

- Dependencies and lockfiles including `package.json`, `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `bun.lock*`, and `*.npmrc`
- Build and server configuration including `vite.config.*`, `next.config.*`, `webpack.config.*`, `postcss.config.*`, `dev-proxy*`, and `tsconfig.*`
- Scripts, environment, and CI files including `scripts/**`, `bin/**`, `.env*`, `.husky/**`, `.github/workflows/**`, `Makefile`, and `Dockerfile*`

## Running the app

Prefer a reachable app or PR preview running the target build. Otherwise use the project's documented startup commands, package manager, and proxy configuration. In a monorepo, check the relevant app's scripts and the workspace lockfile.

When the flow needs a backend, prefer the full local stack. If the API changed, verify the backend matches the PR. For frontend-only changes, an existing dev or staging proxy can supply the backend. If none is available, ask for a suitable test URL and proxy settings. Never fabricate a demo route to bypass a missing backend.

## Isolated worktrees

Keep local PR and comparison builds under `/tmp/vqa-worktrees/`. A detached worktree leaves the user's branch untouched.

```bash
git fetch origin pull/<PR_NUM>/head
git worktree add --detach /tmp/vqa-worktrees/pr-<PR_NUM> FETCH_HEAD
```

For local comparisons, use separate worktrees and ports for `base` and `head`.

Only pass the env/config needed for testing. Keep production credentials and unrelated secrets out of worktrees. Follow the project's install instructions for missing dependencies.

Confirm the app is reachable and record each temporary server's PID, URL, and worktree path for handoff. When cleanup is requested, stop the server before removing its worktree.

```bash
kill <PID>
git worktree remove /tmp/vqa-worktrees/pr-<PR_NUM>
```
