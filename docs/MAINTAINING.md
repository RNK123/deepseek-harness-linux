# Maintaining this fork

This repository is a downstream CachyOS and AppImage (`x86_64`) packaging fork of
[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness).

## Upstream sync

`.github/workflows/sync-upstream.yml` runs hourly and can also be triggered via
`workflow_dispatch`. It:

1. Queries `deepseek-ai/deepseek-harness` for `dsh-v*` tags and selects the
   newest release using full semver comparison (so stable `0.3.0` sorts after
   `0.3.0-rc.2`).
2. Compares it with `apps/desktop/package.json`.
3. Runs `scripts/sync-upstream.mjs`, which performs a single 3-way merge
   (`git merge --no-ff --no-commit`) onto the new upstream tag instead of
   replaying historical fork commits via rebase:
   - Automatically removes pruned upstream paths (`.github/workflows/*` other
     than `linux-desktop.yml` and `sync-upstream.yml`, `.github/dependabot.yml`,
     `.github/issue-management/*`, `.github/preview-sizing/*`,
     `.github/review-ownership/*`, `.github/stale-pull-requests/*`,
     `.gitlab-ci.yml`, `README.zh.md`, `CONTRIBUTING.zh.md`, and their
     `*.i18n.yaml` sidecars), including newly added upstream workflows.
   - Reconstructs `package.json`, `apps/desktop/package.json`,
     `scripts/translation-pairing.manifest.json`, and `tsconfig.host.json`
     deterministically from upstream plus the fork overlays via
     `scripts/sync-fork-manifests.mjs`.
   - Keeps fork-owned branding, documentation, icons, and Arch packaging files
     from the fork on conflict.
   - Stops loudly (never overwrites with `-X ours` or `-X theirs`) if upstream
     and fork source/test files have genuine same-line edits, writing the exact
     conflicting files and copy-paste resolution commands to the job summary.
4. Verifies the merged tree with `pnpm install --frozen-lockfile`,
   `pnpm run typecheck`, `pnpm run verify-cordis-config`, `pnpm run test:linux`,
   and the fork regression tests.
5. Pushes `master` (fast-forward, no force-push), moves `v<version>` to the new
   `HEAD`, cleans up any consumed `sync/resolved-<tag>` branch, disables any
   stray active upstream workflows, and starts `.github/workflows/linux-desktop.yml`.

### Resolving a blocked sync

When upstream edits the exact same line as a fork source patch (or a new
upstream test breaks against fork behavior), the workflow stops and lists only
the remaining source files in the GitHub Actions job summary:

1. Run the same sync script locally (it fetches the tag and auto-resolves all
   pruned files, manifests, and branding paths):
   ```sh
   node scripts/sync-upstream.mjs --fetch --target <tag>
   ```
2. Resolve only the listed source conflicts, stage them, and commit:
   ```sh
   git add <resolved-files>
   git commit -m "Merge upstream release <tag> into the Linux fork"
   ```
3. Verify `pnpm run typecheck`, `pnpm run verify-cordis-config`, and
   `pnpm run test:linux`.
4. Push to `sync/resolved-<tag>` and re-run `sync-upstream.yml` (which verifies
   and pushes `master`, then deletes `sync/resolved-<tag>`), or push `master`
   directly.

### Repository secrets and settings

- **`SYNC_TOKEN` (recommended):** Fine-grained PAT scoped to this repository
  with `Contents: Read and write` and `Workflows: Read and write`. Needed when
  an upstream release modifies files under `.github/workflows/`.
- **Issues (optional):** Enable GitHub Issues if you want `sync-upstream.yml`
  to open an `upstream-sync` issue automatically when a sync fails.
- **Immutable releases:** Keep disabled if you want re-running a tag release to
  replace an existing release cleanly.

## Release pipeline

`.github/workflows/linux-desktop.yml` triggers on `v*` tags and `workflow_dispatch`:

1. Builds `linux-x64` AppImage on `ubuntu-24.04` with
   `DSH_DESKTOP_LINUX_FEED_URL=https://github.com/<repo>/releases/latest/download`.
2. Runs `pnpm run test:linux` and boots the built AppImage under `xvfb-run`
   until `dsh web: http` is logged.
3. Builds `deepseek-harness-bin-<pkgver>-1-x86_64.pkg.tar.zst` and the pacman
   repository database (`deepseek-harness.db`, `deepseek-harness.files`) inside
   an `archlinux:base-devel` container via `scripts/build-arch-package.sh`.
4. Publishes a `v<version>` GitHub Release containing the `x86_64` AppImage,
   `.pkg.tar.zst`, `deepseek-harness.db`, `deepseek-harness.files`,
   `stable-linux.yml`, and `SHA256SUMS.txt`.
5. Refreshes `packaging/arch/PKGBUILD` version and SHA-256 hash on `master`
   when the released commit matches `origin/master`.
