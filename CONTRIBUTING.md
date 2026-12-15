# Contributing

English | [中文](CONTRIBUTING.zh.md)

This repository packages the official [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) desktop app for Linux (x64 and arm64, AppImage / `.deb` / `.rpm` / `.tar.gz` / Arch `PKGBUILD`).

Upstream agent, runtime, plugin, and web UI issues belong in [deepseek-ai/deepseek-harness discussions](https://github.com/deepseek-ai/deepseek-harness/discussions); this repository only maintains the Linux packaging layer.

## Local development

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run test:linux
```

To build local Linux artifacts (set `DSH_DESKTOP_LINUX_TARGETS=AppImage,deb,tar.gz,rpm` for all formats):

```sh
pnpm run build
pnpm run package:desktop:linux:x64:local
```

Artifacts land in `apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/`.

## Pull requests

Keep changes minimal and confined to the Linux packaging surface (`apps/desktop/scripts/`, `packaging/`, `scripts/install-linux.sh`, `scripts/refresh-arch-hashes.py`, `.github/workflows/linux-desktop.yml`, `.github/workflows/sync-upstream.yml`, and docs) so automated upstream rebases stay clean.

## License

Contributions are licensed under the MIT License in [LICENSE](LICENSE).
