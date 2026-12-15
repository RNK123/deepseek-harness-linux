import { describe, expect, it } from 'vitest'
import { createElectronBuilderConfig } from '../scripts/electron-builder-config.mjs'
import {
  desktopElectronBuilderArguments,
  parseDesktopPackageInvocation,
  resolveDesktopPackageTarget,
} from '../scripts/package-target.ts'

describe('Linux desktop packaging (CachyOS / AppImage x86_64)', () => {
  it('accepts linux-x64 on a matching host and rejects host mismatches', () => {
    expect(resolveDesktopPackageTarget('linux-x64', 'linux', 'x64')).toMatchObject({
      name: 'linux-x64', platform: 'linux', arch: 'x64', builderPlatform: '--linux', builderArch: '--x64',
    })
    expect(() => resolveDesktopPackageTarget('linux-x64', 'darwin', 'x64')).toThrow(/Linux x64 build host/u)
    expect(() => resolveDesktopPackageTarget('linux-x64', 'linux', 'arm64')).toThrow(/Linux x64 build host/u)
  })

  it('parses unsigned linux-x64 invocations and emits matching electron-builder flags', () => {
    const invocation = parseDesktopPackageInvocation(['linux-x64', '--unsigned'], 'linux', 'x64')
    expect(invocation.target.name).toBe('linux-x64')
    expect(invocation.unsigned).toBe(true)
    expect(desktopElectronBuilderArguments(invocation.target, false)).toEqual(expect.arrayContaining([
      '--linux', '--x64', '--publish', 'never',
    ]))
  })

  it('configures AppImage-only target and the generic GitHub Releases update feed', () => {
    const feedUrl = 'https://github.com/RNK123/deepseek-harness-linux/releases/latest/download'
    const config = createElectronBuilderConfig({
      DSH_DESKTOP_APP_ID: 'com.deepseek.harness',
      DSH_DESKTOP_UNSIGNED: '1',
      DSH_DESKTOP_LINUX_FEED_URL: feedUrl,
    }, 'linux', 'x64')
    expect(config).toMatchObject({
      toolsets: { appimage: '1.0.3' },
      linux: {
        executableName: 'deepseek-harness',
        target: ['AppImage'],
      },
      publish: [{ provider: 'generic', url: feedUrl, channel: 'stable' }],
    })
    expect(config.asarUnpack).toContain('**/@deepseek-ai/node-addon-system-linux-x64/bin/landlock-run')
    expect(config.directories.output).toContain('linux-x64')
  })
})
