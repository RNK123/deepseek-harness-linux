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
3. Finds the current base tag via `git describe --tags --abbrev=0 --match 'dsh-v*' master`
   and rebases all fork commits on top of the new upstream tag.
4. Verifies the rebased tree with `pnpm install --frozen-lockfile`,
   `pnpm run typecheck`, and `pnpm run test:linux`.
5. Force-pushes `master`, moves `v<version>` to the new `HEAD`, and starts
   `.github/workflows/linux-desktop.yml`.

### Resolving a blocked sync

If an upstream change conflicts with the fork commits:

1. Fetch upstream tags and rebase the fork commits locally onto the new tag
   `<tag>` (e.g. `dsh-v0.3.0`).
2. Verify `pnpm run typecheck` and `pnpm run test:linux`.
3. Push the resolved branch to `sync/resolved-<tag>` and re-run `sync-upstream.yml`
   (or force-push `master` directly).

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
