/** Deterministic upstream release merge helper for the Linux fork. */

export const DEFAULT_UPSTREAM_URL: string
export const EXIT_CONFLICTS: number

export interface SyncAutoResolved {
  pruned: string[]
  manifests: string[]
  forkOwned: string[]
  sweptPruned: string[]
}

export interface SyncReport {
  status: 'already-up-to-date' | 'merged' | 'conflicts' | 'verified-resolved'
  target: string
  targetCommit: string
  version?: string
  autoResolved: SyncAutoResolved
  unresolved: string[]
  diffPreview?: string
  commitSha?: string
}

export interface SyncUpstreamOptions {
  repoRoot: string
  target: string
  version?: string
  commit?: boolean
  fetch?: boolean
  remote?: string
  checkResolved?: boolean
  summaryFile?: string
}

/** @param repoRoot Repository root directory. @returns Pruned tracked paths removed from the index. */
export function pruneTrackedPaths(repoRoot: string): string[]
/** @param repoRoot Repository root directory. @param expectedVersion Optional expected desktop version. */
export function verifyForkInvariants(repoRoot: string, expectedVersion?: string): void
/** @param report Sync execution report. @returns Markdown report for job summaries or stderr. */
export function formatSyncSummary(report: SyncReport): string
/** @param options Sync execution options. @returns Structured sync outcome. */
export function syncUpstream(options: SyncUpstreamOptions): SyncReport
/** @param argv CLI arguments after the script path. @returns Parsed CLI options. */
export function parseCliArgs(argv: string[]): Omit<SyncUpstreamOptions, 'repoRoot'>
