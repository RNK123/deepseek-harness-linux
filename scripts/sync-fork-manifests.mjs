/**
 * Classification rules and deterministic manifest reconstruction for the Linux fork.
 *
 * Plain Node ESM with zero third-party dependencies so sync automation can run
 * before `pnpm install`.
 */

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const FORK_HOMEPAGE = 'https://github.com/RNK123/deepseek-harness-linux'

export const FORK_TEST_LINUX_SCRIPT =
  'vitest run apps/desktop/tests/desktop-build-paths.spec.ts apps/desktop/tests/installer-packaging.spec.ts apps/desktop/tests/package-target.spec.ts apps/desktop/tests/linux-packaging.spec.ts'

export const FORK_EXCLUDED_TRANSLATION_DOCS = Object.freeze([
  'CONTRIBUTING.md',
  'README.md',
  'docs/MAINTAINING.md',
  'docs/RELEASE_NOTES.md',
  'packaging/arch/README.md',
])

export const FORK_TSCONFIG_HOST_INCLUDES = Object.freeze([
  'apps/web/reject-react.ts',
  'apps/web/vite.config.ts',
])

export const ALLOWED_WORKFLOW_PATHS = Object.freeze([
  '.github/workflows/linux-desktop.yml',
  '.github/workflows/sync-upstream.yml',
])

export const MANAGED_MANIFEST_PATHS = Object.freeze([
  'package.json',
  'apps/desktop/package.json',
  'scripts/translation-pairing.manifest.json',
  'tsconfig.host.json',
])

export const REQUIRED_FORK_FILES = Object.freeze([
  '.github/workflows/linux-desktop.yml',
  '.github/workflows/sync-upstream.yml',
  'apps/desktop/tests/linux-packaging.spec.ts',
  'docs/MAINTAINING.md',
  'docs/RELEASE_NOTES.md',
  'packaging/arch/PKGBUILD',
  'scripts/build-arch-package.sh',
  'scripts/refresh-arch-hashes.py',
  'scripts/sync-fork-manifests.mjs',
  'scripts/sync-upstream.mjs',
])

const PRUNED_EXACT_PATHS = new Set([
  '.github/dependabot.yml',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/bug.md',
  '.github/ISSUE_TEMPLATE/feature.md',
  '.github/ISSUE_TEMPLATE/task.md',
  '.gitlab-ci.yml',
  'README.zh.md',
  'README.i18n.yaml',
  'CONTRIBUTING.zh.md',
  'CONTRIBUTING.i18n.yaml',
])

const PRUNED_PREFIXES = [
  '.github/issue-management/',
  '.github/preview-sizing/',
  '.github/review-ownership/',
  '.github/stale-pull-requests/',
]

const FORK_OWNED_EXACT_PATHS = new Set([
  'README.md',
  'CONTRIBUTING.md',
  'apps/desktop/resources/icon.png',
  'apps/desktop/resources/icon.svg',
  'apps/desktop/resources/icon-macos.png',
  'apps/desktop/resources/icon-macos.svg',
  'apps/desktop/resources/icon-windows.png',
  'apps/desktop/resources/icon-windows.svg',
  'apps/web/public/apple-touch-icon.png',
  'apps/web/public/favicon.svg',
  'apps/web/public/favicon-dark.svg',
  'apps/web/public/icon-192.png',
  'apps/web/public/icon-512.png',
  'apps/web/public/icon-maskable-512.png',
  'docs/MAINTAINING.md',
  'docs/RELEASE_NOTES.md',
  '.github/ISSUE_TEMPLATE/bug_report.yml',
  '.github/ISSUE_TEMPLATE/config.yml',
  '.github/workflows/linux-desktop.yml',
  '.github/workflows/sync-upstream.yml',
  '.github/keepalive',
])

const FORK_OWNED_PREFIXES = [
  'assets/',
  'docs/assets/',
  'packaging/arch/',
]

const ALLOWED_WORKFLOW_SET = new Set(ALLOWED_WORKFLOW_PATHS)
const MANAGED_MANIFEST_SET = new Set(MANAGED_MANIFEST_PATHS)

/**
 * Normalize a repository-relative path to POSIX forward slashes without a leading `./`.
 *
 * @param {string} relPath Repository-relative path.
 * @returns {string} Normalized POSIX path.
 */
