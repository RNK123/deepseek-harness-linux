<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/RNK123/deepseek-harness-linux?include_prereleases&label=release"></a>
  <a href="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml"><img alt="Upstream sync" src="https://github.com/RNK123/deepseek-harness-linux/actions/workflows/sync-upstream.yml/badge.svg"></a>
  <a href="#平台支持"><img alt="Platform: CachyOS + AppImage (x86_64)" src="https://img.shields.io/badge/platform-CachyOS%20%2B%20AppImage%20(x86__64)-lightgrey.svg"></a>
</p>

<p align="center">
  <img src="docs/assets/app-screenshot.png" alt="DeepSeek Harness desktop running on CachyOS" width="90%">
</p>

# DeepSeek Harness for CachyOS

[English](README.md) | 中文

官方 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 桌面应用的 **CachyOS**（`x86_64`）与 **AppImage**（`x86_64`）社区打包仓库。这是一个独立的下游打包分支，并非 DeepSeek 官方项目。

本仓库在上游 `linux-x64` Electron 支持的基础上，发布 **x86_64 AppImage**、`SHA256SUMS.txt`、CachyOS/Arch `PKGBUILD` 以及基于 GitHub Releases 的 AppImage 自动更新。

## 安装

### CachyOS（`PKGBUILD`）

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux/packaging/arch
makepkg -si
```

安装后可直接运行 `deepseek-harness`，或从应用菜单启动 **DeepSeek Harness**。

### AppImage

从 [Releases](https://github.com/RNK123/deepseek-harness-linux/releases) 下载 `.AppImage`：

```sh
chmod +x deepseek-harness-*.AppImage
./deepseek-harness-*.AppImage
```

每个版本均附带 `SHA256SUMS.txt`，可使用 `sha256sum -c SHA256SUMS.txt --ignore-missing` 校验。

## 更新

- **AppImage：** 通过 GitHub Release 附带的 `stable-linux.yml` 在应用内自动检查更新。
- **CachyOS（`PKGBUILD`）：** 拉取更新后的 `PKGBUILD` 并重新运行 `makepkg -si`。

## 平台支持

| 目标 | 产物 | 自动更新 |
|---|---|---|
| CachyOS（`x86_64`） | `packaging/arch/PKGBUILD` | 使用 `makepkg -si` 重新安装 |
| AppImage（`x86_64`） | `deepseek-harness-*-linux-x86_64-unsigned.AppImage` | 应用内自动更新（`stable-linux.yml`） |

**环境要求：** glibc 2.28+ 的 `x86_64` Linux（CachyOS / Arch）及约 450 MB 磁盘空间。AppImage 使用静态运行时（`appimage` 工具集 `1.0.3`），无需安装 `libfuse2`；在无 FUSE 的容器环境中可使用 `--appimage-extract-and-run` 运行。

## 从源码构建

环境要求：`x86_64` Linux、Node 24.22+（或 26.13+）、pnpm 11、git。

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run build
pnpm run package:desktop:linux:x64:local
```

产物输出至 `apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/`。

## 同步上游与维护

`.github/workflows/sync-upstream.yml` 每小时检查 `deepseek-ai/deepseek-harness` 的最新 `dsh-v*` 标签，自动将打包提交变基到最新版本、执行 `pnpm run typecheck` 和 `pnpm run test:linux`，并触发 `.github/workflows/linux-desktop.yml` 发布 x86_64 AppImage 并刷新 `packaging/arch/PKGBUILD`。详情见 [docs/MAINTAINING.md](docs/MAINTAINING.md) 和 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可证

MIT，与上游保持一致。
