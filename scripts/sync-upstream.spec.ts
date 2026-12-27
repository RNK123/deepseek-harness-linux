/** Unit and temporary-repo git integration tests for the upstream sync scripts. */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FORK_HOMEPAGE,
  FORK_TEST_LINUX_SCRIPT,
  REQUIRED_FORK_FILES,
  applyDesktopManifest,
  applyRootManifest,
  applyTranslationPairingManifest,
  applyTsconfigHostJsonc,
  isForkOwnedPath,
  isManagedManifestPath,
  isPrunedPath,
} from './sync-fork-manifests.mjs'
import { parseCliArgs, syncUpstream } from './sync-upstream.mjs'
import type { DesktopManifest, RootManifest } from './sync-fork-manifests.mjs'

/**
 * Run git synchronously inside a temporary test repository.
 *
 * @param {string} cwd Repository directory.
 * @param {string[]} args Git arguments.
 * @returns {string} Command stdout.
 */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

/**
 * Write a file inside a temporary test repository, creating parent directories as needed.
 *
 * @param {string} root Repository root.
 * @param {string} relPath Repository-relative path.
 * @param {string} content File contents.
 */
function writeRepoFile(root: string, relPath: string, content: string): void {
  const fullPath = join(root, relPath)
  mkdirSync(dirname(fullPath), { recursive: true })
  writeFileSync(fullPath, content, 'utf8')
}

interface FixtureOptions {
  readonly sameLineConflict: boolean
}

/**
 * Build a minimal temporary git repository reproducing the upstream + fork topology:
 * base tag `dsh-v0.4.0-alpha.1`, fork branch `master`, and upstream release `dsh-v0.4.0-rc.1`.
 *
 * @param {string} root Temporary directory path.
 * @param {FixtureOptions} options Whether upstream and fork edit the same line of a source file.
 */
