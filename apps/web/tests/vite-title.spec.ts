import { afterEach, describe, expect, it, vi } from 'vitest'
import { clientDocumentTitle } from '../vite.config.ts'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('clientDocumentTitle', () => {
  it('preserves $ replacement sequences in DSH_CLIENT_TITLE verbatim', () => {
    const raw = 'App $& $$ $\' $`'
    vi.stubEnv('DSH_CLIENT_TITLE', raw)
    const plugin = clientDocumentTitle()
    const hook = plugin.transformIndexHtml
    if (typeof hook !== 'function') throw new Error('expected transformIndexHtml function')
    const result = hook.call(
      {} as never,
      '<html><head><title>DSH Local Build</title></head><body>ok</body></html>',
      {} as never,
    )
    expect(result).toBe('<html><head><title>App $&amp; $$ $\' $`</title></head><body>ok</body></html>')
  })
})
