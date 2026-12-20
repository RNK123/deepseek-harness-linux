/** Loader entry initialisation runs the module initializer only for entries that can still activate. */
import { Context, FiberState } from '@deepseek-ai/cordis'
import Loader, { type EntryOptions, type ModuleLoaderV1 } from '@deepseek-ai/cordis-plugin-loader'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

/** Replace Loader.internal without constructing the unused Node-internal loader methods. */
function setInternal(loader: Loader, internal: Pick<ModuleLoaderV1, 'import'> | undefined) {
  Reflect.set(loader, 'internal', internal)
}

async function setup() {
  const initializer = vi.fn(function () {})
  const plugin = { default: initializer }
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  ctx.baseUrl = 'file:///'
  ctx.provide('profileContext', { name: 'web' })
  await ctx.plugin(Loader, { baseUrl: 'file:///' })
  setInternal(ctx.loader, undefined)
  return { ctx, initializer, plugin }
}

describe('Loader entry initialisation', () => {
  it('leaves a statically disabled entry unimported', async () => {
    const { ctx, initializer, plugin } = await setup()
    const importSpy = vi.fn<ModuleLoaderV1['import']>(async () => plugin)
    setInternal(ctx.loader, { import: importSpy })
    const id = await ctx.loader.create({ name: 'fixture-plugin', disabled: true })
    await ctx.loader.await()
    const entry = ctx.loader.resolve(id)
    expect(entry.disabled).toBe(true)
    expect(entry.fiber).toBeUndefined()
    expect(importSpy).not.toHaveBeenCalled()
    expect(initializer).not.toHaveBeenCalled()
  })

  it('re-enables a statically disabled entry through update', async () => {
    const { ctx, initializer, plugin } = await setup()
    const importSpy = vi.fn<ModuleLoaderV1['import']>(async () => plugin)
    setInternal(ctx.loader, { import: importSpy })
    const id = await ctx.loader.create({ name: 'fixture-plugin', disabled: true })
    await ctx.loader.await()
    expect(initializer).not.toHaveBeenCalled()
    await ctx.loader.update(id, { disabled: false })
    await ctx.loader.await()
    expect(importSpy).toHaveBeenCalledTimes(1)
    expect(initializer).toHaveBeenCalledOnce()
    expect(ctx.loader.resolve(id).fiber?.state).toBe(FiberState.ACTIVE)
  })

  it('activates a disabled entry through update with one import', async () => {
    const { ctx, initializer, plugin } = await setup()
    const importSpy = vi.fn<ModuleLoaderV1['import']>(async () => plugin)
    setInternal(ctx.loader, { import: importSpy })
    const id = await ctx.loader.create({ name: 'fixture-plugin', disabled: true })
    await ctx.loader.await()
    const entry = ctx.loader.resolve(id)
    entry.options.disabled = false
    await entry.refresh()
    expect(importSpy).toHaveBeenCalledTimes(1)
    expect(initializer).toHaveBeenCalledOnce()
    expect(entry.fiber?.state).toBe(FiberState.ACTIVE)
  })

  it('runs each enabled entry of the same module after import', async () => {
    const { ctx, initializer, plugin } = await setup()
    const importSpy = vi.fn<ModuleLoaderV1['import']>(async () => plugin)
    setInternal(ctx.loader, { import: importSpy })
    // Loader.create() takes Omit<EntryOptions, 'id'> and writes a generated id onto its options
    // argument, so an explicit id enters through an EntryOptions-typed argument like other specs.
    const optionsA: EntryOptions = { id: 'a', name: 'fixture-plugin' }
    const optionsB: EntryOptions = { id: 'b', name: 'fixture-plugin' }
    const [a, b] = await Promise.all([
      ctx.loader.create(optionsA),
      ctx.loader.create(optionsB),
    ])
    await ctx.loader.await()
    expect(importSpy).toHaveBeenCalledTimes(2)
    expect(initializer).toHaveBeenCalledTimes(2)
    expect(ctx.loader.resolve(a).fiber?.state).toBe(FiberState.ACTIVE)
    expect(ctx.loader.resolve(b).fiber?.state).toBe(FiberState.ACTIVE)
  })
})
