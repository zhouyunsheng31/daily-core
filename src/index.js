import { readFile, mkdir, writeFile, rename } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { createKernel, identifier } from './kernel.js'
export { createKernel }

export function storage(dir) {
  return {
    id: 'core.storage', provides: ['storage'],
    start() {
      const file = id => join(dir, identifier(id) + '.json')
      return { storage: {
        async get(id) {
          try { return JSON.parse(await readFile(file(id), 'utf8')) }
          catch (e) { if (e.code !== 'ENOENT') throw e }
        },
        async set(id, value) {
          const target = file(id)
          await mkdir(dir, { recursive: true })
          const tmp = target + '.' + randomUUID()
          await writeFile(tmp, JSON.stringify(value), { mode: 0o600 })
          await rename(tmp, target)
        }
      } }
    }
  }
}

export const runtime = {
  id: 'core.runtime', provides: ['runtime'],
  start() {
    const drivers = new Map()
    return { runtime: {
      register(type, driver) {
        if (drivers.has(identifier(type))) throw new Error('Duplicate runtime: ' + type)
        if (typeof driver !== 'function') throw new Error('Expected runtime function')
        drivers.set(type, driver)
        return () => { if (drivers.get(type) === driver) drivers.delete(type) }
      },
      async open(app) {
        const driver = drivers.get(app.type)
        if (!driver) throw new Error('Missing runtime: ' + app.type)
        return driver(app)
      }
    } }
  }
}

export const catalog = {
  id: 'core.catalog', requires: ['storage', 'runtime'], provides: ['apps'],
  async start({ services: { storage, runtime } }) {
    const apps = new Map((await storage.get('apps') ?? []).map(a => [a.id, a]))
    let tail = Promise.resolve()
    return { apps: {
      list: () => structuredClone([...apps.values()]),
      put(app) {
        const copy = structuredClone(app)
        const result = tail.then(async () => {
          identifier(copy.type)
          const next = new Map(apps).set(identifier(copy.id), copy)
          await storage.set('apps', [...next.values()])
          apps.set(copy.id, copy)
        })
        tail = result.catch(() => {})
        return result
      },
      open(id) {
        if (!apps.has(id)) throw new Error('Unknown app: ' + id)
        return runtime.open(structuredClone(apps.get(id)))
      }
    } }
  }
}

// Only open trusted local manifests. Module imports execute with Node privileges.
export async function boot(file, dir = '.daily') {
  const manifest = file ? JSON.parse(await readFile(file, 'utf8')) : {}
  const plugins = []
  for (const entry of manifest.plugins ?? []) {
    const url = pathToFileURL(resolve(dirname(file), entry))
    plugins.push((await import(url.href)).default)
  }
  const kernel = createKernel()
  try {
    await kernel.install([storage(dir), runtime, catalog, ...plugins])
    for (const app of manifest.apps ?? []) await kernel.service('apps').put(app)
    return kernel
  } catch (e) {
    await kernel.close()
    throw e
  }
}
