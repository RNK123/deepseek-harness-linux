/**
 * Deterministic upstream release merge helper for `RNK123/deepseek-harness-linux`.
 *
 * Used identically by `.github/workflows/sync-upstream.yml` and local maintainers:
 * 1. Performs a single 3-way merge (`git merge --no-ff --no-commit`) onto the target
 *    upstream tag instead of replaying historical fork commits via rebase.
 * 2. Auto-resolves only pruned upstream files, managed manifests, and fork-owned
 *    branding/packaging files.
 * 3. Leaves genuine same-line conflicts in application source/test files untouched
 *    and exits with code 2 plus an actionable conflict report.
 */

import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  FORK_HOMEPAGE,
  REQUIRED_FORK_FILES,
  isForkOwnedPath,
  isManagedManifestPath,
  isPrunedPath,
  normalizeRepoPath,
  syncForkManifests,
} from './sync-fork-manifests.mjs'

export const DEFAULT_UPSTREAM_URL = 'https://github.com/deepseek-ai/deepseek-harness.git'
export const EXIT_CONFLICTS = 2

const MAX_DIFF_PREVIEW_LINES = 160

/**
 * Run git synchronously in `cwd` and return status, stdout, and stderr without shell expansion.
 *
 * @param {string} cwd Repository root directory.
 * @param {string[]} args Git arguments.
 * @returns {{ status: number, stdout: string, stderr: string }} Process outcome.
 */
function runGit(cwd, args) {
  try {
    const stdout = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
    })
    return { status: 0, stdout, stderr: '' }
  } catch (error) {
    const err = /** @type {{ status?: number, stdout?: string | Buffer, stderr?: string | Buffer }} */ (error)
    return {
      status: typeof err.status === 'number' ? err.status : 1,
      stdout: typeof err.stdout === 'string' ? err.stdout : err.stdout?.toString('utf8') ?? '',
      stderr: typeof err.stderr === 'string' ? err.stderr : err.stderr?.toString('utf8') ?? '',
    }
  }
}

/**
 * Run git and throw a descriptive error when it exits non-zero.
 *
 * @param {string} cwd Repository root directory.
 * @param {string[]} args Git arguments.
 * @returns {string} Command stdout.
 */
function gitMust(cwd, args) {
  const result = runGit(cwd, args)
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout).trim()
    throw new Error(`git ${args.join(' ')} failed (exit ${result.status}): ${detail}`)
  }
  return result.stdout
}

/**
 * Parse a NUL-delimited path list emitted by `git ... -z`.
 *
 * @param {string} raw Raw NUL-delimited output.
 * @returns {string[]} Non-empty normalized repository-relative paths.
 */
function splitNulPaths(raw) {
  return raw
    .split('\0')
    .filter(Boolean)
    .map(normalizeRepoPath)
}

/**
 * List currently unmerged paths in the index.
 *
 * @param {string} repoRoot Repository root directory.
 * @returns {string[]} Unmerged repository-relative paths.
 */
function listUnmergedPaths(repoRoot) {
  const raw = gitMust(repoRoot, ['diff', '--name-only', '--diff-filter=U', '-z'])
  return splitNulPaths(raw)
}

/**
 * Sweep tracked files in the index and remove every path matching `isPrunedPath`.
 *
 * Handles newly added upstream workflows and files inside pruned directories that
 * merged cleanly without triggering an unmerged entry.
 *
 * @param {string} repoRoot Repository root directory.
 * @returns {string[]} Pruned repository-relative paths removed from the index/tree.
 */
export function pruneTrackedPaths(repoRoot) {
  const tracked = splitNulPaths(gitMust(repoRoot, ['ls-files', '-z']))
  const toRemove = tracked.filter(isPrunedPath)
  if (toRemove.length === 0) return []
  gitMust(repoRoot, ['rm', '-f', '--ignore-unmatch', '--', ...toRemove])
  return toRemove
}

/**
 * Verify that the merged or hand-resolved tree preserves required fork files,
 * desktop version parity, fork homepage, and zero remaining pruned files.
 *
 * @param {string} repoRoot Repository root directory.
 * @param {string | undefined} expectedVersion Expected semver version in `apps/desktop/package.json`.
 */
