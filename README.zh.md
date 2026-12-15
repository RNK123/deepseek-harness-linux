<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/RNK123/deepseek-harness-linux?include_prereleases&label=release"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml"><img alt="Upstream sync" src="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml/badge.svg"></a>
  <a href="#平台支持"><img alt="Platform: Linux x64 + arm64" src="https://img.shields.io/badge/platform-linux%20x64%20%2B%20arm64-lightgrey.svg"></a>
</p>

<p align="center">
  <img src="docs/assets/app-screenshot.png" alt="DeepSeek Harness desktop running on Linux" width="90%">
</p>

# DeepSeek Harness for Linux

[English](README.md) | 中文

官方 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 桌面应用的社区 Linux 打包仓库。这是一个独立的下游打包分支，并非 DeepSeek 官方项目。

本仓库在上游 `linux-x64` Electron 支持的基础上，统一构建并发布 **x64 与 arm64** 的 **AppImage**、**`.deb`**、**`.rpm`** 和 **`.tar.gz`** 安装包，同时提供 Arch `PKGBUILD`、`SHA256SUMS.txt`、一键安装脚本以及基于 GitHub Releases 的 AppImage 自动更新。

## 安装

一键安装（安装至 `~/.local`）：

```sh
curl -fsSL https://github.com/RNK123/deepseek-harness-linux/releases/latest/download/install-linux.sh | bash
```

安装后可直接运行 `deepseek-harness`，或从应用菜单启动 **DeepSeek Harness**。

也可从 [Releases](https://github.com/RNK123/deepseek-harness-linux/releases) 手动下载安装：

| 格式 | 安装方式 |
|---|---|
| AppImage | `chmod +x deepseek-harness-*.AppImage && ./deepseek-harness-*.AppImage` |
| Debian / Ubuntu | `sudo apt install ./deepseek-harness-*.deb` |
| Fedora / RHEL | `sudo dnf install ./deepseek-harness-*.rpm` |
| Arch Linux | `cd packaging/arch && makepkg -si` |
| 便携压缩包 | `tar -xzf deepseek-harness-*.tar.gz && ./deepseek-harness-*/deepseek-harness` |

每个版本均附带 `SHA256SUMS.txt`，可使用 `sha256sum -c SHA256SUMS.txt --ignore-missing` 校验。

## 更新

x64 和 arm64 的 AppImage 均通过 GitHub Release 附带的更新元数据（`stable-linux.yml` / `stable-linux-arm64.yml`）在应用内自动检查更新。

也可在终端使用 `dsh-update` 执行下载、校验与替换：

```sh
dsh-update --check   # 检查是否有新版本
dsh-update           # 下载、校验 SHA256SUMS 并更新已安装的 AppImage
dsh-update --force   # 强制重新安装当前版本
```

`.deb`、`.rpm` 和 `.tar.gz` 用户请直接安装新版本包进行更新。

## 平台支持

| 平台 | 构建产物 | 自动更新 |
|---|---|---|
| Linux x64 | AppImage、`.deb`、`.rpm`、`.tar.gz`、Arch `PKGBUILD` | AppImage（`stable-linux.yml`） |
| Linux arm64 | AppImage、`.deb`、`.rpm`、`.tar.gz`、Arch `PKGBUILD` | AppImage（`stable-linux-arm64.yml`） |

**环境要求：** glibc 2.28+ 的 x64 或 arm64 Linux 系统及约 450 MB 磁盘空间。AppImage 使用静态运行时（`appimage` 工具集 `1.0.3`），无需安装 `libfuse2`；在无 FUSE 的容器环境中可使用 `--appimage-extract-and-run` 运行。

## 从源码构建

环境要求：Linux（x64 或 arm64）、Node 24.22+（或 26.13+）、pnpm 11、git（构建 `.rpm` 需安装 `rpm`）。

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run build
DSH_DESKTOP_LINUX_TARGETS=AppImage,deb,tar.gz,rpm pnpm run package:desktop:linux:x64:local
```

在 arm64 Linux 主机上将 `x64` 替换为 `arm64`。产物输出至 `apps/desktop/.desktop-build/targets/linux-<arch>/unsigned-artifacts/`。

## 同步上游与维护

`.github/workflows/sync-upstream.yml` 每小时检查 `deepseek-ai/deepseek-harness` 的最新 `dsh-v*` 标签，自动将 Linux 打包提交变基到最新版本、执行 `pnpm run typecheck` 和 `pnpm run test:linux`，并触发 `.github/workflows/linux-desktop.yml` 发布 x64 与 arm64 产物。详情见 [docs/MAINTAINING.md](docs/MAINTAINING.md) 和 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可证

MIT，与上游保持一致。