export function normalizeRepoPath(relPath) {
  return relPath.replace(/\\/gu, '/').replace(/^\.\//u, '')
}

/**
 * Check whether an upstream path is permanently pruned in the Linux fork.
 *
 * @param {string} relPath Repository-relative path.
 * @returns {boolean} True when the file must be absent from the fork.
 */
export function isPrunedPath(relPath) {
  const normalized = normalizeRepoPath(relPath)
  if (ALLOWED_WORKFLOW_SET.has(normalized)) return false
  if (normalized.startsWith('.github/workflows/')) return true
  if (PRUNED_EXACT_PATHS.has(normalized)) return true
  return PRUNED_PREFIXES.some(prefix => normalized.startsWith(prefix))
}

/**
 * Check whether a path is exclusively fork-owned branding, documentation,
 * packaging, or workflow configuration safe to keep from the fork on conflict.
 *
 * Application source and test files are intentionally excluded so same-line
 * upstream edits never get dropped silently.
 *
 * @param {string} relPath Repository-relative path.
 * @returns {boolean} True when conflict resolution should keep the fork copy.
 */
export function isForkOwnedPath(relPath) {
  const normalized = normalizeRepoPath(relPath)
  if (FORK_OWNED_EXACT_PATHS.has(normalized)) return true
  return FORK_OWNED_PREFIXES.some(prefix => normalized.startsWith(prefix))
}

/**
 * Check whether a path is reconstructed deterministically from upstream plus
 * fork overlays by `syncForkManifests`.
 *
 * @param {string} relPath Repository-relative path.
 * @returns {boolean} True when managed by `syncForkManifests`.
 */
export function isManagedManifestPath(relPath) {
  return MANAGED_MANIFEST_SET.has(normalizeRepoPath(relPath))
}

/**
 * Apply the fork script overlay onto the upstream root `package.json`.
 *
 * @param {Record<string, any>} upstreamManifest Parsed upstream root `package.json`.
 * @returns {Record<string, any>} Reconstructed root manifest.
 */
export function applyRootManifest(upstreamManifest) {
  return {
    ...upstreamManifest,
    scripts: {
      ...(upstreamManifest.scripts ?? {}),
      'test:linux': FORK_TEST_LINUX_SCRIPT,
    },
  }
}

/**
 * Apply the fork homepage overlay onto the upstream `apps/desktop/package.json`.
 *
 * @param {Record<string, any>} upstreamManifest Parsed upstream desktop `package.json`.
 * @returns {Record<string, any>} Reconstructed desktop manifest.
 */
export function applyDesktopManifest(upstreamManifest) {
  return {
    ...upstreamManifest,
    homepage: FORK_HOMEPAGE,
  }
}

/**
 * Apply fork documentation exclusions onto `scripts/translation-pairing.manifest.json`,
 * removing references to files pruned by the fork.
 *
 * @param {Record<string, any>} upstreamManifest Parsed upstream translation pairing manifest.
 * @returns {Record<string, any>} Reconstructed translation pairing manifest.
 */
export function applyTranslationPairingManifest(upstreamManifest) {
  const upstreamExcluded = Array.isArray(upstreamManifest.excluded) ? upstreamManifest.excluded : []
  const merged = new Set(
    upstreamExcluded.filter(entry => typeof entry === 'string' && !isPrunedPath(entry)),
  )
  for (const entry of FORK_EXCLUDED_TRANSLATION_DOCS) {
    merged.add(entry)
  }
  const sorted = [...merged].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return {
    ...upstreamManifest,
    excluded: sorted,
  }
}

/**
 * Ensure fork-required entries exist in `tsconfig.host.json` while preserving
 * upstream JSONC comments and layout.
 *
 * @param {string} upstreamText Raw upstream `tsconfig.host.json` text.
 * @returns {string} Updated JSONC text ending with a single newline.
 */
export function applyTsconfigHostJsonc(upstreamText) {
  const missing = FORK_TSCONFIG_HOST_INCLUDES.filter(entry => !upstreamText.includes(`"${entry}"`))
  if (missing.length === 0) {
    return upstreamText.endsWith('\n') ? upstreamText : `${upstreamText}\n`
  }

  const lines = upstreamText.replace(/\r\n/gu, '\n').split('\n')
  const anchorIndex = lines.findIndex(line => line.includes('"apps/web/katex-fonts.ts"'))
  if (anchorIndex !== -1) {
    const indent = /^(\s*)/u.exec(lines[anchorIndex])?.[1] ?? '    '
    if (!lines[anchorIndex].trimEnd().endsWith(',')) {
      lines[anchorIndex] = `${lines[anchorIndex].trimEnd()},`
    }
    const insertions = missing.map(entry => `${indent}"${entry}",`)
    lines.splice(anchorIndex + 1, 0, ...insertions)
    const result = lines.join('\n')
    return result.endsWith('\n') ? result : `${result}\n`
  }

  const includeIndex = lines.findIndex(line => /"include"\s*:\s*\[/u.test(line))
  if (includeIndex === -1) {
    throw new Error('Could not locate "include" array in upstream tsconfig.host.json')
  }
  const baseIndent = /^(\s*)/u.exec(lines[includeIndex])?.[1] ?? '  '
  const itemIndent = `${baseIndent}  `
  const insertions = missing.map(entry => `${itemIndent}"${entry}",`)
  lines.splice(includeIndex + 1, 0, ...insertions)
  const result = lines.join('\n')
  return result.endsWith('\n') ? result : `${result}\n`
}

/**
 * Read a file at a git commit, returning `null` if that commit does not contain it.
 *
 * @param {string} repoRoot Repository root directory.
 * @param {string} commit Git ref or commit SHA.
 * @param {string} relPath Repository-relative path.
 * @returns {string | null} File UTF-8 text, or `null` when absent at `commit`.
 */
function readGitFileOrNull(repoRoot, commit, relPath) {
  try {
    return execFileSync('git', ['show', `${commit}:${relPath}`], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : null
    if (status === 128) return null
    throw error
  }
}

/**
 * Write a canonical 2-space indented JSON file with a trailing newline.
 *
 * @param {string} filePath Absolute output path.
 * @param {unknown} value JSON-serializable value.
 */
function writeJsonManifest(filePath, value) {
  writeFileSync(filePath, `${JSON.stringify(value, undefined, 2)}\n`, 'utf8')
}

/**
 * Reconstruct all fork-managed manifests from an upstream commit and re-apply
 * the fork's exact metadata overlays.
 *
 * @param {string} repoRoot Repository root directory.
 * @param {string} targetCommit Upstream commit SHA or ref.
 * @returns {string[]} Repository-relative paths written.
 */
export function syncForkManifests(repoRoot, targetCommit) {
  if (!targetCommit) {
    throw new Error('targetCommit is required')
  }

  const updated = []

  const rootRaw = readGitFileOrNull(repoRoot, targetCommit, 'package.json')
  if (rootRaw === null) {
    throw new Error(`Missing package.json at upstream commit ${targetCommit}`)
  }
  writeJsonManifest(join(repoRoot, 'package.json'), applyRootManifest(JSON.parse(rootRaw)))
  updated.push('package.json')

  const desktopRaw = readGitFileOrNull(repoRoot, targetCommit, 'apps/desktop/package.json')
  if (desktopRaw === null) {
    throw new Error(`Missing apps/desktop/package.json at upstream commit ${targetCommit}`)
  }
  writeJsonManifest(join(repoRoot, 'apps/desktop/package.json'), applyDesktopManifest(JSON.parse(desktopRaw)))
  updated.push('apps/desktop/package.json')

  const pairingRaw = readGitFileOrNull(repoRoot, targetCommit, 'scripts/translation-pairing.manifest.json')
  if (pairingRaw !== null) {
    writeJsonManifest(
      join(repoRoot, 'scripts/translation-pairing.manifest.json'),
      applyTranslationPairingManifest(JSON.parse(pairingRaw)),
    )
    updated.push('scripts/translation-pairing.manifest.json')
  }

  const tsconfigRaw = readGitFileOrNull(repoRoot, targetCommit, 'tsconfig.host.json')
  if (tsconfigRaw !== null) {
    writeFileSync(join(repoRoot, 'tsconfig.host.json'), applyTsconfigHostJsonc(tsconfigRaw), 'utf8')
    updated.push('tsconfig.host.json')
  }

  return updated
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const targetCommit = process.argv[2]
  if (!targetCommit) {
    console.error('usage: node scripts/sync-fork-manifests.mjs <upstream-commit>')
    process.exit(1)
  }
  const repoRoot = fileURLToPath(new URL('..', import.meta.url))
  const updated = syncForkManifests(repoRoot, targetCommit)
  console.log(`Synced fork manifests from ${targetCommit}: ${updated.join(', ')}`)
}
