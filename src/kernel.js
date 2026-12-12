import { Context } from 'cordis'

const key = name => 'daily:' + name

export function identifier(value) {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9._-]*$/.test(value)) {
    throw new Error('Invalid identifier: ' + value)
  }
  return value
}

// Resolve an entire batch before starting any component.
function plan(active, plugins) {
  const all = new Map(active)
  const owners = new Map()
  const pending = new Map()
  for (const p of plugins) {
    const id = identifier(p.id)
    if (all.has(id)) throw new Error('Duplicate plugin: ' + id)
    if (typeof p.start !== 'function') throw new Error('Missing start: ' + id)
    const spec = { ...p, requires: [...(p.requires ?? [])], provides: [...(p.provides ?? [])] }
    all.set(id, spec)
    pending.set(id, spec)
  }
  for (const p of all.values()) {
    for (const name of p.provides) {
      if (owners.has(identifier(name))) throw new Error('Duplicate provider: ' + name)
      owners.set(name, p.id)
    }
  }
  const ordered = []
  const visiting = new Set()
  function visit(id) {
    if (!pending.has(id)) return
    if (visiting.has(id)) throw new Error('Dependency cycle: ' + [...visiting, id].join(' -> '))
    visiting.add(id)
    const p = pending.get(id)
    for (const name of p.requires) {
      if (!owners.has(identifier(name))) throw new Error(id + ' needs ' + name)
      visit(owners.get(name))
    }
    visiting.delete(id)
    pending.delete(id)
    ordered.push(p)
  }
  for (const id of pending.keys()) visit(id)
  return ordered
}

export function createKernel() {
  const root = new Context()
  const active = new Map()
  let closed = false
  let tail = Promise.resolve()
  function mutate(fn) {
    const result = tail.then(fn)
    tail = result.catch(() => {})
    return result
  }

  async function remove(ids) {
    const errors = []
    for (const id of ids) {
      const p = active.get(id)
      active.delete(id)
      try { await p.fiber.dispose() } catch (e) { errors.push(e) }
    }
    if (errors.length) throw new AggregateError(errors, 'Cleanup failed')
  }

  return {
    list: () => [...active.keys()],
    service(name) {
      const value = root.get(key(identifier(name)))
      if (value == null) throw new Error('Unavailable service: ' + name)
      return value
    },
    install(plugins) {
      return mutate(async () => {
        if (closed) throw new Error('Kernel closed')
        const batch = plan(active, plugins)
        const added = []
        try {
          for (const p of batch) {
            const fiber = root.use({
              name: p.id,
              inject: p.requires.map(key),
              async apply(ctx) {
                const services = Object.fromEntries(p.requires.map(n => [n, ctx.get(key(n))]))
                const result = await p.start({
                  services,
                  onStop: cleanup => ctx.effect(() => cleanup)
                })
                for (const name of p.provides) {
                  if (!result || !Object.hasOwn(result, name) || result[name] == null) {
                    throw new Error(p.id + ' did not provide ' + name)
                  }
                  ctx.provide(key(name), result[name])
                }
              }
            })
            active.set(p.id, { ...p, fiber })
            added.unshift(p.id)
            await fiber
          }
        } catch (error) {
          try { await remove(added) }
          catch (cleanup) { throw new AggregateError([error, cleanup], 'Rollback failed') }
          throw error
        }
      })
    },
    uninstall(id) {
      return mutate(async () => {
        const p = active.get(id)
        if (!p) throw new Error('Unknown plugin: ' + id)
        for (const other of active.values()) {
          if (other.requires.some(n => p.provides.includes(n))) {
            throw new Error(id + ' required by ' + other.id)
          }
        }
        await remove([id])
      })
    },
    close() {
      return mutate(async () => {
        closed = true
        await remove([...active.keys()].reverse())
      })
    }
  }
}
