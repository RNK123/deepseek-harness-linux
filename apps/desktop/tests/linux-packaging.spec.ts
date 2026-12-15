import { describe, expect, it } from 'vitest'
import { createElectronBuilderConfig } from '../scripts/electron-builder-config.mjs'
import {
  desktopElectronBuilderArguments,
  parseDesktopPackageInvocation,
  resolveDesktopPackageTarget,
} from '../scripts/package-target.ts'

describe('Linux community desktop packaging', () => {
  it('accepts linux x64 and arm64 targets on matching hosts and rejects mismatches', () => {
    expect(resolveDesktopPackageTarget('linux-x64', 'linux', 'x64')).toMatchObject({
      name: 'linux-x64', platform: 'linux', arch: 'x64', builderPlatform: '--linux', builderArch: '--x64',
    })
    expect(resolveDesktopPackageTarget('linux-arm64', 'linux', 'arm64')).toMatchObject({
      name: 'linux-arm64', platform: 'linux', arch: 'arm64', builderPlatform: '--linux', builderArch: '--arm64',
    })
    expect(() => resolveDesktopPackageTarget('linux-x64', 'darwin', 'x64')).toThrow(/Linux x64 build host/u)
    expect(() => resolveDesktopPackageTarget('linux-x64', 'linux', 'arm64')).toThrow(/Linux x64 build host/u)
    expect(() => resolveDesktopPackageTarget('linux-arm64', 'linux', 'x64')).toThrow(/Linux arm64 build host/u)
  })

  it('parses unsigned Linux arm64 invocations and emits matching electron-builder flags', () => {
    const invocation = parseDesktopPackageInvocation(['linux-arm64', '--unsigned'], 'linux', 'arm64')
    expect(invocation.target.name).toBe('linux-arm64')
    expect(invocation.unsigned).toBe(true)
    expect(desktopElectronBuilderArguments(invocation.target, false)).toEqual(expect.arrayContaining([
      '--linux', '--arm64', '--publish', 'never',
    ]))
  })

  it('configures multi-format Linux targets and the generic GitHub Releases update feed', () => {
    const feedUrl = 'https://github.com/RNK123/deepseek-harness-linux/releases/latest/download'
    const config = createElectronBuilderConfig({
      DSH_DESKTOP_APP_ID: 'com.deepseek.harness',
      DSH_DESKTOP_UNSIGNED: '1',
      DSH_DESKTOP_LINUX_TARGETS: 'AppImage,deb,tar.gz,rpm',
      DSH_DESKTOP_LINUX_FEED_URL: feedUrl,
    }, 'linux', 'arm64')
    expect(config).toMatchObject({
      toolsets: { appimage: '1.0.3' },
      linux: {
        executableName: 'deepseek-harness',
        target: ['AppImage', 'deb', 'tar.gz', 'rpm'],
      },
      rpm: { packageName: 'deepseek-harness' },
      publish: [{ provider: 'generic', url: feedUrl, channel: 'stable' }],
    })
    expect(config.asarUnpack).toContain('**/@deepseek-ai/node-addon-system-linux-arm64/bin/landlock-run')
    expect(config.directories.output).toContain('linux-arm64')
  })

  it('rejects unsupported Linux package formats', () => {
    expect(() => createElectronBuilderConfig({
      DSH_DESKTOP_APP_ID: 'com.deepseek.harness',
      DSH_DESKTOP_UNSIGNED: '1',
      DSH_DESKTOP_LINUX_TARGETS: 'AppImage,snap',
    }, 'linux', 'x64')).toThrow(/unsupported Linux target format/u)
  })
})
