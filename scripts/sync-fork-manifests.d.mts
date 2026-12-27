/** Deterministic manifest reconstruction for the Linux fork. */

export const FORK_HOMEPAGE: string
export const FORK_TEST_LINUX_SCRIPT: string
export const FORK_EXCLUDED_TRANSLATION_DOCS: readonly string[]
export const FORK_TSCONFIG_HOST_INCLUDES: readonly string[]
export const ALLOWED_WORKFLOW_PATHS: readonly string[]
export const MANAGED_MANIFEST_PATHS: readonly string[]
export const REQUIRED_FORK_FILES: readonly string[]

export interface RootManifest {
  version?: string
  scripts?: Record<string, string>
  [key: string]: unknown
}

export interface DesktopManifest {
  version?: string
  homepage?: string
  dependencies?: Record<string, string>
  scripts?: Record<string, string>
  [key: string]: unknown
}

export interface TranslationPairingManifest {
  excluded?: string[]
  [key: string]: unknown
}

/** @param relPath Repository-relative path. @returns Normalized POSIX path. */
export function normalizeRepoPath(relPath: string): string
/** @param relPath Repository-relative path. @returns True when the file must be absent from the fork. */
export function isPrunedPath(relPath: string): boolean
/** @param relPath Repository-relative path. @returns True when conflict resolution should keep the fork copy. */
export function isForkOwnedPath(relPath: string): boolean
/** @param relPath Repository-relative path. @returns True when managed by syncForkManifests. */
export function isManagedManifestPath(relPath: string): boolean
/** @param upstreamManifest Parsed upstream root package.json. @returns Reconstructed root manifest. */
export function applyRootManifest(upstreamManifest: RootManifest): RootManifest & { scripts: Record<string, string> }
/** @param upstreamManifest Parsed upstream desktop package.json. @returns Reconstructed desktop manifest. */
export function applyDesktopManifest(upstreamManifest: DesktopManifest): DesktopManifest & { homepage: string }
/** @param upstreamManifest Parsed upstream translation pairing manifest. @returns Reconstructed translation pairing manifest. */
export function applyTranslationPairingManifest(upstreamManifest: TranslationPairingManifest): TranslationPairingManifest & { excluded: string[] }
/** @param upstreamText Raw upstream tsconfig.host.json text. @returns Updated JSONC text ending with a single newline. */
export function applyTsconfigHostJsonc(upstreamText: string): string
/** @param repoRoot Repository root directory. @param targetCommit Upstream commit SHA or ref. @returns Repository-relative paths written. */
export function syncForkManifests(repoRoot: string, targetCommit: string): string[]
