// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'

const shiki = vi.hoisted(() => ({ created: 0 }))

vi.mock('shiki/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('shiki/core')>()
  return {
    ...actual,
    createHighlighterCoreSync: (...args: Parameters<typeof actual.createHighlighterCoreSync>) => {
      shiki.created += 1
      return actual.createHighlighterCoreSync(...args)
    },
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('highlighter lazy loading', () => {
  it('defers Shiki runtime construction until a supported language is requested', async () => {
    const idle = vi.fn()
    vi.stubGlobal('requestIdleCallback', idle)
    const timeout = vi.spyOn(globalThis, 'setTimeout')

    const { highlightToHtml, loadHighlighter } = await import('../src/client/markdown/highlight.ts')

    expect(timeout).not.toHaveBeenCalled()
    expect(idle).not.toHaveBeenCalled()
    expect(shiki.created).toBe(0)
    expect(highlightToHtml('const a = 1', 'ts')).toBeUndefined()

    await loadHighlighter()
    expect(shiki.created).toBe(1)
    expect(highlightToHtml('const a = 1', 'ts')).toContain('<pre class="shiki')
    expect(shiki.created).toBe(1)
  })
})
