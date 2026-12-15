# 参与贡献

[English](CONTRIBUTING.md) | 中文

本仓库为官方 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 桌面应用提供 Linux（x64 与 arm64，AppImage / `.deb` / `.rpm` / `.tar.gz` / Arch `PKGBUILD`）社区打包。

与 Agent、运行时、插件或 Web UI 相关的上游问题请提交至 [deepseek-ai/deepseek-harness 讨论区](https://github.com/deepseek-ai/deepseek-harness/discussions)；本仓库仅维护 Linux 打包层。

## 本地开发与验证

```sh
git clone https://github.com/RNK123/deepseek-harness-linux
cd deepseek-harness-linux
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run test:linux
```

本地构建 Linux 产物（如需同时打包全部格式，请设置 `DSH_DESKTOP_LINUX_TARGETS=AppImage,deb,tar.gz,rpm`）：

```sh
pnpm run build
pnpm run package:desktop:linux:x64:local
```

产物位于 `apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/`。

## 许可协议

向本仓库提交贡献即表示同意按 [LICENSE](LICENSE) 中的 MIT 许可证发布。
