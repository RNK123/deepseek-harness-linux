// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markdownLabels } from './labels.client.ts'

type KatexMock = {
  texParses: (value: string, displayMode: boolean) => boolean
  renderTexToReact: (value: string, displayMode: boolean) => ReactNode
}

type ShikiMock = {
  createHighlighter: () => {
    codeToHtml: (code: string, options: unknown) => string
  }
}

/** Flush several microtask turns so resolved dynamic imports propagate. */
async function flush(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve()
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.doUnmock('../src/client/markdown/katex-runtime.tsx')
  vi.doUnmock('../src/client/markdown/shiki-runtime.ts')
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('katex.tsx lazy loading', () => {
  it('does not import katex-runtime for non-math MarkdownText', async () => {
    const factory = vi.fn<() => KatexMock>(() => ({
      texParses: () => true,
      renderTexToReact: value => <span className="katex">{value}</span>,
    }))
    vi.doMock('../src/client/markdown/katex-runtime.tsx', factory)

    const { MarkdownText } = await import('../src/client/markdown/MarkdownText.tsx')
    render(<MarkdownText text="hello plain world" labels={markdownLabels} />)
    await flush()

    expect(factory).not.toHaveBeenCalled()
    expect(document.querySelector('.katex')).toBeNull()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
  })

  it('renders plain fallback while katex-runtime loads, then .katex after resolve', async () => {
    vi.doMock('../src/client/markdown/katex-runtime.tsx', () => ({
      texParses: () => true,
      renderTexToReact: (value: string) => <span className="katex">{value}</span>,
    }))

    const { MarkdownText } = await import('../src/client/markdown/MarkdownText.tsx')
    render(<MarkdownText text="inline $x$ math" labels={markdownLabels} />)

    expect(screen.getByText(/\$x\$/)).toBeTruthy()
    expect(document.querySelector('.katex')).toBeNull()

    await act(async () => { await flush() })

    expect(document.querySelector('.katex')?.textContent).toBe('x')
    expect(consoleErrorSpy).not.toHaveBeenCalled()
  })

  it('renders FenceMathBlock fallback, then .katex after resolve', async () => {
    vi.doMock('../src/client/markdown/katex-runtime.tsx', () => ({
      texParses: () => true,
      renderTexToReact: (value: string) => <span className="katex">{value}</span>,
    }))

    const { FenceMathBlock } = await import('../src/client/markdown/FenceBlocks.tsx')
    render(<FenceMathBlock code="x^2" />)

    expect(screen.getByText(/x\^2/)).toBeTruthy()
    expect(document.querySelector('.katex')).toBeNull()

    await act(async () => { await flush() })

    expect(document.querySelector('.katex')?.textContent).toBe('x^2\n')
    expect(consoleErrorSpy).not.toHaveBeenCalled()
  })

  it('does not error when MarkdownText or FenceMathBlock unmounts before katex-runtime resolves', async () => {
    vi.doMock('../src/client/markdown/katex-runtime.tsx', () => ({
      texParses: () => true,
      renderTexToReact: (value: string) => <span className="katex">{value}</span>,
    }))

    const { MarkdownText } = await import('../src/client/markdown/MarkdownText.tsx')
    const { FenceMathBlock } = await import('../src/client/markdown/FenceBlocks.tsx')
    const first = render(<MarkdownText text="$x$" labels={markdownLabels} />)
    const second = render(<FenceMathBlock code="y^2" />)
    first.unmount()
    second.unmount()

    await act(async () => { await flush() })

    expect(consoleErrorSpy).not.toHaveBeenCalled()
  })

  it('clears pendingLoad on rejection so a subsequent loadKatex retries and succeeds', async () => {
    vi.doMock('../src/client/markdown/katex-runtime.tsx', () => {
      throw new Error('chunk fetch failed')
    })

    const { loadKatex } = await import('../src/client/markdown/katex.tsx')
    await expect(loadKatex()).rejects.toThrow()

    vi.doMock('../src/client/markdown/katex-runtime.tsx', () => ({
      texParses: () => true,
      renderTexToReact: (value: string) => <span className="katex">{value}</span>,
    }))

    const runtime = await loadKatex()
    expect(runtime.texParses('x', false)).toBe(true)
  })
})

describe('highlight.ts lazy loading', () => {
  it('returns undefined before shiki-runtime resolves, then highlighted HTML after', async () => {
    vi.doMock('../src/client/markdown/shiki-runtime.ts', (): ShikiMock => ({
      createHighlighter: () => ({
        codeToHtml: () => '<pre class="shiki">highlighted</pre>',
      }),
    }))

    const { highlightToHtml, loadHighlighter } = await import('../src/client/markdown/highlight.ts')
    expect(highlightToHtml('const x = 1', 'typescript')).toBeUndefined()

    await loadHighlighter()

    expect(highlightToHtml('const x = 1', 'typescript')).toBe('<pre class="shiki">highlighted</pre>')
  })

  it('does not error when a useCodeHighlighter subscriber unmounts before shiki-runtime resolves', async () => {
    vi.doMock('../src/client/markdown/shiki-runtime.ts', (): ShikiMock => ({
      createHighlighter: () => ({
        codeToHtml: () => '<pre class="shiki">highlighted</pre>',
      }),
    }))

    const { CodeBlock } = await import('../src/client/markdown/CodeBlock.tsx')
    const view = render(<CodeBlock code="const x = 1" lang="ts" {...markdownLabels.code} />)
    view.unmount()

    await act(async () => { await flush() })

    expect(consoleErrorSpy).not.toHaveBeenCalled()
  })

  it('clears pendingSingleton on rejection so a subsequent loadHighlighter retries and succeeds', async () => {
    vi.doMock('../src/client/markdown/shiki-runtime.ts', () => {
      throw new Error('shiki chunk fetch failed')
    })

    const { loadHighlighter } = await import('../src/client/markdown/highlight.ts')
    await expect(loadHighlighter()).rejects.toThrow()

    vi.doMock('../src/client/markdown/shiki-runtime.ts', (): ShikiMock => ({
      createHighlighter: () => ({
        codeToHtml: () => '<pre class="shiki">highlighted</pre>',
      }),
    }))

    const singleton = await loadHighlighter()
    expect(singleton.codeToHtml('const x = 1', { lang: 'ts', theme: 'github-light' })).toBe('<pre class="shiki">highlighted</pre>')
  })
})
