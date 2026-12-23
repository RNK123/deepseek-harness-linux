/**
 * Fast recursive clone for plain JSON/YAML-like patch trees.
 * Falls back to `structuredClone` for non-plain objects so exotic values keep identical semantics.
 * @param value Value to clone.
 * @returns Deep copy of `value`.
 */
export function clonePlain<T>(value: T): T {
  return cloneValue(value, 0)
}

function cloneValue<T>(value: T, depth: number): T {
  if (value === null || typeof value !== 'object') return value
  // Guard against deep or cyclic graphs without allocating a WeakMap on typical patch trees.
  if (depth > 32) return structuredClone(value)
  if (Array.isArray(value)) {
    const out = new Array<unknown>(value.length)
    for (let i = 0; i < value.length; i++) out[i] = cloneValue(value[i], depth + 1)
    return out as T
  }
  const proto = Object.getPrototypeOf(value) as object | null
  if (proto !== Object.prototype && proto !== null) {
    return structuredClone(value)
  }
  const out: Record<string, unknown> = proto === null ? Object.create(null) as Record<string, unknown> : {}
  const keys = Object.keys(value)
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    out[key] = cloneValue((value as Record<string, unknown>)[key], depth + 1)
  }
  return out as T
}
