import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

try {
  const { values } = parseArgs({ options: {
    area: { type: 'string' }, tested: { type: 'boolean' }, help: { type: 'boolean' },
  } })
  if (values.help) {
    console.log('npm run features -- [--area "Study"] [--tested]')
  } else {
    const catalog = JSON.parse(await readFile(new URL('../docs/feature-catalog.json', import.meta.url), 'utf8'))
    let scope = catalog
    if (values.area) {
      scope = scope.filter(f => f.area.toLowerCase() === values.area.trim().toLowerCase())
      if (!scope.length) throw new Error('Unknown area. Choose: ' + [...new Set(catalog.map(f => f.area))].join(', '))
    }
    const verified = scope.filter(f => f.status === 'repository-tested')
    console.log(verified.length + '/' + scope.length + ' targets have repository test evidence (not live-account certification).')
    for (const f of values.tested ? verified : scope) console.log(f.id + ' [' + f.status + '] ' + f.title)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
