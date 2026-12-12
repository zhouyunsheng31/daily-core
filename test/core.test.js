import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { boot, createKernel } from '../src/index.js'
import web from '../examples/web.js'

async function data(t) {
  const path = await mkdtemp(join(tmpdir(), 'daily-'))
  t.after(() => rm(path, { recursive: true, force: true }))
  return path
}

const source = { id: 'source', provides: ['model'], start: () => ({ model: { ask: () => 42 } }) }
const assistant = {
  id: 'assistant', requires: ['model'], provides: ['answer'],
  start: ({ services }) => ({ answer: services.model.ask() })
}

test('empty kernel boots and resolves a local assistant in dependency order', async () => {
  const k = createKernel()
  assert.deepEqual(k.list(), [])
  await k.install([assistant, source])
  assert.equal(k.service('answer'), 42)
  await assert.rejects(k.uninstall('source'), /required by assistant/)
  await k.uninstall('assistant')
  await k.uninstall('source')
  assert.throws(() => k.service('answer'), /Unavailable/)
  await k.close()
  await assert.rejects(k.install([source]), /closed/)
})

test('invalid graphs fail before activation', async () => {
  const k = createKernel()
  await assert.rejects(k.install([assistant]), /needs model/)
  await assert.rejects(k.install([source, source]), /Duplicate plugin/)
  await assert.rejects(k.install([source, { ...source, id: 'other' }]), /Duplicate provider/)
  await assert.rejects(k.install([assistant, { ...source, requires: ['answer'] }]), /cycle/)
  assert.deepEqual(k.list(), [])
  await k.close()
})

test('failed batch reverses effects and leaves previous components alive', async () => {
  const k = createKernel()
  const log = []
  await k.install([source])
  await assert.rejects(k.install([
    { id: 'first', start({ onStop }) { onStop(() => { log.push('first') }) } },
    { id: 'broken', provides: ['absent'], start({ onStop }) {
      onStop(() => { log.push('broken') })
    } }
  ]), /did not provide/)
  assert.deepEqual(log, ['broken', 'first'])
  assert.deepEqual(k.list(), ['source'])
  assert.equal(k.service('model').ask(), 42)
  await k.close()
})

test('concurrent lifecycle operations serialize', async () => {
  const k = createKernel()
  await Promise.all([k.install([source]), k.install([assistant])])
  await Promise.all([k.close(), k.close()])
  assert.deepEqual(k.list(), [])
})

test('one adapter handles two external apps, unloads and can be replaced', async t => {
  const dir = await data(t)
  const k = await boot('examples/daily.json', dir)
  const apps = k.service('apps')
  assert.equal((await apps.open('sample')).href, 'https://example.org/')
  assert.equal((await apps.open('local-harness')).href, 'http://127.0.0.1:3080/')
  await k.uninstall(web.id)
  await assert.rejects(apps.open('sample'), /Missing runtime/)
  await k.install([web])
  assert.equal((await apps.open('sample')).kind, 'link')
  await k.close()
  const next = await boot(null, dir)
  assert.equal(next.service('apps').list().length, 2)
  assert.deepEqual(next.list(), ['core.storage', 'core.runtime', 'core.catalog'])
  await next.close()
})

test('parallel app registration persists and invalid URLs are rejected', async t => {
  const dir = await data(t)
  const k = await boot(null, dir)
  await k.install([web])
  const apps = k.service('apps')
  await Promise.all(['a','b'].map(id => apps.put({ id, type: 'web', url: 'file:///none' })))
  await assert.rejects(apps.open('a'), /Web URL/)
  await k.close()
  const next = await boot(null, dir)
  assert.equal(next.service('apps').list().length, 2)
  await next.close()
})

test('unmodified HTML project is served once and stopped on adapter removal', async t => {
  const k = await boot('examples/local.json', await data(t))
  t.after(() => k.close())
  const apps = k.service('apps')
  const [a,b] = await Promise.all([apps.open('hello'), apps.open('hello')])
  assert.equal(a.href, b.href)
  const response = await fetch(a.href)
  assert.match(await response.text(), /你好，Daily/)
  assert.equal((await fetch(a.href + 'other')).status, 404)
  await k.uninstall('example.html')
  await assert.rejects(fetch(a.href))
})