export function verifyForkInvariants(repoRoot, expectedVersion) {
  const unmerged = listUnmergedPaths(repoRoot)
  if (unmerged.length > 0) {
    throw new Error(`Unmerged paths remain: ${unmerged.join(', ')}`)
  }

  for (const required of REQUIRED_FORK_FILES) {
    if (!existsSync(join(repoRoot, required))) {
      throw new Error(`Required fork file is missing after sync: ${required}`)
    }
  }

  const desktopPkg = JSON.parse(readFileSync(join(repoRoot, 'apps/desktop/package.json'), 'utf8'))
  if (expectedVersion && desktopPkg.version !== expectedVersion) {
    throw new Error(
      `Desktop package version ${desktopPkg.version} does not match target version ${expectedVersion}`,
    )
  }
  if (desktopPkg.homepage !== FORK_HOMEPAGE) {
    throw new Error(`Desktop package homepage ${desktopPkg.homepage} does not match ${FORK_HOMEPAGE}`)
  }

  const rootPkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
  if (!rootPkg.scripts || typeof rootPkg.scripts['test:linux'] !== 'string') {
    throw new Error('Root package.json is missing scripts["test:linux"]')
  }

  const remainingPruned = splitNulPaths(gitMust(repoRoot, ['ls-files', '-z'])).filter(isPrunedPath)
  if (remainingPruned.length > 0) {
    throw new Error(`Pruned upstream paths are still tracked: ${remainingPruned.join(', ')}`)
  }
}

/**
 * Render a concise Markdown summary for GitHub Actions `$GITHUB_STEP_SUMMARY` or terminal output.
 *
 * @param {{
 *   status: 'already-up-to-date' | 'merged' | 'conflicts' | 'verified-resolved',
 *   target: string,
 *   targetCommit: string,
 *   version?: string,
 *   autoResolved: { pruned: string[], manifests: string[], forkOwned: string[], sweptPruned: string[] },
 *   unresolved: string[],
 *   diffPreview?: string,
 *   commitSha?: string,
 * }} report Sync execution report.
 * @returns {string} Markdown report.
 */
export function formatSyncSummary(report) {
  const lines = []
  const shortTarget = report.targetCommit.slice(0, 10)
  if (report.status === 'conflicts') {
    lines.push(`## Upstream sync blocked on \`${report.target}\` (\`${shortTarget}\`)`)
    lines.push('')
    lines.push(
      'Pruned upstream files, fork manifests, and fork-owned branding/packaging paths were resolved automatically. ' +
      'The files below have genuine same-line edits in both upstream and fork source code and were intentionally left unmerged.',
    )
    lines.push('')
    lines.push('### Conflicting source files')
    for (const file of report.unresolved) {
      lines.push(`- \`${file}\``)
    }
    lines.push('')
    lines.push('### Auto-resolved before stopping')
    lines.push(`- Pruned upstream paths removed: ${report.autoResolved.pruned.length + report.autoResolved.sweptPruned.length}`)
    lines.push(`- Managed manifests synced from upstream: ${report.autoResolved.manifests.length}`)
    lines.push(`- Fork-owned branding/docs/packaging kept: ${report.autoResolved.forkOwned.length}`)
    lines.push('')
    lines.push('### How to resolve locally')
    lines.push('```sh')
    lines.push(`node scripts/sync-upstream.mjs --fetch --target ${report.target}`)
    lines.push('# Resolve only the conflicting source files listed above, then:')
    lines.push(`git add ${report.unresolved.join(' ')}`)
    lines.push(`git commit -m "Merge upstream release ${report.target} into the Linux fork"`)
    lines.push(`git push origin HEAD:sync/resolved-${report.target}`)
    lines.push('```')
    if (report.diffPreview) {
      lines.push('')
      lines.push('<details><summary>Conflict diff preview</summary>')
      lines.push('')
      lines.push('```diff')
      lines.push(report.diffPreview)
      lines.push('```')
      lines.push('</details>')
    }
    lines.push('')
    return `${lines.join('\n')}\n`
  }

  if (report.status === 'already-up-to-date') {
    lines.push(`## Upstream sync: \`${report.target}\` is already merged`)
    lines.push('')
    return `${lines.join('\n')}\n`
  }

  const title = report.status === 'verified-resolved'
    ? `## Upstream sync used hand-resolved branch for \`${report.target}\``
    : `## Upstream sync merged \`${report.target}\` (\`${shortTarget}\`)`
  lines.push(title)
  lines.push('')
  if (report.commitSha) {
    lines.push(`- Merge commit: \`${report.commitSha.slice(0, 10)}\``)
  }
  lines.push(`- Pruned upstream paths removed: ${report.autoResolved.pruned.length + report.autoResolved.sweptPruned.length}`)
  lines.push(`- Managed manifests synced from upstream: ${report.autoResolved.manifests.length}`)
  lines.push(`- Fork-owned branding/docs/packaging kept: ${report.autoResolved.forkOwned.length}`)
  lines.push('')
  return `${lines.join('\n')}\n`
}

