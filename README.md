<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/RNK123/deepseek-harness-linux?include_prereleases&label=release"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml"><img alt="Upstream sync" src="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml/badge.svg"></a>
  <a href="#platform-support"><img alt="Platform: CachyOS + AppImage (x86_64)" src="https://img.shields.io/badge/platform-CachyOS%20%2B%20AppImage%20(x86__64)-lightgrey.svg"></a>
</p>

<p align="center">
  <img src="docs/assets/app-screenshot.png" alt="DeepSeek Harness desktop running on CachyOS" width="90%">
</p>

# DeepSeek Harness for CachyOS

English | [中文](README.zh.md)

Community packaging of the official [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) desktop app for **CachyOS** (`x86_64`) and **AppImage** (`x86_64`). This is an independent downstream fork, not an official DeepSeek project.

It builds on top of upstream's `linux-x64` Electron support and publishes **x86_64 AppImage** releases with `SHA256SUMS.txt`, a CachyOS/Arch `PKGBUILD`, and AppImage auto-updates via GitHub Releases.

## Install

### CachyOS (`PKGBUILD`)

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux/packaging/arch
makepkg -si
```

Then run `deepseek-harness` or open **DeepSeek Harness** from your application menu.

### AppImage

Download the `.AppImage` from [Releases](https://github.com/RNK123/deepseek-harness-linux/releases):

```sh
chmod +x deepseek-harness-*.AppImage
./deepseek-harness-*.AppImage
```

Every release ships `SHA256SUMS.txt`. Verify downloads with `sha256sum -c SHA256SUMS.txt --ignore-missing`.

## Updates

- **AppImage:** checks for updates in-app via the generic feed (`stable-linux.yml`) attached to each GitHub Release.
- **CachyOS (`PKGBUILD`):** pull the updated `PKGBUILD` and re-run `makepkg -si`.

## Platform support

| Target | Artifact | Auto-update |
|---|---|---|
| CachyOS (`x86_64`) | `packaging/arch/PKGBUILD` | Rebuild with `makepkg -si` |
| AppImage (`x86_64`) | `deepseek-harness-*-linux-x86_64-unsigned.AppImage` | In-app (`stable-linux.yml`) |

**Requirements:** `x86_64` Linux (CachyOS / Arch) with glibc 2.28+ and ~450 MB of disk. The AppImage uses the static runtime (`appimage` toolset `1.0.3`), so `libfuse2` is not required; in containers without FUSE, pass `--appimage-extract-and-run`.

**Notes**

- Builds are unsigned; verify downloads against `SHA256SUMS.txt`.
- Native glibc LibreOfficeKit (`@deepseek-ai/libreoffice-kit-linux-x64-glibc`) and the bundled Node/pnpm/Python runtime are included.

## Build from source

Requirements: `x86_64` Linux, Node 24.22+ (or Node 26.13+), pnpm 11, git.

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run build
pnpm run package:desktop:linux:x64:local
```

Artifacts land in `apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/`.

## Syncing with upstream

`.github/workflows/sync-upstream.yml` checks `deepseek-ai/deepseek-harness` hourly for newer `dsh-v*` tags (using full semver ordering), rebases the minimal packaging commits onto the latest tag, runs `pnpm run typecheck` and `pnpm run test:linux`, updates `master` and `v<version>`, and triggers `.github/workflows/linux-desktop.yml` to build and publish the x86_64 AppImage and refresh `packaging/arch/PKGBUILD`.

See [docs/MAINTAINING.md](docs/MAINTAINING.md) for maintenance details and [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.

## License

MIT, matching upstream. DeepSeek Harness is a DeepSeek AI project; this repository is an independent community packaging fork.
