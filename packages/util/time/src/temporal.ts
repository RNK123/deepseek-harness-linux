/**
 * Lazy accessor for the `@js-temporal/polyfill` Temporal namespace.
 *
 * Importing the polyfill at module load would force every cold boot that touches
 * this package to evaluate it. This helper defers that import until a caller
 * actually needs a runtime Temporal value, while keeping type-only references
 * available at compile time.
 * @module @deepseek-ai/dsh-util-time/temporal
 */
import { createRequire } from 'node:module'
import type { Temporal as TemporalNamespace } from '@js-temporal/polyfill'

const require = createRequire(import.meta.url)

let cached: typeof TemporalNamespace | undefined

/**
 * Lazily load and cache the Temporal namespace from `@js-temporal/polyfill`.
 * @returns The cached Temporal namespace.
 */
export function getTemporal(): typeof TemporalNamespace {
  if (cached === undefined) {
    cached = (require('@js-temporal/polyfill') as { Temporal: typeof TemporalNamespace }).Temporal
  }
  return cached
}
