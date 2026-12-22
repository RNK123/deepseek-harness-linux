/**
 * Lazy-loaded cron description bridge. `task-cron.ts` imports `@deepseek-ai/dsh-util-time`,
 * whose barrel pulls `rrule`, `@js-temporal/polyfill`, and `jsbi` into the bundle.
 * Ambient surfaces render the existing generic cron fallback until the chunk resolves,
 * then re-render via {@link subscribeCronLoaded} and {@link cronLoadCount}.
 */

import type { CronDescriptionTranslator } from './task-cron.ts'

/** Loaded cron description runtime module. */
export type CronRuntime = typeof import('./task-cron.ts')

let runtime: CronRuntime | undefined
let pendingLoad: Promise<CronRuntime> | undefined
const listeners = new Set<() => void>()
let loadCount = 0

/**
 * Subscribe to cron formatter load completions (`useSyncExternalStore` signature).
 * @param listener - invoked after the lazy cron chunk resolves.
 * @returns disposer removing the listener.
 */
export function subscribeCronLoaded(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * Monotonic counter incremented when the lazy cron formatter finishes loading.
 * @returns the current load count.
 */
export function cronLoadCount(): number {
  return loadCount
}

/**
 * Load the cron formatter chunk once and notify subscribers when it resolves.
 * A failed import clears the in-flight slot so a later call can retry.
 * @returns the loaded cron formatter module.
 */
export function loadCronFormatter(): Promise<CronRuntime> {
  if (runtime !== undefined) return Promise.resolve(runtime)
  pendingLoad ??= import('./task-cron.ts').then((mod) => {
    runtime = mod
    loadCount += 1
    for (const listener of listeners) listener()
    return mod
  }, (error: unknown) => {
    pendingLoad = undefined
    throw error
  })
  return pendingLoad
}

/**
 * Describe a cron expression when the lazy formatter chunk is already loaded,
 * otherwise trigger loading once and return `undefined` so callers use their
 * existing generic cron label until subscribers re-render.
 * @param expression - five-field cron expression.
 * @param t - cron translations.
 * @param locale - active UI locale.
 * @returns the localized cron sentence, or `undefined` while loading or invalid.
 */
export function describeCronIfLoaded(
  expression: string,
  t: CronDescriptionTranslator,
  locale: string,
): string | undefined {
  if (runtime === undefined) {
    void loadCronFormatter().catch((_error: unknown) => {
      // Load failures keep the generic cron label; pendingLoad is cleared for retry.
    })
    return undefined
  }
  const parsed = runtime.parseCronExpression(expression)
  return parsed === undefined ? undefined : runtime.cronPreview(parsed, t, locale)
}
