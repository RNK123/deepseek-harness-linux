/** Login-shell environment for POSIX Desktop launches that inherit only the session manager's environment. */

import { spawn, type ChildProcessByStdio } from 'node:child_process'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import { dirname, join } from 'node:path'
import type { Readable } from 'node:stream'
import { resolveDurationMs } from './duration-env.ts'

const DELIMITER = '_DSH_SHELL_ENV_DELIMITER_'
const MARKER = Buffer.from(`\0${DELIMITER}\0`)
const DUMP = `printf '\\0%s\\0' '${DELIMITER}'; command env -0 || exit; printf '\\0%s\\0' '${DELIMITER}'; exit`
const FALLBACK_SHELLS = ['/bin/zsh', '/bin/bash', '/bin/sh'] as const
/** Keep oh-my-zsh update prompts and tmux autostart plugins from blocking a non-terminal read. */
const PROBE_ENVIRONMENT = { DISABLE_AUTO_UPDATE: 'true', ZSH_TMUX_AUTOSTARTED: 'true', ZSH_TMUX_AUTOSTART: 'false' } as const
/** Variables that describe the probe shell process rather than the user's configuration. */
const SHELL_SESSION_KEYS = new Set(['PWD', 'OLDPWD', 'SHLVL', '_', ...Object.keys(PROBE_ENVIRONMENT)])
/** Desktop resolves paths such as `DSH_HOME` before the read, so the Host keeps the same inherited values. */
const LAUNCHER_OWNED_PREFIXES = ['DSH_', 'ELECTRON_'] as const

/** Validated login-shell read settings. */
export interface DesktopLoginShellConfig {
  /** Total deadline across candidate shells, in milliseconds. */
  readonly timeoutMs: number
  /**
   * Deadline for the Host to receive the read, in milliseconds. A read still running at this deadline
   * is abandoned and the Host keeps the inherited environment, so a slow rc file cannot delay startup.
   */
  readonly startupTimeoutMs: number
}

/** One candidate shell that did not produce an environment. */
export interface DesktopLoginShellFailure {
  readonly shell: string
  /**
   * `exit <code>`, terminating signal name, spawn error, `timeout`, `aborted`, or `unparsed`
   * for output without both delimiters.
   */
  readonly reason: string
}

/** Environment for the Host and the candidate failures that preceded it. */
export interface DesktopLoginShellResult {
  /** `base` merged with the first successful shell's variables, or `base` itself when none succeeded. */
  readonly environment: NodeJS.ProcessEnv
  readonly failures: readonly DesktopLoginShellFailure[]
}

/** Inputs of {@link readDesktopLoginShellEnvironment} that callers other than tests leave unset. */
export interface DesktopLoginShellReadOptions {
  /** Operating system running Desktop; defaults to `process.platform`. */
  readonly platform?: NodeJS.Platform
  /** Candidates in trial order; defaults to {@link loginShellCandidates}. */
  readonly shells?: readonly string[]
  /** Aborting kills the running candidate's process group and skips the remaining candidates. */
  readonly signal?: AbortSignal
  /** Optional JSON cache file keyed by candidate shells and rc-file mtimes/sizes. */
  readonly cachePath?: string
}

const RC_FILES = ['.bashrc', '.zshrc', '.profile', '.bash_profile', '.zprofile'] as const

async function loginShellFingerprint(shells: readonly string[], home: string): Promise<string> {
  const entries = await Promise.all(RC_FILES.map(async (name) => {
    try {
      const info = await stat(join(home, name))
      return `${name}:${String(info.mtimeMs)}:${String(info.size)}`
    } catch (_error) {
      return `${name}:missing`
    }
  }))
  return `${shells.join('\0')}\n${entries.join('\n')}`
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value).every(entry => typeof entry === 'string')
}