/**
 * Resolve a target ref/tag to a commit SHA, optionally fetching it from `remote`.
 *
 * @param {string} repoRoot Repository root directory.
 * @param {string} target Tag or git ref.
 * @param {{ fetch?: boolean, remote?: string }} options Fetch options.
 * @returns {string} Resolved commit SHA.
 */
function resolveTargetCommit(repoRoot, target, options) {
  const existing = runGit(repoRoot, ['rev-parse', '-q', '--verify', `${target}^{commit}`])
  if (existing.status === 0 && !options.fetch) {
    return existing.stdout.trim()
  }
  if (options.fetch) {
    const remote = options.remote || DEFAULT_UPSTREAM_URL
    gitMust(repoRoot, ['fetch', '--force', remote, `refs/tags/${target}:refs/tags/${target}`])
    return gitMust(repoRoot, ['rev-parse', `${target}^{commit}`]).trim()
  }
  throw new Error(`Target ref ${target} is not present locally; pass --fetch to fetch it from upstream`)
}

/**
 * Execute the deterministic upstream merge or verify a hand-resolved branch.
 *
 * @param {{
 *   repoRoot: string,
 *   target: string,
 *   version?: string,
 *   commit?: boolean,
 *   fetch?: boolean,
 *   remote?: string,
 *   checkResolved?: boolean,
 *   summaryFile?: string,
 * }} options Execution options.
 * @returns {{
 *   status: 'already-up-to-date' | 'merged' | 'conflicts' | 'verified-resolved',
 *   target: string,
 *   targetCommit: string,
 *   version?: string,
 *   autoResolved: { pruned: string[], manifests: string[], forkOwned: string[], sweptPruned: string[] },
 *   unresolved: string[],
 *   diffPreview?: string,
 *   commitSha?: string,
 * }} Execution report.
 */
export function syncUpstream(options) {
  const {
    repoRoot,
    target,
    version = target.startsWith('dsh-v') ? target.slice('dsh-v'.length) : undefined,
    commit = false,
    fetch = false,
    remote,
    checkResolved = false,
    summaryFile,
  } = options

  const targetCommit = resolveTargetCommit(repoRoot, target, { fetch, remote })
  const autoResolved = {
    pruned: [],
    manifests: [],
    forkOwned: [],
    sweptPruned: [],
  }

  if (checkResolved) {
    const isAncestor = runGit(repoRoot, ['merge-base', '--is-ancestor', targetCommit, 'HEAD'])
    if (isAncestor.status !== 0) {
      throw new Error(`Current HEAD does not contain target release ${target} (${targetCommit})`)
    }
    autoResolved.sweptPruned = pruneTrackedPaths(repoRoot)
    if (autoResolved.sweptPruned.length > 0 && commit) {
      gitMust(repoRoot, ['commit', '-m', `chore(ci): prune upstream paths for ${target}`])
    }
    verifyForkInvariants(repoRoot, version)
    const report = {
      status: /** @type {const} */ ('verified-resolved'),
      target,
      targetCommit,
      version,
      autoResolved,
      unresolved: [],
      commitSha: gitMust(repoRoot, ['rev-parse', 'HEAD']).trim(),
    }
    if (summaryFile) appendFileSync(summaryFile, formatSyncSummary(report), 'utf8')
    return report
  }

  const alreadyMerged = runGit(repoRoot, ['merge-base', '--is-ancestor', targetCommit, 'HEAD'])
  if (alreadyMerged.status === 0) {
    const report = {
      status: /** @type {const} */ ('already-up-to-date'),
      target,
      targetCommit,
      version,
      autoResolved,
      unresolved: [],
      commitSha: gitMust(repoRoot, ['rev-parse', 'HEAD']).trim(),
    }
    if (summaryFile) appendFileSync(summaryFile, formatSyncSummary(report), 'utf8')
    return report
  }

  const mergeResult = runGit(repoRoot, [
    '-c', 'merge.conflictStyle=zdiff3',
    'merge', '--no-ff', '--no-commit', targetCommit,
  ])
  const mergeHeadPath = gitMust(repoRoot, ['rev-parse', '--git-path', 'MERGE_HEAD']).trim()
  const resolvedMergeHead = mergeHeadPath.startsWith('/') ? mergeHeadPath : join(repoRoot, mergeHeadPath)
  if (!existsSync(resolvedMergeHead)) {
    const detail = (mergeResult.stderr || mergeResult.stdout).trim()
    throw new Error(`Upstream merge did not start for ${target}: ${detail}`)
  }

  const initialUnmerged = listUnmergedPaths(repoRoot)
  for (const relPath of initialUnmerged) {
    if (isPrunedPath(relPath)) {
      gitMust(repoRoot, ['rm', '-f', '--ignore-unmatch', '--', relPath])
      autoResolved.pruned.push(relPath)
    } else if (isManagedManifestPath(relPath)) {
      // Reconstructed deterministically from upstream + fork overlays right below.
    } else if (isForkOwnedPath(relPath)) {
      const hasOurs = runGit(repoRoot, ['cat-file', '-e', `:2:${relPath}`]).status === 0
      if (hasOurs) {
        gitMust(repoRoot, ['checkout', '--ours', '--', relPath])
        gitMust(repoRoot, ['add', '--', relPath])
      } else {
        gitMust(repoRoot, ['rm', '-f', '--ignore-unmatch', '--', relPath])
      }
      autoResolved.forkOwned.push(relPath)
    }
  }

  const syncedManifests = syncForkManifests(repoRoot, targetCommit)
  if (syncedManifests.length > 0) {
    gitMust(repoRoot, ['add', '--', ...syncedManifests])
    autoResolved.manifests.push(...syncedManifests)
  }

  autoResolved.sweptPruned = pruneTrackedPaths(repoRoot)

  const unresolved = listUnmergedPaths(repoRoot)
  if (unresolved.length > 0) {
    const rawDiff = runGit(repoRoot, ['diff', '--', ...unresolved]).stdout
    const diffLines = rawDiff.split('\n')
    const diffPreview = diffLines.length > MAX_DIFF_PREVIEW_LINES
      ? `${diffLines.slice(0, MAX_DIFF_PREVIEW_LINES).join('\n')}\n... (${diffLines.length - MAX_DIFF_PREVIEW_LINES} more lines truncated)`
      : rawDiff.trimEnd()
    const report = {
      status: /** @type {const} */ ('conflicts'),
      target,
      targetCommit,
      version,
      autoResolved,
      unresolved,
      diffPreview,
    }
    if (summaryFile) appendFileSync(summaryFile, formatSyncSummary(report), 'utf8')
    return report
  }

  verifyForkInvariants(repoRoot, version)

  let commitSha
  if (commit) {
    gitMust(repoRoot, ['commit', '-m', `Merge upstream release ${target} into the Linux fork`])
    commitSha = gitMust(repoRoot, ['rev-parse', 'HEAD']).trim()
  }

  const report = {
    status: /** @type {const} */ ('merged'),
    target,
    targetCommit,
    version,
    autoResolved,
    unresolved: [],
    commitSha,
  }
  if (summaryFile) appendFileSync(summaryFile, formatSyncSummary(report), 'utf8')
  return report
}

