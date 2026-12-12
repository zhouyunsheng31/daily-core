import { boot } from './index.js'
const [file, command = 'list', id] = process.argv.slice(2)
const core = await boot(file, process.env.DAILY_HOME)
try {
  const apps = core.service('apps')
  if (command === 'list') console.log({ plugins: core.list(), apps: apps.list() })
  else if (command === 'open') console.log(await apps.open(id))
  else if (command === 'serve') {
    const target = await apps.open(id)
    if (target.kind !== 'local') throw new Error('Expected local application')
    console.log(target.href)
    await new Promise(resolve => {
      process.once('SIGINT', resolve)
      process.once('SIGTERM', resolve)
    })
  }
  else throw new Error('Usage: node src/cli.js [manifest.json [list|open ID|serve ID]]')
} finally {
  await core.close()
}