async function readShellCache(cachePath: string, fingerprint: string): Promise<Record<string, string> | undefined> {
  try {
    const parsed: unknown = JSON.parse(await readFile(cachePath, 'utf8'))
    if (typeof parsed !== 'object' || parsed === null) return undefined
    if (!('fingerprint' in parsed) || parsed.fingerprint !== fingerprint) return undefined
    if (!('environment' in parsed) || !isStringRecord(parsed.environment)) return undefined
    return parsed.environment
  } catch (_error) {
    return undefined
  }
}

async function writeShellCache(cachePath: string, fingerprint: string, environment: Record<string, string>): Promise<void> {
  try {
    await mkdir(dirname(cachePath), { recursive: true, mode: 0o700 })
    await writeFile(cachePath, JSON.stringify({ fingerprint, environment }), { mode: 0o600 })
  } catch (error) {
    console.warn('desktop login shell: environment cache could not be saved', error)
  }
}

/**
 * Resolve login-shell read settings.
 * @param env - Desktop process environment.
 * @returns Validated total deadline across candidate shells, from `DSH_DESKTOP_LOGIN_SHELL_TIMEOUT_MS`
 * (default 10000), and the startup deadline from `DSH_DESKTOP_LOGIN_SHELL_STARTUP_TIMEOUT_MS` (default 1500).
 */
export function resolveDesktopLoginShellConfig(env: NodeJS.ProcessEnv): DesktopLoginShellConfig {
  return {
    timeoutMs: resolveDurationMs(env, 'DSH_DESKTOP_LOGIN_SHELL_TIMEOUT_MS', 10_000),
    startupTimeoutMs: resolveDurationMs(env, 'DSH_DESKTOP_LOGIN_SHELL_STARTUP_TIMEOUT_MS', 1_500),
  }
}

/**
 * Candidate shells in order: the account record's login shell (not `$SHELL`), then fixed system shells.
 * @returns Distinct absolute candidates; only the fixed shells when the account record is unreadable or empty.
 */
export function loginShellCandidates(): readonly string[] {
  let account: string | null = null
  try { account = userInfo().shell } catch (_error) { /* No account record for this uid: fixed candidates only. */ }
  return [...new Set([...account === null || account === '' ? [] : [account], ...FALLBACK_SHELLS])]
}

/**
 * Extract the variables printed between the two delimiters of the dump command.
 * @param stdout - Probe output, including anything rc files printed around the dump.
 * @returns Variables, or undefined when both delimiters are not present.
 */
export function parseLoginShellOutput(stdout: string): Record<string, string> | undefined {
  const parts = stdout.split('\0')
  const first = parts.indexOf(DELIMITER)
  const last = parts.lastIndexOf(DELIMITER)
  if (first === -1 || first === last) return undefined
  const variables: Record<string, string> = {}
  for (const entry of parts.slice(first + 1, last)) {
    const separator = entry.indexOf('=')
    if (separator > 0) variables[entry.slice(0, separator)] = entry.slice(separator + 1)
  }
  return variables
}

/**
 * Overlay login-shell variables on the inherited environment; shell values win except for
 * probe-session variables and launcher-owned `DSH_*` / `ELECTRON_*` names.
 * @param base - Environment Desktop inherited.
 * @param shell - Variables printed by the login shell.
 * @returns A new environment; neither argument is modified.
 */
export function mergeLoginShellEnvironment(base: NodeJS.ProcessEnv, shell: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const merged = { ...base }
  for (const [key, value] of Object.entries(shell)) {
    if (SHELL_SESSION_KEYS.has(key) || LAUNCHER_OWNED_PREFIXES.some(prefix => key.startsWith(prefix))) continue
    merged[key] = value
  }
  return merged
}

