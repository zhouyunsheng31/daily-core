import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'

// A trusted local single-file project. Only its chosen HTML is served.
export default {
  id: 'example.html', requires: ['runtime'],
  start({ services, onStop }) {
    const instances = new Map()
    onStop(async () => {
      for (const pending of instances.values()) {
        const instance = await pending.catch(() => null)
        if (instance) await new Promise(resolve => instance.server.close(resolve))
      }
    })
    async function launch(file) {
      const html = await readFile(file)
      const server = createServer((req, res) => {
        if (req.url !== '/') return res.writeHead(404).end()
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html)
      })
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      return { server, href: 'http://127.0.0.1:' + server.address().port + '/' }
    }
    onStop(services.runtime.register('html', async app => {
      if (!instances.has(app.file)) {
        instances.set(app.file, launch(app.file).catch(error => {
          instances.delete(app.file)
          throw error
        }))
      }
      return { kind: 'local', href: (await instances.get(app.file)).href }
    }))
  }
}