function initSyncFixtureRepo(root: string, options: FixtureOptions): void {
  git(root, ['init', '-b', 'master'])
  git(root, ['config', 'user.name', 'Test User'])
  git(root, ['config', 'user.email', 'test@example.com'])

  writeRepoFile(root, 'package.json', `${JSON.stringify({
    name: 'dsh-root',
    version: '0.4.0-alpha.1',
    scripts: { typecheck: 'tsc --noEmit' },
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'apps/desktop/package.json', `${JSON.stringify({
    name: '@deepseek-ai/dsh-desktop',
    version: '0.4.0-alpha.1',
    dependencies: { foo: '1.0.0' },
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'scripts/translation-pairing.manifest.json', `${JSON.stringify({
    excluded: ['.github/review-ownership/README.md', 'docs/AGENTS.md'],
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'tsconfig.host.json', [
    '{',
    '  // Host aggregate comment',
    '  "include": [',
    '    "apps/web/katex-fonts.ts",',
    '    "scripts/**/*.ts"',
    '  ]',
    '}',
    '',
  ].join('\n'))
  writeRepoFile(root, 'README.md', '# Upstream README\n')
  writeRepoFile(root, 'README.zh.md', '# Upstream ZH README\n')
  writeRepoFile(root, '.github/workflows/ci.yml', 'name: CI\n')
  writeRepoFile(root, '.github/dependabot.yml', 'version: 2\n')
  writeRepoFile(root, 'packages/demo/src/index.ts', [
    'import { alpha } from "./alpha.ts"',
    '',
    'export function topValue(): string {',
    '  return alpha',
    '}',
    '',
    'export function middleLine(): string {',
    '  return "base"',
    '}',
    '',
    'export function bottomValue(): string {',
    '  return "base-bottom"',
    '}',
    '',
  ].join('\n'))

  git(root, ['add', '-A'])
  git(root, ['commit', '-m', 'chore: base release'])
  git(root, ['tag', 'dsh-v0.4.0-alpha.1'])

  // Create upstream branch with next release `dsh-v0.4.0-rc.1`.
  git(root, ['checkout', '-b', 'upstream-release', 'dsh-v0.4.0-alpha.1'])
  writeRepoFile(root, 'package.json', `${JSON.stringify({
    name: 'dsh-root',
    version: '0.4.0-rc.1',
    scripts: { typecheck: 'tsc --noEmit', 'verify-new': 'echo ok' },
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'apps/desktop/package.json', `${JSON.stringify({
    name: '@deepseek-ai/dsh-desktop',
    version: '0.4.0-rc.1',
    dependencies: { foo: '1.0.0', bar: '2.0.0' },
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'scripts/translation-pairing.manifest.json', `${JSON.stringify({
    excluded: ['.github/review-ownership/README.md', 'docs/AGENTS.md', 'docs/NEW_INTERNAL.md'],
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'README.md', '# Upstream README v0.4.0-rc.1\n')
  writeRepoFile(root, 'README.zh.md', '# Upstream ZH README v0.4.0-rc.1\n')
  writeRepoFile(root, '.github/workflows/ci.yml', 'name: CI v2\n')
  writeRepoFile(root, '.github/workflows/brand-new-upstream.yml', 'name: Brand New\n')
  writeRepoFile(root, '.github/dependabot.yml', 'version: 2\nupdates: []\n')
  writeRepoFile(root, 'packages/demo/src/index.ts', [
    'import { alpha, beta } from "./alpha.ts"',
    '',
    'export function topValue(): string {',
    '  return `${alpha}-${beta}`',
    '}',
    '',
    'export function middleLine(): string {',
    options.sameLineConflict ? '  return "upstream-edit"' : '  return "base"',
    '}',
    '',
    'export function bottomValue(): string {',
    '  return "base-bottom"',
    '}',
    '',
  ].join('\n'))
  git(root, ['add', '-A'])
  git(root, ['commit', '-m', 'release: dsh-v0.4.0-rc.1'])
  git(root, ['tag', 'dsh-v0.4.0-rc.1'])

  // Return to fork `master` and apply fork changes.
  git(root, ['checkout', 'master'])
  git(root, ['rm', '-f', '.github/workflows/ci.yml', '.github/dependabot.yml', 'README.zh.md'])
  for (const required of REQUIRED_FORK_FILES) {
    writeRepoFile(root, required, `# fork file: ${required}\n`)
  }
  writeRepoFile(root, 'README.md', '# RNK123 CachyOS Linux Fork README\n')
  writeRepoFile(root, 'package.json', `${JSON.stringify({
    name: 'dsh-root',
    version: '0.4.0-alpha.1',
    scripts: { typecheck: 'tsc --noEmit', 'test:linux': FORK_TEST_LINUX_SCRIPT },
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'apps/desktop/package.json', `${JSON.stringify({
    name: '@deepseek-ai/dsh-desktop',
    version: '0.4.0-alpha.1',
    dependencies: { foo: '1.0.0' },
    homepage: FORK_HOMEPAGE,
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'scripts/translation-pairing.manifest.json', `${JSON.stringify({
    excluded: ['CONTRIBUTING.md', 'README.md', 'docs/AGENTS.md', 'docs/MAINTAINING.md', 'docs/RELEASE_NOTES.md', 'packaging/arch/README.md'],
  }, undefined, 2)}\n`)
  writeRepoFile(root, 'tsconfig.host.json', applyTsconfigHostJsonc(readFileSync(join(root, 'tsconfig.host.json'), 'utf8')))
  writeRepoFile(root, 'packages/demo/src/index.ts', [
    'import { alpha } from "./alpha.ts"',
    '',
    'export function topValue(): string {',
    '  return alpha',
    '}',
    '',
    'export function middleLine(): string {',
    options.sameLineConflict ? '  return "fork-edit"' : '  return "base"',
    '}',
    '',
    'export function bottomValue(): string {',
    '  return "fork-optimized-bottom"',
    '}',
    '',
  ].join('\n'))
  git(root, ['add', '-A'])
  git(root, ['commit', '-m', 'feat(linux): fork customizations'])
}

describe('sync-fork-manifests classification and overlay helpers', () => {
  it('classifies pruned, fork-owned, and managed paths accurately', () => {
    for (const pruned of [
      '.github/workflows/ci.yml',
      '.github/workflows/new-check.yaml',
      '.github/dependabot.yml',
      '.github/pull_request_template.md',
      '.github/ISSUE_TEMPLATE/bug.md',
      '.github/issue-management/rules.mjs',
      '.github/review-ownership/README.md',
      '.gitlab-ci.yml',
      'README.zh.md',
      'README.i18n.yaml',
      'CONTRIBUTING.zh.md',
      'CONTRIBUTING.i18n.yaml',
    ]) {
      expect(isPrunedPath(pruned)).toBe(true)
    }

    for (const kept of [
      '.github/workflows/linux-desktop.yml',
      '.github/workflows/sync-upstream.yml',
      '.github/ISSUE_TEMPLATE/bug_report.yml',
      '.github/AGENTS.md',
      'README.md',
      'packages/client/ui-primitives/src/client/markdown/MarkdownText.tsx',
    ]) {
      expect(isPrunedPath(kept)).toBe(false)
    }

    for (const forkOwned of [
      'README.md',
      'CONTRIBUTING.md',
      'apps/desktop/resources/icon.png',
      'apps/web/public/favicon.svg',
      'packaging/arch/PKGBUILD',
      'docs/MAINTAINING.md',
      'assets/logo.svg',
    ]) {
      expect(isForkOwnedPath(forkOwned)).toBe(true)
    }

    for (const sourceFile of [
      'packages/client/ui-primitives/src/client/markdown/MarkdownText.tsx',
      'packages/session/session-persistence-jsonl/src/index.ts',
      'vendor/README.md',
      'pnpm-lock.yaml',
      'package.json',
    ]) {
      expect(isForkOwnedPath(sourceFile)).toBe(false)
    }

    expect(isManagedManifestPath('package.json')).toBe(true)
    expect(isManagedManifestPath('apps/desktop/package.json')).toBe(true)
    expect(isManagedManifestPath('scripts/translation-pairing.manifest.json')).toBe(true)
    expect(isManagedManifestPath('tsconfig.host.json')).toBe(true)
    expect(isManagedManifestPath('pnpm-lock.yaml')).toBe(false)
  })

  it('reconstructs manifests from upstream while preserving fork overlays', () => {
    const root = applyRootManifest({
      version: '0.4.0',
      scripts: { build: 'tsx scripts/build.ts' },
    })
    expect(root.version).toBe('0.4.0')
    expect(root.scripts.build).toBe('tsx scripts/build.ts')
    expect(root.scripts['test:linux']).toBe(FORK_TEST_LINUX_SCRIPT)

    const desktop = applyDesktopManifest({
      version: '0.4.0',
      dependencies: { electron: '35.0.0' },
    })
    expect(desktop.version).toBe('0.4.0')
    expect(desktop.dependencies?.electron).toBe('35.0.0')
    expect(desktop.homepage).toBe(FORK_HOMEPAGE)

    const pairing = applyTranslationPairingManifest({
      excluded: ['.github/review-ownership/README.md', 'docs/AGENTS.md', 'docs/Z_DOC.md'],
    })
    expect(pairing.excluded).not.toContain('.github/review-ownership/README.md')
    expect(pairing.excluded).toEqual([
      'CONTRIBUTING.md',
      'README.md',
      'docs/AGENTS.md',
      'docs/MAINTAINING.md',
      'docs/RELEASE_NOTES.md',
      'docs/Z_DOC.md',
      'packaging/arch/README.md',
    ])

    const tsconfigBefore = [
      '{',
      '  // keep this comment',
      '  "include": [',
      '    "apps/web/katex-fonts.ts",',
      '    "scripts/**/*.ts"',
      '  ]',
      '}',
      '',
    ].join('\n')
    const tsconfigAfter = applyTsconfigHostJsonc(tsconfigBefore)
    expect(tsconfigAfter).toContain('// keep this comment')
    expect(tsconfigAfter).toContain('"apps/web/reject-react.ts",')
    expect(tsconfigAfter).toContain('"apps/web/vite.config.ts",')
    expect(applyTsconfigHostJsonc(tsconfigAfter)).toBe(tsconfigAfter)
  })

  it('parses CLI arguments and rejects unknown flags', () => {
    expect(parseCliArgs(['--target', 'dsh-v0.4.0', '--commit', '--fetch'])).toEqual({
      target: 'dsh-v0.4.0',
      version: undefined,
      commit: true,
      fetch: true,
      remote: undefined,
      checkResolved: false,
      summaryFile: undefined,
    })
    expect(() => parseCliArgs([])).toThrow(/usage:/u)
    expect(() => parseCliArgs(['--target', 'dsh-v0.4.0', '--bogus'])).toThrow(/Unknown argument/u)
  })
})

describe('syncUpstream git integration', () => {
  it('merges upstream cleanly while auto-resolving pruned paths, manifests, and fork-owned files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-sync-upstream-clean-'))
    try {
      initSyncFixtureRepo(dir, { sameLineConflict: false })
      const summaryFile = join(dir, 'summary.md')
      const report = syncUpstream({
        repoRoot: dir,
        target: 'dsh-v0.4.0-rc.1',
        commit: true,
        summaryFile,
      })

      expect(report.status).toBe('merged')
      expect(report.unresolved).toEqual([])
      expect(report.autoResolved.sweptPruned).toContain('.github/workflows/brand-new-upstream.yml')

      const parents = git(dir, ['rev-list', '--parents', '-n', '1', 'HEAD']).split(' ')
      expect(parents).toHaveLength(3)

      const desktopPkg = JSON.parse(readFileSync(join(dir, 'apps/desktop/package.json'), 'utf8')) as DesktopManifest
      expect(desktopPkg.version).toBe('0.4.0-rc.1')
      expect(desktopPkg.dependencies?.bar).toBe('2.0.0')
      expect(desktopPkg.homepage).toBe(FORK_HOMEPAGE)

      const rootPkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as RootManifest
      expect(rootPkg.scripts?.['verify-new']).toBe('echo ok')
      expect(rootPkg.scripts?.['test:linux']).toBe(FORK_TEST_LINUX_SCRIPT)

      expect(readFileSync(join(dir, 'README.md'), 'utf8')).toContain('RNK123 CachyOS Linux Fork')
      expect(existsSync(join(dir, '.github/workflows/brand-new-upstream.yml'))).toBe(false)
      expect(existsSync(join(dir, '.github/workflows/ci.yml'))).toBe(false)
      expect(existsSync(join(dir, 'README.zh.md'))).toBe(false)

      const mergedSource = readFileSync(join(dir, 'packages/demo/src/index.ts'), 'utf8')
      expect(mergedSource).toContain('import { alpha, beta }')
      expect(mergedSource).toContain('fork-optimized-bottom')
      expect(readFileSync(summaryFile, 'utf8')).toContain('Upstream sync merged `dsh-v0.4.0-rc.1`')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('stops loudly on genuine same-line source conflicts after auto-resolving non-code paths', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-sync-upstream-conflict-'))
    try {
      initSyncFixtureRepo(dir, { sameLineConflict: true })
      const summaryFile = join(dir, 'summary.md')
      const report = syncUpstream({
        repoRoot: dir,
        target: 'dsh-v0.4.0-rc.1',
        commit: true,
        summaryFile,
      })

      expect(report.status).toBe('conflicts')
      expect(report.unresolved).toEqual(['packages/demo/src/index.ts'])
      expect(report.autoResolved.pruned.length + report.autoResolved.sweptPruned.length).toBeGreaterThanOrEqual(3)
      expect(report.autoResolved.manifests).toContain('apps/desktop/package.json')
      expect(report.autoResolved.forkOwned).toContain('README.md')

      const conflictedSource = readFileSync(join(dir, 'packages/demo/src/index.ts'), 'utf8')
      expect(conflictedSource).toContain('<<<<<<<')
      expect(conflictedSource).toContain('fork-edit')
      expect(conflictedSource).toContain('upstream-edit')

      const summary = readFileSync(summaryFile, 'utf8')
      expect(summary).toContain('packages/demo/src/index.ts')
      expect(summary).toContain('node scripts/sync-upstream.mjs --fetch --target dsh-v0.4.0-rc.1')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sweeps stray upstream workflows and validates invariants in --check-resolved mode', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-sync-upstream-resolved-'))
    try {
      initSyncFixtureRepo(dir, { sameLineConflict: false })
      syncUpstream({ repoRoot: dir, target: 'dsh-v0.4.0-rc.1', commit: true })
      writeRepoFile(dir, '.github/workflows/stray.yml', 'name: Stray\n')
      git(dir, ['add', '.github/workflows/stray.yml'])
      git(dir, ['commit', '-m', 'chore: simulate forgotten workflow'])

      const report = syncUpstream({
        repoRoot: dir,
        target: 'dsh-v0.4.0-rc.1',
        checkResolved: true,
        commit: true,
      })

      expect(report.status).toBe('verified-resolved')
      expect(report.autoResolved.sweptPruned).toEqual(['.github/workflows/stray.yml'])
      expect(existsSync(join(dir, '.github/workflows/stray.yml'))).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