function readShell(
  shell: string, base: NodeJS.ProcessEnv, cwd: string, timeoutMs: number, signal: AbortSignal | undefined,
): Promise<Record<string, string> | string> {
  return new Promise((resolve) => {
    if (signal?.aborted === true) { resolve('aborted'); return }
    let child: ChildProcessByStdio<null, Readable, null>
    try {
      // Interactive login mode runs ~/.zprofile and ~/.zshrc (or the shell's equivalents); stdin is
      // closed so prompts in rc files read EOF instead of waiting.
      child = spawn(shell, ['-ilc', DUMP], {
        cwd, env: { ...base, ...PROBE_ENVIRONMENT }, stdio: ['ignore', 'pipe', 'ignore'], detached: true,
      })
    } catch (error) {
      resolve(String(error))
      return
    }
    const chunks: Buffer[] = []
    let tail = Buffer.alloc(0)
    let markers = 0
    const output = (): Record<string, string> | string => parseLoginShellOutput(Buffer.concat(chunks).toString('utf8')) ?? 'unparsed'
    const onData = (chunk: Buffer): void => {
      chunks.push(chunk)
      const window = Buffer.concat([tail, chunk])
      for (let index = window.indexOf(MARKER); index !== -1; index = window.indexOf(MARKER, index + MARKER.length)) markers++
      tail = window.subarray(Math.max(0, window.length - MARKER.length + 1))
      // Background children started by rc files inherit stdout and can hold it open long after the
      // shell exits, so the read completes at the closing delimiter rather than at `close`.
      if (markers >= 2) finish(output())
    }
    let settled = false
    const killGroup = (): void => {
      if (child.pid === undefined) return
      const group = -child.pid
      try { process.kill(group, 'SIGKILL') } catch (_error) { /* The group already exited. */ }
    }
    // Members that left the process group can keep stdout open after SIGKILL, so a stopped read
    // resolves without waiting for `close`.
    const stop = (reason: 'timeout' | 'aborted'): void => { finish(reason); killGroup() }
    const onAbort = (): void => { stop('aborted') }
    const timer = setTimeout(() => { stop('timeout') }, timeoutMs)
    function finish(result: Record<string, string> | string): void {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      // Keep draining so rc-started children that write to stdout do not fail with EPIPE.
      child.stdout.off('data', onData)
      child.stdout.resume()
      resolve(result)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    child.stdout.on('data', onData)
    child.on('error', (error) => { finish(error.message) })
    child.on('close', (code, closeSignal) => {
      if (code !== 0) { finish(closeSignal ?? `exit ${String(code)}`); return }
      finish(output())
    })
  })
}

/**
 * Read the user's login-shell environment once; Windows GUI launches already inherit the registry
 * environment, so `win32` returns `base` unchanged. Never rejects: each failing candidate is
 * recorded and the next one tried, and `base` is returned when all fail or the read is aborted.
 * @param base - Environment Desktop inherited.
 * @param config - Validated read settings.
 * @param options - Platform, candidates, and cancellation.
 * @returns Host environment and the candidate failures that preceded it.
 */
export async function readDesktopLoginShellEnvironment(
  base: NodeJS.ProcessEnv, config: DesktopLoginShellConfig, options: DesktopLoginShellReadOptions = {},
): Promise<DesktopLoginShellResult> {
  const { platform = process.platform, shells = loginShellCandidates(), signal, cachePath } = options
  if (platform === 'win32') return { environment: base, failures: [] }
  const home = homedir()
  const fingerprint = cachePath === undefined ? undefined : await loginShellFingerprint(shells, home)
  if (cachePath !== undefined && fingerprint !== undefined) {
    const cached = await readShellCache(cachePath, fingerprint)
    if (cached !== undefined) return { environment: mergeLoginShellEnvironment(base, cached), failures: [] }
  }
  const failures: DesktopLoginShellFailure[] = []
  const deadline = Date.now() + config.timeoutMs
  for (const shell of shells) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      failures.push({ shell, reason: 'timeout' })
      break
    }
    const result = await readShell(shell, base, home, remaining, signal)
    if (typeof result !== 'string') {
      if (cachePath !== undefined && fingerprint !== undefined) void writeShellCache(cachePath, fingerprint, result)
      return { environment: mergeLoginShellEnvironment(base, result), failures }
    }
    failures.push({ shell, reason: result })
    if (result === 'aborted' || result === 'timeout') break
  }
  return { environment: base, failures }
}
