<p align="center">
  <img src="assets/logo.svg" alt="DeepSeek Harness Linux logo" width="112" height="112">
</p>

<h1 align="center">DeepSeek Harness for Linux</h1>

<p align="center">
  <a href="https://github.com/RNK123/deepseek-harness-linux/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/RNK123/deepseek-harness-linux?include_prereleases&label=release"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml"><img alt="Upstream sync" src="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

<p align="center">
  <img src="docs/assets/app-screenshot.png" alt="DeepSeek Harness running on CachyOS" width="85%">
</p>

Community `x86_64` Linux packaging of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) for **CachyOS / Arch Linux** (`.pkg.tar.zst`, pacman repo, `PKGBUILD`) and **AppImage**. Independent downstream fork, not affiliated with DeepSeek.

## Install

### CachyOS / Arch Linux

Install the latest `.pkg.tar.zst` (verifies SHA-256 and installs via `pacman -U`):

```sh
curl -fsSL https://raw.githubusercontent.com/RNK123/deepseek-harness-linux/master/packaging/arch/install.sh | bash
```

Pass `--repo` to also register the `[deepseek-harness]` pacman repository for automatic `pacman -Syu` updates, or `--pkgbuild` to build via `makepkg -si`.

### AppImage

Download the `.AppImage` from [Releases](https://github.com/RNK123/deepseek-harness-linux/releases) (static runtime, no `libfuse2` required; in-app updates enabled):

```sh
chmod +x deepseek-harness-*.AppImage
./deepseek-harness-*.AppImage
```

Verify any download with `sha256sum -c SHA256SUMS.txt --ignore-missing` (builds are unsigned). Requires `x86_64` Linux with glibc 2.28+.

## Build from source

Requires `x86_64` Linux, Node 24.22+, pnpm 11, and git:

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run build
pnpm run package:desktop:linux:x64:local
```

See [docs/MAINTAINING.md](docs/MAINTAINING.md) for upstream sync/maintenance details and [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.

## License

[MIT](LICENSE), matching upstream.
