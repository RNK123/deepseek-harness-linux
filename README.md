<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/RNK123/deepseek-harness-linux?include_prereleases&label=release"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml"><img alt="Upstream sync" src="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml/badge.svg"></a>
  <a href="#platform-support"><img alt="Platform: Linux x64 + arm64" src="https://img.shields.io/badge/platform-linux%20x64%20%2B%20arm64-lightgrey.svg"></a>
</p>

<p align="center">
  <img src="docs/assets/app-screenshot.png" alt="DeepSeek Harness desktop running on Linux" width="90%">
</p>

# DeepSeek Harness for Linux

English | [中文](README.zh.md)

Community Linux packaging for the official [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) desktop app. This is an independent downstream fork, not an official DeepSeek project.

It builds on top of upstream's `linux-x64` Electron support and publishes unified **x64 and arm64** releases in **AppImage**, **`.deb`**, **`.rpm`**, and **`.tar.gz`** formats, plus an Arch `PKGBUILD`, `SHA256SUMS.txt`, a one-command installer, and AppImage auto-updates via GitHub Releases.

## Install

One command (installs to `~/.local`):

```sh
curl -fsSL https://github.com/RNK123/deepseek-harness-linux/releases/latest/download/install-linux.sh | bash
```

Then run `deepseek-harness` or open **DeepSeek Harness** from your application menu.

Manual options, from [Releases](https://github.com/RNK123/deepseek-harness-linux/releases):

| Format | Install |
|---|---|
| AppImage | `chmod +x deepseek-harness-*.AppImage && ./deepseek-harness-*.AppImage` |
| Debian / Ubuntu | `sudo apt install ./deepseek-harness-*.deb` |
| Fedora / RHEL | `sudo dnf install ./deepseek-harness-*.rpm` |
| Arch Linux | `cd packaging/arch && makepkg -si` |
| Portable | `tar -xzf deepseek-harness-*.tar.gz && ./deepseek-harness-*/deepseek-harness` |

Every release ships `SHA256SUMS.txt`. Verify downloads with `sha256sum -c SHA256SUMS.txt --ignore-missing`.

## Updates

AppImages (x64 and arm64) use the generic feed (`stable-linux.yml` / `stable-linux-arm64.yml`) attached to each GitHub Release to check for updates in-app.

From a terminal, `dsh-update` performs the same download, SHA-256 verification, and install flow:

```sh
dsh-update --check   # report whether a newer release exists
dsh-update           # download, verify SHA256SUMS and replace the installed AppImage
dsh-update --force   # reinstall the current release
```

`.deb`, `.rpm`, and `.tar.gz` users update by installing the newer release package.

## Platform support

| Platform | Artifacts | Auto-update |
|---|---|---|
| Linux x64 | AppImage, `.deb`, `.rpm`, `.tar.gz`, Arch `PKGBUILD` | AppImage (`stable-linux.yml`) |
| Linux arm64 | AppImage, `.deb`, `.rpm`, `.tar.gz`, Arch `PKGBUILD` | AppImage (`stable-linux-arm64.yml`) |

**Requirements:** x64 or arm64 Linux with glibc 2.28+ and ~450 MB of disk. The AppImage uses the static runtime (`appimage` toolset `1.0.3`), so `libfuse2` is not required; in containers without FUSE, pass `--appimage-extract-and-run`.

**Notes**

- Builds are unsigned; verify downloads against `SHA256SUMS.txt`.
- Native glibc LibreOfficeKit (`@deepseek-ai/libreoffice-kit-linux-{x64,arm64}-glibc`) and the bundled Node/pnpm/Python runtime are included.
- The in-app updater only moves forward. To downgrade, install an older tag manually (`install-linux.sh --version v<version>`).

## Build from source

Requirements: Linux (x64 or arm64), Node 24.22+ (or Node 26.13+), pnpm 11, git (`rpm` package if building `.rpm`).

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run build
DSH_DESKTOP_LINUX_TARGETS=AppImage,deb,tar.gz,rpm pnpm run package:desktop:linux:x64:local
```

For arm64 on an arm64 Linux host, replace `x64` with `arm64`. Without `DSH_DESKTOP_LINUX_TARGETS`, local builds produce an AppImage only. Artifacts land in `apps/desktop/.desktop-build/targets/linux-<arch>/unsigned-artifacts/`.

## Syncing with upstream

`.github/workflows/sync-upstream.yml` checks `deepseek-ai/deepseek-harness` hourly for newer `dsh-v*` tags (using full semver ordering), rebases the minimal Linux packaging commits onto the latest tag, runs `pnpm run typecheck` and `pnpm run test:linux`, updates `master` and `v<version>`, and triggers `.github/workflows/linux-desktop.yml` to build and publish x64 + arm64 artifacts.

See [docs/MAINTAINING.md](docs/MAINTAINING.md) for maintenance details and [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.

## License

MIT, matching upstream. DeepSeek Harness is a DeepSeek AI project; this repository is an independent community packaging fork.