/**
 * Parse CLI arguments for `scripts/sync-upstream.mjs`.
 *
 * @param {string[]} argv CLI arguments after the script path.
 * @returns {{
 *   target: string,
 *   version?: string,
 *   commit: boolean,
 *   fetch: boolean,
 *   remote?: string,
 *   checkResolved: boolean,
 *   summaryFile?: string,
 * }} Parsed options.
 */
export function parseCliArgs(argv) {
  let target = ''
  let version
  let commit = false
  let fetch = false
  let remote
  let checkResolved = false
  let summaryFile

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--target') {
      target = argv[++i] ?? ''
    } else if (arg === '--version') {
      version = argv[++i] ?? ''
    } else if (arg === '--remote') {
      remote = argv[++i] ?? ''
    } else if (arg === '--summary-file') {
      summaryFile = argv[++i] ?? ''
    } else if (arg === '--commit') {
      commit = true
    } else if (arg === '--fetch') {
      fetch = true
    } else if (arg === '--check-resolved') {
      checkResolved = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  if (!target) {
    throw new Error(
      'usage: node scripts/sync-upstream.mjs --target <tag> [--version <semver>] [--fetch] [--remote <url>] [--commit] [--check-resolved] [--summary-file <path>]',
    )
  }

  return { target, version, commit, fetch, remote, checkResolved, summaryFile }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repoRoot = fileURLToPath(new URL('..', import.meta.url))
  try {
    const parsed = parseCliArgs(process.argv.slice(2))
    const report = syncUpstream({ repoRoot, ...parsed })
    if (report.status === 'conflicts') {
      console.error(`::error::Upstream sync for ${report.target} stopped on ${report.unresolved.length} source conflict(s): ${report.unresolved.join(', ')}`)
      console.error(formatSyncSummary(report))
      process.exit(EXIT_CONFLICTS)
    }
    console.log(formatSyncSummary(report))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`::error::${message}`)
    process.exit(1)
  }
}
