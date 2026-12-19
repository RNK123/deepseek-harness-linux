/** Graceful shutdown listener registration for desktop-host. */
import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { installShutdownListeners } from '../src/index.ts'

describe('installShutdownListeners', () => {
  it.each(['disconnect', 'SIGTERM', 'SIGINT'] as const)('invokes stop once on %s', (event) => {
    const emitter = new EventEmitter()
    const stop = vi.fn(async () => undefined)
    installShutdownListeners(emitter, stop)
    emitter.emit(event)
    emitter.emit(event)
    expect(stop).toHaveBeenCalledOnce()
  })
})
