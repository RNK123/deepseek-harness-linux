/**
 * Lazy-loaded KaTeX bridge. The full KaTeX implementation and `katex.min.css`
 * live in `katex-runtime.tsx` and split into a separate dynamic chunk, loaded
 * on demand the first time a document checks or renders a math expression.
 * Callers render plain literal text until the chunk resolves, then re-render
 * via {@link subscribeKatexLoaded} and {@link katexLoadCount}.
 * @see [Rendering agent output](../../../README.md#rendering-agent-output)
 */

import type { ReactNode } from 'react'

/** Loaded KaTeX runtime module. */
export type KatexRuntime = typeof import('./katex-runtime.tsx')

let runtime: KatexRuntime | undefined
let pendingLoad: Promise<KatexRuntime> | undefined
const listeners = new Set<() => void>()
let loadCount = 0

/**
 * Subscribe to KaTeX runtime load completions. Uses the `useSyncExternalStore`
 * subscribe signature; pair it with {@link katexLoadCount} as the snapshot.
 * @param listener - invoked (no args) after the KaTeX chunk finishes loading.
 * @returns a disposer that removes the listener.
 */
export function subscribeKatexLoaded(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * The KaTeX load counter — changes when the lazy runtime finishes loading so a
 * `useSyncExternalStore` subscriber re-renders with typeset math.
 * @returns the current load count.
 */
export function katexLoadCount(): number {
  return loadCount
}

/**
 * Load the KaTeX runtime chunk once and notify subscribers when it resolves.
 * A failed import clears the in-flight slot so a later call can retry.
 * @returns the loaded runtime module.
 */
export function loadKatex(): Promise<KatexRuntime> {
  if (runtime !== undefined) return Promise.resolve(runtime)
  pendingLoad ??= import('./katex-runtime.tsx').then((mod) => {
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
 * Return the loaded KaTeX runtime, or start loading it once and return `undefined`.
 */
function ensureKatex(): KatexRuntime | undefined {
  if (runtime !== undefined) return runtime
  void loadKatex().catch((_error: unknown) => {
    // Load failures leave math as plain text; pendingLoad is already cleared for retry.
  })
  return undefined
}

/**
 * Whether KaTeX typesets TeX source without a parse error.
 * Returns `false` synchronously while the lazy KaTeX chunk loads, triggering
 * the chunk import so subscribers re-parse once it resolves.
 * @param value - The TeX source.
 * @param displayMode - Display (block) versus inline rendering.
 * @returns `false` while KaTeX is loading or when the source does not parse.
 */
export function texParses(value: string, displayMode: boolean): boolean {
  const loaded = ensureKatex()
  return loaded === undefined ? false : loaded.texParses(value, displayMode)
}

/**
 * Render TeX source to React elements through KaTeX, falling back to plain
 * text while the lazy KaTeX chunk loads.
 * @param value - The TeX source.
 * @param displayMode - Display (block) versus inline rendering.
 * @returns KaTeX's element tree once loaded, or plain `value` text while loading.
 */
export function renderTexToReact(value: string, displayMode: boolean): ReactNode {
  const loaded = ensureKatex()
  return loaded === undefined ? value : loaded.renderTexToReact(value, displayMode)
}
